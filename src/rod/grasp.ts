import * as T from "three";
import type { Arm } from "../hands/rig";

// 右臂在根节点镜像。先在未镜像的腕骨空间拟合掌心、虎口和指腹，再由持竿轴反解手腕。
const V = T.Vector3,
  Q = T.Quaternion;
export const center = new V(81.228, 0, -48.392);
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
// 携带时包握，垂钓时柄沿掌心斜置，食指顺势前托。角度是相对掌骨的累计值。
const carryFrame = frame(0.64319, -0.06251),
  restFrame = frame(1.19224, -0.1077),
  pinchFrame = frame(0.66, 0.54),
  vertical = new V(0, 1, 0);
const thumb = [12.09, 1.94, 12.55, 9.13, -2, 5.79, 16.29, -22.69, 2.22],
  restThumb = [11.22, -5, 19.27, 8.23, -2.35, 7.44, 12, -18, 1.24],
  open = [-12, -11, 2, 0, 0, 0, 3, 0, 0];
const fingers = [
  [17.06, 57.55, 111.21, 0.27],
  [39.44, 117.31, 167.52, -2.08],
  [55.21, 120.4, 172.26, 1.77],
  [49.05, 108.33, 159.07, 4.03],
];
const relaxed = [
  [-2.91, 26.02, 59.18, -2.96],
  [27.73, 101.55, 166.64, 0.43],
  [53.25, 127.02, 174.98, 1.57],
  [60.81, 144.94, 182.1, 2.98],
];
// 拇食两指按梢节、细管、粗管三档拟合，余指不包住外管和余线。
const pads = [
  [12.51, 0.03, 8.02, 16.91, -2.05, 3.3, 20.17, -10.56, 0.94],
  [6.06, 0, 8.94, 20.9, 0.15, 4.35, 21.76, -13.97, 2.1],
  [4.29, 2.67, 8.86, 20.89, 1.33, 4.83, 22.17, -13.81, 2.46],
];
const pinch = [
  [39.26, 88.24, 132.85, -2.15],
  [36.65, 86.89, 128.65, -1.78],
  [36.57, 84.63, 126.48, -0.04],
  [38, 93, 122, -0.65],
  [41, 102, 133, 2.5],
  [43, 108, 140, 5],
];
const mix = T.MathUtils.lerp;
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
    rot = new Q(),
    joint = [0, 0, 0, 0],
    pad = thumb.slice(),
    local = center.clone(),
    actual = new V();
  const sign = right ? -1 : 1;
  function place(
    eye: T.Vector3,
    yaw: number,
    grip: T.Vector3,
    axis: T.Vector3,
    side: T.Vector3,
    amount: number,
    roll: number,
    elbow: number,
    working: number,
    oblique = 0,
    radius = 0,
    pressure = 0,
    loose = 0,
    restArm = 0,
    seated = 0,
  ) {
    // 只有规定的躯干转向和抬臂量改变肩点。无法触及时由 IK 限制距离，不平移骨架追手。
    shoulder
      .set(
        right ? 0.186 + 0.043 * working : -0.19,
        -0.19,
        right ? 0.022 : -0.032,
      )
      .applyAxisAngle(vertical, yaw)
      .add(eye);
    x.copy(axis);
    x.x *= sign;
    z.copy(side).multiplyScalar(-sign);
    z.x *= sign;
    z.applyAxisAngle(x, roll);
    y.crossVectors(z, x).normalize();
    z.crossVectors(x, y);
    if (right) {
      local.set(
        mix(center.x, 77.33, oblique),
        0,
        mix(center.z, -48.091, oblique),
      );
      rot.copy(carryFrame).slerp(restFrame, oblique);
    } else {
      local.set(95, -34, -69);
      rot.copy(pinchFrame);
    }
    orientation.setFromRotationMatrix(basis.makeBasis(x, y, z)).multiply(rot);
    wrist.copy(local).applyQuaternion(orientation).multiplyScalar(-0.001);
    wrist.x *= sign;
    wrist.add(grip);
    // 空闲时手背朝外，坐姿前臂放在大腿上方。接近竿节前平滑交回夹持约束。
    if (restArm > 0) {
      goal
        .set(
          mix(-0.255, -0.212, seated),
          mix(-0.704, -0.545, seated),
          mix(-0.072, -0.23, seated),
        )
        .applyAxisAngle(vertical, yaw)
        .add(eye);
      wrist.lerp(goal, restArm);
      x.set(
        mix(0.05, 0.23, seated),
        mix(-0.94, -0.36, seated),
        mix(-0.35, -0.92, seated),
      )
        .normalize()
        .applyAxisAngle(vertical, yaw);
      z.set(-1 + 0.2 * seated, 0.65 * seated, 0).applyAxisAngle(vertical, yaw);
      y.crossVectors(z, x).normalize();
      z.crossVectors(x, y);
      orientation.slerp(
        rot.setFromRotationMatrix(basis.makeBasis(x, y, z)),
        restArm,
      );
    }
    arm.root.position
      .copy(shoulder)
      .add(
        right
          ? goal.set(-0.183, 0.163, -0.035)
          : goal.set(0.155, 0.208, -0.115),
      );
    goal.subVectors(wrist, arm.root.position).multiplyScalar(1000);
    goal.x *= sign;
    guide.set(-Math.sin(elbow), -Math.cos(elbow), right ? 0.45 : 0.06);
    // 垂臂时向后引肘，避免引导向量与向下的肩腕连线共线。
    if (restArm) guide.lerp(z.set(-0.45, -0.42, 0.87), restArm);
    guide.applyAxisAngle(vertical, yaw * sign);
    arm.place(goal, orientation, right, guide, true, true);
    // 脱离物体后逐渐解除目标朝向，手背回到前臂的延长线上。
    if (loose > 0) {
      arm.wrist.quaternion.slerp(rot.identity(), loose);
      arm.report.flex *= 1 - loose;
      arm.report.deviation *= 1 - loose;
    }
    const wide = radius > 2.8 ? 1 : 0,
      d = T.MathUtils.clamp(
        (radius - (wide ? 2.8 : 1)) / (wide ? 2 : 1.8),
        0,
        1,
      );
    for (let i = 0; i < 4; i++) {
      const start = right ? fingers[i] : i ? pinch[2 + i] : pinch[wide];
      const end = right ? relaxed[i] : i ? start : pinch[wide + 1];
      const close =
        !right && i > 0
          ? 0.76 + 0.24 * amount
          : T.MathUtils.smoothstep(amount, right ? 0.09 * (3 - i) : 0, 1);
      for (let j = 0; j < 4; j++) {
        const held = mix(start[j], end[j], right ? oblique : d);
        const rest =
          j === 3
            ? held + (i - 1.5) * 2.6
            : right
              ? 8 + j * (12 + i * 2)
              : i
                ? 14 + 16 * j
                : 13 + j * 20;
        joint[j] = mix(rest, held, close);
        if (restArm)
          joint[j] = mix(
            joint[j],
            j === 3 ? (i - 1.5) * 1.7 : 15 + i * 3 + j * (17 + i * 2),
            restArm,
          );
      }
      // 小幅变换末节承力，不改变握点和关节顺序。
      if (right) joint[2] -= pressure * (i === 0 ? 2.1 : 0.68) * close;
      if (right) {
        // 在两种斜度之间接力时，先松食指和小指的近节，再贴回柄面。
        const transition = 4 * oblique * (1 - oblique);
        if (i === 0) joint[0] -= 2.3 * transition;
        if (i === 3) joint[0] -= 3.7 * transition;
      }
      arm.fingerPose(i, joint, joint[3]);
    }
    for (let j = 0; j < 9; j++)
      pad[j] = right
        ? mix(thumb[j], restThumb[j], oblique)
        : mix(pads[wide][j], pads[wide + 1][j], d);
    arm.thumbPose(open, pad, T.MathUtils.smoothstep(amount, 0.08, 0.99));
    arm.root.updateWorldMatrix(true, true);
    arm.wrist.getWorldPosition(wrist);
    arm.wrist.localToWorld(actual.copy(local));
  }
  return { place, wrist, shoulder, arm, actual, local };
}
