import * as T from "three";
import type { Arm } from "../hands/rig";

// 右臂在根节点镜像。先在未镜像的腕骨空间拟合掌心、虎口和指腹，再由持竿轴反解手腕。
const V = T.Vector3,
  Q = T.Quaternion;
export const center = new V(77.666, 0, -49.02);
function frame(tan: number, tilt: number) {
  const along = new V(tan, -1, tilt).normalize(),
    normal = new V(0, 0, 1),
    cross = new V().crossVectors(normal, along).normalize();
  return new Q()
    .setFromRotationMatrix(
      new T.Matrix4().makeBasis(
        along,
        cross,
        normal.crossVectors(along, cross),
      ),
    )
    .invert();
}
const holdFrame = frame(0.78642, -0.00074),
  pinchFrame = frame(0.74472, -0.00866);
const pinchThumb = [19.78, -2, 5.31, 23.58, -2, -1.43, 26.15, -25.57, -0.44];
const pinch = [
  [15, 46.03, 72, -5.83],
  [46.19, 108, 152, -7.41],
  [52.22, 125, 173, 1.2],
  [54.6, 139.95, 187.67, -0.39],
];
const thumb = [12.57, 4, 24.91, 18.1, -2, 12.06, 23.44, -13.94, 10.01],
  open = [-12, -11, 2, 0, 0, 0, 3, 0, 0];
const fingers = [
  [9, 42, 71.92, -7.67],
  [39.82, 113.42, 153.02, -5.19],
  [48.24, 119, 173, 2],
  [41.14, 128, 178.2, 4.05],
];
export function grasp(arm: Arm, right: boolean) {
  const goal = new V(),
    wrist = new V(),
    shoulder = new V(),
    guide = new V(),
    x = new V(),
    y = new V(),
    z = new V(),
    basis = new T.Matrix4(),
    orientation = new Q(),
    joint = [0, 0, 0],
    local = center.clone();
  const sign = right ? -1 : 1;
  function place(
    eye: T.Vector3,
    yaw: number,
    grip: T.Vector3,
    axis: T.Vector3,
    side: T.Vector3,
    amount: number,
    roll: number,
    assist = false,
  ) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    shoulder
      .set(-sign * 0.186, -0.184, 0.038)
      .applyAxisAngle(vertical, yaw)
      .add(eye);
    x.copy(axis);
    x.x *= sign;
    z.copy(side).multiplyScalar(-sign);
    z.x *= sign;
    z.applyAxisAngle(x, roll);
    y.crossVectors(z, x).normalize();
    z.crossVectors(x, y);
    orientation
      .setFromRotationMatrix(basis.makeBasis(x, y, z))
      .multiply(assist ? pinchFrame : holdFrame);
    if (assist) local.set(81.755, 0, -40.712);
    else local.copy(center);
    wrist.copy(local).applyQuaternion(orientation).multiplyScalar(-0.001);
    wrist.x *= sign;
    wrist.add(grip);
    // 身体前探只补偿触及所需的距离，骨长保持不变。
    const d = shoulder.distanceTo(wrist);
    if (d > 0.53) shoulder.lerp(wrist, 1 - 0.53 / d);
    arm.root.position.copy(shoulder);
    if (right) arm.root.position.add(goal.set(-0.183, 0.163, -0.035));
    else arm.root.position.add(goal.set(0.155, 0.208, -0.115));
    goal.subVectors(wrist, arm.root.position).multiplyScalar(1000);
    goal.x *= sign;
    guide.set(-0.55 * c + 0.12 * s * sign, -1, 0.12 * c + 0.55 * s * sign);
    const ideal = y.set(-1, 0, 0).applyQuaternion(orientation);
    guide.lerp(ideal, 0.68);
    arm.place(goal, orientation, right, guide, true, right && amount > 0.76);
    for (let i = 0; i < 4; i++) {
      const f = (assist ? pinch : fingers)[i];
      for (let j = 0; j < 3; j++)
        joint[j] = T.MathUtils.lerp(10 + j * 14, f[j], amount);
      arm.fingerPose(i, joint, f[3]);
    }
    arm.thumbPose(open, assist ? pinchThumb : thumb, amount);
    arm.root.updateWorldMatrix(true, true);
    if (assist) {
      // 肘部和前臂的扭转限位先于对掌，剩余的夹持误差以肩胛微动吸收。
      const k = T.MathUtils.smoothstep(amount, 0.35, 0.95);
      goal.subVectors(grip, arm.wrist.localToWorld(local)).multiplyScalar(k);
      arm.root.position.add(goal);
      wrist.add(goal);
      shoulder.add(goal);
      arm.root.updateWorldMatrix(true, true);
    }
  }
  const vertical = new V(0, 1, 0);
  return { place, wrist, shoulder, arm };
}
