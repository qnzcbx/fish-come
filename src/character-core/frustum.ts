import {
  Box3,
  Matrix4,
  Frustum,
  Vector3,
  type Camera,
  type SkinnedMesh,
} from "three";

// 逐骨记录绑定空间包围盒，覆盖正负修正位移。正权重蒙皮点在各影响骨变换结果的凸包内。
function bounds(m: SkinnedMesh) {
  const g = m.geometry,
    { position, skinWeight, skinIndex } = g.attributes;
  const boxes = new Map<number, Box3>();
  const p = new Vector3(),
    lo = new Vector3(),
    hi = new Vector3(),
    v = new Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    lo.copy(p);
    hi.copy(p);
    for (const a of g.morphAttributes.position ?? []) {
      v.fromBufferAttribute(a, i);
      // 常规键在 0 至 1 之间，弯肘权重上限为 π / 2.2。
      v.multiplyScalar(1.5);
      lo.x += Math.min(v.x, 0);
      lo.y += Math.min(v.y, 0);
      lo.z += Math.min(v.z, 0);
      hi.x += Math.max(v.x, 0);
      hi.y += Math.max(v.y, 0);
      hi.z += Math.max(v.z, 0);
    }
    for (let j = 0; j < 4; j++) {
      if (skinWeight.getComponent(i, j) <= 0) continue;
      const k = skinIndex.getComponent(i, j);
      let box = boxes.get(k);
      if (!box) {
        box = new Box3();
        boxes.set(k, box);
      }
      box.expandByPoint(lo).expandByPoint(hi);
    }
  }
  return Array.from(boxes, ([k, box]) => ({
    k,
    box: box.expandByScalar(0.0001),
  }));
}
const cache = new WeakMap<SkinnedMesh["geometry"], ReturnType<typeof bounds>>();
// 仅用于固定服装、单相机且不参与反射和投影的第一人称通道。关闭时恢复原始可见性。
export function firstPersonCulling(meshes: SkinnedMesh[]) {
  const parts = meshes
    .filter((m) => m.visible)
    .map((m) => {
      const entries = cache.get(m.geometry) ?? bounds(m);
      cache.set(m.geometry, entries);
      return { m, entries };
    });
  const clip = new Frustum(),
    matrix = new Matrix4(),
    box = new Box3(),
    tmp = new Box3();
  return (cam?: Camera) => {
    if (cam)
      clip.setFromProjectionMatrix(
        matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
      );
    for (const { m, entries } of parts) {
      if (!cam) {
        m.visible = true;
        continue;
      }
      box.makeEmpty();
      const sk = m.skeleton;
      for (const { k, box: b } of entries) {
        matrix
          .multiplyMatrices(sk.bones[k].matrixWorld, sk.boneInverses[k])
          .multiply(m.bindMatrix);
        box.union(tmp.copy(b).applyMatrix4(matrix));
      }
      m.visible = clip.intersectsBox(box);
    }
  };
}
