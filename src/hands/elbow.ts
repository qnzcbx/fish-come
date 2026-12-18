import * as T from "three";
import type { Arm } from "./rig";
import { profile, segments } from "./sleeve";

export type ClothMode = "r1" | "weights" | "rigid" | "corrected";

// 袖子每圈权重相同，两个变换共享肘心。把混合结果写入每圈一根辅助骨，
// 渲染、阴影、法线和 getVertexPosition 因而仍走 Three 的同一条蒙皮路径。
export function elbowCloth(arm: Arm, cloth: T.SkinnedMesh) {
  // 保留初始权重，使用腕表或手机时可独立恢复每侧袖管。
  const original = cloth.geometry;
  const g = (cloth.geometry = original.clone());
  // 卷边折回处向外留出少量活动空间，袖长与皮肤资产不变。
  const rim = g.attributes.position as T.BufferAttribute;
  const ease = [0.5, 0.8, 1.1, 1.8, 2.6, 3.2, 3.7, 4.2];
  for (let i = 32; i < profile.length; i++) {
    for (let j = i * (segments + 1); j < (i + 1) * (segments + 1); j++) {
      const y = rim.getY(j),
        z = rim.getZ(j) + 2;
      const scale = 1 + ease[i - 32] / Math.hypot(y, z);
      rim.setXYZ(j, rim.getX(j), y * scale, z * scale - 2);
    }
  }
  g.computeVertexNormals();
  const normal = g.attributes.normal as T.BufferAttribute;
  const adjusted = [rim.array.slice(), normal.array.slice()];
  function cuff(enabled: boolean) {
    rim.array.set(enabled ? adjusted[0] : original.attributes.position.array);
    normal.array.set(enabled ? adjusted[1] : original.attributes.normal.array);
    rim.needsUpdate = normal.needsUpdate = true;
  }
  cuff(false);
  const indices = g.attributes.skinIndex as T.BufferAttribute,
    weights = g.attributes.skinWeight as T.BufferAttribute;
  const rings = profile
    .filter(([x]) => x <= -193)
    .map(([x]) => {
      const bone = new T.Bone();
      bone.name = "袖管截面" + x;
      arm.fore.add(bone);
      return { bone, x, offset: x - arm.fore.userData.bind.x };
    });
  const base = arm.bones.length;
  const skeleton = new T.Skeleton(
    [...arm.bones, ...rings.map((r) => r.bone)],
    [
      ...arm.skeleton.boneInverses,
      ...rings.map(() => arm.skeleton.boneInverses[0]),
    ],
  );
  const axis = new T.Vector3(1, 0, 0),
    dir = new T.Vector3(),
    shift = new T.Vector3();
  const swing = new T.Quaternion(),
    roll = new T.Quaternion(),
    inverse = new T.Quaternion();
  let active: ClothMode = "r1",
    count = 0,
    ms = 0;
  function select(mode: ClothMode) {
    if (active === mode) return;
    if (mode === "corrected" || active === "corrected")
      cuff(mode === "corrected");
    active = mode;
    cloth.skeleton =
      mode === "r1" || mode === "weights" ? arm.skeleton : skeleton;
    for (const [i, { x }] of rings.entries()) {
      const k = T.MathUtils.smoothstep(x, -296, -204);
      for (let j = i * (segments + 1); j < (i + 1) * (segments + 1); j++) {
        if (mode === "r1") {
          indices.copyAt(
            j,
            original.attributes.skinIndex as T.BufferAttribute,
            j,
          );
          weights.copyAt(
            j,
            original.attributes.skinWeight as T.BufferAttribute,
            j,
          );
        } else if (mode === "weights") {
          indices.setXYZW(j, base - 1, 0, 1, 0);
          weights.setXYZW(j, 1 - k, k, 0, 0);
        } else {
          indices.setXYZW(j, base + i, 0, 0, 0);
          weights.setXYZW(j, 1, 0, 0, 0);
        }
      }
    }
    // 袖山沿用肩部第一圈的辅助骨，前臂转动时两侧接缝始终同位。
    for (let j = profile.length * (segments + 1); j < indices.count; j++) {
      indices.copyAt(j, indices, 0);
      weights.copyAt(j, weights, 0);
    }
    indices.needsUpdate = weights.needsUpdate = true;
  }
  function update(mode: ClothMode = "corrected") {
    select(mode);
    if (mode === "r1" || mode === "weights") return;
    const start = performance.now(),
      q = arm.fore.quaternion;
    inverse.copy(q).invert();
    dir.copy(axis).applyQuaternion(q);
    swing.setFromUnitVectors(axis, dir);
    roll.copy(swing).invert().multiply(q);
    const bend = (1 - dir.x) * 0.5;
    // 臂内侧略收褶，把短距离折角摊到多圈。手肘伸直时修正量归零。
    shift.subVectors(dir, axis).multiplyScalar(5.5 * bend);
    for (const { bone, x, offset } of rings) {
      if (mode === "rigid") {
        // 同枢轴双四元数混合等价于对相对旋转做同半球归一化线性插值。
        const k = T.MathUtils.smoothstep(x, -307, -192),
          w = q.w < 0 ? -k : k;
        bone.quaternion
          .set(w * q.x, w * q.y, w * q.z, 1 - k + w * q.w)
          .normalize();
        bone.position.setScalar(0);
      } else {
        // 外层布料沿前臂的周向基准平行回传。避免把绕轴自转混进屈肘，同步消除麻花状拧折。
        const k = T.MathUtils.smoothstep(offset, -104, 85);
        bone.quaternion.identity().slerp(swing, k).multiply(roll);
        bone.position
          .copy(shift)
          .multiplyScalar(4 * k * (1 - k))
          .applyQuaternion(inverse);
      }
      bone.quaternion.premultiply(inverse);
    }
    ms += performance.now() - start;
    count++;
  }
  return {
    update,
    select,
    stats: () => ({ count, ms, active }),
    dispose() {
      skeleton.dispose();
    },
  };
}
