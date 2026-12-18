import {
  Bone,
  Group,
  MathUtils,
  Matrix4,
  Quaternion as Q,
  Vector3 as V,
} from "three";
export { V, Q };
export const rad = Math.PI / 180,
  down = new V(0, -1, 0),
  up = new V(0, 1, 0),
  front = new V(0, 0, 1),
  X = new V(1, 0, 0);
export const axis = (v: V, degrees: number) =>
  new Q().setFromAxisAngle(v, degrees * rad);
export const swing = (a: V, b: V) =>
  new Q().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
export const step = (x: number, a = 0, b = 1) => MathUtils.smoothstep(x, a, b);
export function frame(x: V, z: V) {
  x = x.clone().normalize();
  const y = z.clone().cross(x).normalize();
  return new Q().setFromRotationMatrix(
    new Matrix4().makeBasis(x, y, x.clone().cross(y)),
  );
}
export const palm = frame(down, X);
// 解析两骨链。极向量先投影到肩腕连线的法平面，伸直时保留微小曲度。
export function hinge(a: V, b: V, u: number, l: number, pole: V) {
  const dir = b.clone().sub(a);
  const length = MathUtils.clamp(
    dir.length(),
    Math.abs(u - l) + 0.00001,
    u + l - 0.00001,
  );
  // 零距离或极向量与目标共线时仍需确定弯曲平面。
  if (dir.lengthSq() < 1e-16) dir.copy(down);
  dir.normalize();
  if (Math.abs(dir.dot(pole)) >= pole.length() - 1e-10)
    pole.copy(Math.abs(dir.z) < 0.95 ? front : X);
  const along = (length * length + u * u - l * l) / (2 * length);
  return pole
    .addScaledVector(dir, -dir.dot(pole))
    .setLength(Math.sqrt(Math.max(0, u * u - along * along)))
    .addScaledVector(dir, along)
    .add(a);
}
export function skeleton(root: Group) {
  const bones: Record<string, Bone> = {},
    rest: Record<string, V> = {},
    rot: Record<string, Q> = {},
    local: Record<string, V> = {},
    delta: Record<string, Q> = {};
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!(o instanceof Bone)) return;
    const n = o.name;
    bones[n] = o;
    rest[n] = o.getWorldPosition(new V());
    local[n] = o.position.clone();
    rot[n] = o.getWorldQuaternion(new Q());
    delta[n] = new Q();
  });
  // 根节点可挂到任意刚体变换下。求解始终以人物局部空间为基准。
  const base = new Q(),
    world = new Matrix4();
  function begin() {
    root.updateWorldMatrix(true, false);
    base.setFromRotationMatrix(root.matrixWorld);
    world.copy(root.matrixWorld).invert();
  }
  begin();
  const pos = (name: string) =>
    bones[name].getWorldPosition(new V()).applyMatrix4(world);
  const link = (a: string, b: string) => rest[b].clone().sub(rest[a]);
  const inverse = new Q();
  // 掌骨和足趾继承上级旋转。由父骨的绑定旋转和本帧增量直接还原局部四元数。
  const parent: Record<string, { bind: Q; motion: Q }> = {};
  for (const [name, b] of Object.entries(bones)) {
    const p = b.parent!;
    if (p instanceof Bone) {
      const key = p.name.startsWith("Palm") ? p.parent!.name : p.name;
      parent[name] = { bind: rot[p.name], motion: delta[key] };
    }
  }
  // 所有解算器输出相对绑定姿态的世界旋转，同一个基准也适用于 T 姿候选。
  function turn(name: string, q: Q) {
    const b = bones[name];
    if (!b) return;
    delta[name].copy(q);
    const p = parent[name];
    if (p) inverse.copy(p.motion).multiply(p.bind).invert();
    else b.parent!.getWorldQuaternion(inverse).invert().multiply(base);
    b.quaternion.copy(inverse).multiply(q).multiply(rot[name]);
  }
  function move(name: string, p: V) {
    const b = bones[name];
    b.position.copy(
      b.parent!.worldToLocal(p.clone().applyMatrix4(root.matrixWorld)),
    );
  }
  return {
    begin,
    bones,
    rot,
    rest,
    delta,
    local,
    turn,
    move,
    pos,
    link,
    root,
    study: !!root.getObjectByName("Study"),
  };
}
export type Rig = ReturnType<typeof skeleton>;
