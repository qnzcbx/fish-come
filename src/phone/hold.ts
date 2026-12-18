import * as T from "three";
import { elbowCloth } from "../hands/elbow";
import { copyArm, type Arm } from "../hands/rig";
import type { Phone } from "./model";
import { face, width, height } from "./model";
import { W, H } from "./display";

const rad = Math.PI / 180,
  smooth = T.MathUtils.smoothstep;
// 左手食指辅助时右拇指让出屏幕。按压时从中段到下段插值指腹的接触姿态。
const rest = [-1.26, 2.7, -7.19, -0.45, 4.03, 2.88, 5.38, -9.8, 0.69];
const openThumb = [0.52, 2.21, -7.7, -5, 11.29, 5, 2.93, -7.24, 0.35];
const curledThumb = [-1.42, 8.26, 4.43, 18.81, -9.29, 3.55, 20.1, -20.02, 5.06];
const pads = [
  [-3.54, 7.94, 18.71, 15.78, -17.4, 2.66, 26.51, -28.85, -0.43],
  [-4.44, 13.52, 13.86, 24.62, -23.59, 7.11, 31.2, -30.04, 10.12],
  [-6.86, 17.73, 12.72, 34.94, -25.81, 12, 40.81, -34.95, 15],
];
// 三指沿左边框分布，小指托底。末节角度相对掌骨，单位为度。
const fingers = [
  [15.15, 18.97, 69.35],
  [-3.19, 44.11, 136.83],
  [-6.6, 41.31, 135.61],
  [-8, 68.38, 142.36],
];
const spread = [5.22, -0.38, -0.91, -1.7];
export type Tap = { x: number; y: number; thumb: boolean };
export const touch = (x: number, y: number): Tap => ({
  x,
  y,
  thumb: x >= 239 && x <= 286 && y > 439 && y < 546,
});

export function hold(left: Arm, device: Phone) {
  const hand = copyArm(left),
    cloth = left.root.getObjectByName("rolled-linen") as T.SkinnedMesh;
  // 独立手部标本仍能检查历史卷袖。正式双臂使用整件上衣。
  const shirt = cloth?.clone();
  if (shirt) {
    shirt.bind(hand.skeleton, new T.Matrix4());
    hand.root.add(shirt);
  }
  const clothFit = shirt ? elbowCloth(hand, shirt) : undefined;
  hand.root.scale.x = -0.001;
  // 握持在镜像前的右手坐标中求解。手机再反射一次，避免屏幕文字和法线翻转。
  const socket = new T.Group(),
    offset = new T.Vector3(-77.72, -101.61, -25.37);
  const grip = new T.Quaternion().setFromEuler(
    new T.Euler(173.796 * rad, 9.106 * rad, 25.3 * rad, "ZYX"),
  );
  socket.name = "phoneGripSocket";
  socket.quaternion.copy(grip).invert();
  socket.position.copy(offset).negate().applyQuaternion(socket.quaternion);
  hand.wrist.add(socket);
  socket.add(device.root);
  device.root.scale.x = -1;
  const center = new T.Vector3(),
    goal = new T.Vector3(),
    turn = new T.Quaternion(),
    q = new T.Quaternion(),
    e = new T.Euler();
  const tip = new T.Vector3(),
    pt = new T.Vector3();
  const indexRotation = new T.Quaternion().setFromEuler(
    e.set(0, rad * 19, rad * 36, "ZYX"),
  );
  const aim = [27, 43, 57],
    support = [
      [74, 149, 198],
      [72, 145, 196],
      [70, 145, 199],
    ];
  function pointing() {
    left.fingerPose(0, aim, -4);
    for (let i = 1; i < 4; i++) left.fingerPose(i, support[i - 1], -3);
    left.thumbPose(curledThumb, curledThumb, 0);
  }
  // 从真实食指指腹采样触点，整个手臂位移随目标变化，保持手指长度。
  left.pose(0, 1);
  pointing();
  left.wrist.quaternion.identity();
  left.root.updateMatrixWorld(true);
  const attrs = left.skin.geometry.attributes;
  for (let i = 0; i < attrs.position.count; i++)
    if (attrs.skinIndex.getX(i) === 14 && attrs.skinWeight.getX(i) > 0.75) {
      left.skin.getVertexPosition(i, pt).applyQuaternion(indexRotation);
      if (pt.z < tip.z) tip.copy(pt);
    }
  const thumb = new Array<number>(9);
  const held = new T.Group();
  held.name = "heldPhone";
  held.add(hand.root);
  function resetGrip() {
    clothFit?.select("r1");
    for (let i = 0; i < 4; i++) hand.fingerPose(i, fingers[i], spread[i]);
  }
  resetGrip();
  function pose(t: number, tap?: Tap, phase = 0, breath = 0) {
    const k = smooth(t, 0.09, 1),
      s = 1 - k;
    center.set(
      -14 - 152 * s,
      -2 - 355 * s + breath,
      -223 + 93 * s - 34 * Math.sin(k * Math.PI),
    );
    turn.setFromEuler(
      e.set(-0.048 + 0.22 * s, -0.08 + 0.57 * s, 0.035 - 0.56 * s, "ZYX"),
    );
    goal.copy(offset).applyQuaternion(turn).add(center);
    hand.place(goal, q.copy(turn).multiply(grip), true);
    const contact = smooth(phase, 0, 0.45) * (1 - smooth(phase, 0.56, 1));
    if (tap?.thumb) {
      const y = (0.5 - tap.y / H) * height;
      const i = y > -24.53 ? 0 : 1,
        h = T.MathUtils.clamp(
          i === 0 ? (-17.19 - y) / 7.34 : (-24.53 - y) / 10.72,
          0,
          1,
        );
      for (let j = 0; j < 9; j++)
        thumb[j] = T.MathUtils.lerp(pads[i][j], pads[i + 1][j], h);
      hand.thumbPose(rest, thumb, contact);
    } else hand.thumbPose(rest, openThumb, tap ? smooth(contact, 0, 0.75) : 0);
    if (tap && !tap.thumb && phase > 0 && phase < 1) {
      pointing();
      pt.set(
        (0.5 - tap.x / W) * width,
        (0.5 - tap.y / H) * height,
        face + 0.25,
      );
      pt.applyQuaternion(turn).add(center);
      pt.x *= -1;
      pt.x -= 165 * (1 - contact);
      pt.y -= 221 * (1 - contact);
      pt.z += 28 * Math.sin(Math.PI * contact);
      goal.copy(pt).sub(tip);
      left.place(goal, indexRotation, false);
    }
  }
  return { hand, clothFit, held, pose, socket, tip, device, resetGrip };
}
export type Hold = ReturnType<typeof hold>;
