import * as T from "three";
import type { Arm } from "../hands/rig";
import pattern from "./pattern.json";
const vertical = new T.Vector3(0, 1, 0);

// 以统一的肩宽和眼点为基准，保留两侧已经过接触验收的肩胛前引量和外展余量。
export function fishingSocket(
  out: T.Vector3,
  eye: T.Vector3,
  yaw: number,
  right: boolean,
  working: number,
) {
  const width = pattern.span;
  return out
    .set(
      right ? width - 2.7 + 43 * working : -(width + 1.3),
      -190,
      right ? 22 : -32,
    )
    .multiplyScalar(0.001)
    .applyAxisAngle(vertical, yaw)
    .add(eye);
}

// 反解原绑定根节点的偏移。镜像保留在手臂内部，不影响衣片绕序。
export function anchor(arm: Arm, shoulder: T.Vector3, right: boolean) {
  arm.root.position.copy(shoulder);
  arm.root.position.x += right ? -0.183 : 0.155;
  arm.root.position.y += right ? 0.163 : 0.208;
  arm.root.position.z += right ? -0.035 : -0.115;
}

// 每根骨只保存受其影响的局部点的包围球。线性蒙皮结果必在各球的凸包内。
// 更新后交由 Three 按相机视锥剔除，不以转头角度或动作阶段控制手臂显隐。
export function armBounds(arm: Arm) {
  const { skin, skeleton } = arm;
  const { position, skinIndex, skinWeight } = skin.geometry.attributes;
  const boxes = skeleton.bones.map(() => new T.Box3());
  const v = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    for (let k = 0; k < 4; k++)
      if (skinWeight.getComponent(i, k) > 0)
        boxes[skinIndex.getComponent(i, k)].expandByPoint(v);
  }
  const bounds = boxes
    .map((box, i) => ({
      bone: skeleton.bones[i],
      sphere: box
        .getBoundingSphere(new T.Sphere())
        .applyMatrix4(skeleton.boneInverses[i]),
    }))
    .filter((x) => x.sphere.radius >= 0);
  const total = (skin.boundingSphere = new T.Sphere());
  const local = new T.Matrix4(),
    matrix = new T.Matrix4(),
    temp = new T.Sphere();
  return () => {
    total.makeEmpty();
    local.copy(skin.matrixWorld).invert();
    for (const { bone, sphere } of bounds) {
      matrix.multiplyMatrices(local, bone.matrixWorld);
      total.union(temp.copy(sphere).applyMatrix4(matrix));
    }
    total.radius += 3;
    skin.frustumCulled = true;
  };
}

// 头部转至侧后方时，眼睛沿颈椎轴前方的圆弧移动。小角度观察保留原来的镜头。
export function gazeOffset(out: T.Vector3, head: number, body: number) {
  const angle = Math.atan2(Math.sin(head - body), Math.cos(head - body));
  const k = 0.097 * T.MathUtils.smoothstep(Math.abs(angle), 1.1, 1.61);
  return out
    .set(-k * Math.sin(angle), 0, k * (1 - Math.cos(angle)))
    .applyAxisAngle(vertical, body);
}
