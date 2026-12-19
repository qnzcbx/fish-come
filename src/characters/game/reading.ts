import * as T from "three";
import { frame, palm, up, type V } from "../../character-core/rig";
import { grip, type Grip } from "../../character-core/digits";
import type { Contact, Support } from "../../character-core";
import { poses } from "../../life/poses";
import { objectPose } from "../angler/contacts";
import { ease } from "./locomotion";
import { deskY, deskLayout, center } from "../../plan";
const P = T.Vector3;
const pinch = { next: grip(poses.next), prev: grip(poses.prev) };
const spread: Grip = {
  curl: [
    [9.36, 16.24, 21.3, -2.4],
    [7.26, 12.75, 17.49, -0.81],
    [9.34, 13.61, 17.56, 1.8],
    [10.55, 15.89, 23.51, 3.85],
  ],
  thumb: [-9.21, -23.65, -1.79, 5.44, -1.59, -3.35, 6.06, -0.9, -0.46],
};
function rest(side: number, group: T.Group) {
  const q = frame(
    new P(-side * (side > 0 ? 0.066 : 0.045), 0.068, 1),
    new P(0.04, side, 0.06 * side),
  ).multiply(palm.clone().invert());
  return {
    at: group.worldToLocal(
      new P(
        center - side * (side > 0 ? 0.338 : 0.322),
        deskY + 0.03248,
        deskLayout.edge - (side > 0 ? 0.053 : 0.046),
      ),
    ),
    q,
  };
}
// 从放松支撑进入对掌。食指先贴纸，拇指随翘起的页角闭合，后三指保持弯曲。
function fingers(
  kind: "prev" | "next",
  reach: number,
  turn: number,
  leave: number,
  palmSize: number,
) {
  const shape = pinch[kind];
  // 掌长影响指腹的落点。保留纸厚所需的拇指间隙，食指按掌长做微量侧展。
  const long = T.MathUtils.smoothstep(palmSize, 0.09642, 0.09696);
  const roll = kind === "next" ? ease(turn, 0.1, 0.32) : 0;
  const spreadIndex =
    kind === "prev"
      ? 0.39 * long
      : T.MathUtils.lerp(-0.04, 0.8, long) -
        roll * T.MathUtils.lerp(2.1, 0.61, long);
  const thumb =
    ease(reach, 0.25, 1) *
    (0.84 +
      (kind === "next" ? 0.143 : 0.151) *
        ease(turn, 0, kind === "prev" ? 0.125 : 0.14)) *
    (1 - ease(leave, 0, 0.417));
  return {
    curl: shape.curl.map((row, i) =>
      row.map((x, j) =>
        T.MathUtils.lerp(
          spread.curl[i][j],
          x +
            (i === 0 && j === 3 ? spreadIndex : 0) +
            (kind === "next" && i === 0 && j === 2 ? 0.29 * long : 0),
          ease(reach, 0.04 * i, 0.92 + 0.02 * i) *
            (1 - ease(leave, 0.04 * i, 0.77 + 0.05 * i)),
        ),
      ),
    ),
    // 随页角翻起再逐渐收拢虎口，避免指腹在翻转中途提前越过纸面。
    thumb: shape.thumb.map((x, i) =>
      T.MathUtils.lerp(
        spread.thumb[i],
        x + (i === 0 ? 0.61 * roll * ease(turn, 0.37, 0.46) : 0),
        thumb,
      ),
    ),
  };
}
export function approach(
  t: number,
  reading: boolean,
  done: boolean,
  continued = false,
) {
  return done ? 1 : reading ? ease(t) : ease(t, 0, continued ? 0.33 : 0.62);
}
export function readingPose(
  group: T.Group,
  s: Support,
  kind: "prev" | "next",
  point: V,
  rotation: T.Quaternion,
  t: number,
  free: number,
  reading: boolean,
  done: boolean,
  body: number,
  palmSize: number,
) {
  const prev = kind === "prev";
  const hold = reading && !done;

  const reach = done || hold ? 0 : ease(t, 0.37, 1);
  const sweep = done ? 1 : ease(t - 1);
  const across = prev ? 1 - sweep : sweep;
  const load = done || hold ? 0 : ease(t, 0.32, 0.95) * (1 - free);
  const leave = done ? 1 : Math.sqrt(free);
  // 两腕以桌面为基准。跨身时少量转胸，骨盆保持在坐垫上。
  s.lean = T.MathUtils.lerp(s.lean, 17, body) + load * (1.5 + across * 2.5);
  s.bank = load * (0.45 - 1.05 * across);
  s.twist = T.MathUtils.lerp(s.twist, 0, body) + load * (2 + across * 7);
  s.advance = load * (0.08 + 0.16 * across);
  s.offset.z += 0.014 * body;
  s.offset.y += 0.005 * body + 0.005 * Math.sin(body * Math.PI);
  const L: Contact = {
    ...rest(1, group),
    weight: body,
    grip: spread,
    restGrip: 5,
    curl: body,
    supportReach: 0.49 * body,
    elbowPlane: 0.62 * body,
    pole: new P(0.66, -0.71, -0.58),
    arc: new P(0.042, 0.174, -0.025),
  };
  const R: Contact = {
    ...rest(-1, group),
    weight: body,
    grip: spread,
    restGrip: 5,
    curl: body,
    elbowPlane: 0.85 * body,
    pole: new P(-0.59, -0.74, -0.63),
    arc: new P(-0.046, 0.18, -0.025),
    rollCenter: 78,
  };
  if (reach > 0) {
    // 围绕真实夹点转掌，让过脊时指尖方向延续前臂方向。
    const yaw = prev ? 0.29 * (1 - sweep) : 0.115 + 0.65 * ease(t, 1.025, 1.53);
    const lift = prev ? 0.24 * ease(t, 1.03, 1.45) : 0.59 * ease(t, 1.03, 1.46);
    // 捏稳后绕夹点转动前臂，让拇指随纸面翻到视线一侧。
    const open = prev ? 0 : 1.12 * ease(t, 1.08, 1.41);
    const g = objectPose(
      kind,
      point,
      rotation
        .clone()
        .premultiply(new T.Quaternion().setFromAxisAngle(new P(1, 0, 0), lift))
        .premultiply(new T.Quaternion().setFromAxisAngle(up, yaw))
        .premultiply(
          new T.Quaternion().setFromAxisAngle(
            new P(-0.51, 0.22, -0.79).normalize(),
            open,
          ),
        ),
    );
    const w = reach * (1 - free);
    const a = group.worldToLocal(g.at);
    R.at.lerp(a, w);
    const arch = Math.sin(Math.PI * reach) * (1 - free);
    R.at.y += (prev ? 0.118 : 0.064) * arch + 0.055 * Math.sin(Math.PI * free);
    R.at.z -= 0.037 * arch;
    R.q!.slerp(g.q.premultiply(group.quaternion.clone().invert()), w);
    // 未触纸时先转掌，放手后延续掌骨方向，避免手背突然向小臂内侧折回。
    const follow = prev
      ? 0.49 * arch
      : 0.16 * arch + 0.24 * Math.sin(Math.PI * Math.sqrt(free));
    R.q!.premultiply(new T.Quaternion().setFromAxisAngle(up, follow));
    // 触纸前与撤回时手掌随前臂抬起，夹持段仍以变形后的纸面为准。
    const float = (prev ? 0.39 : 0.27) * arch + 0.12 * Math.sin(Math.PI * free);
    R.q!.premultiply(
      new T.Quaternion().setFromAxisAngle(new P(-1, 0, 0), float),
    );
    R.grip = fingers(kind, reach, t - 1, leave, palmSize);
    // 跨身够左页时肘窝先抬离桌沿，再随纸张转回，避免卷袖压入桌面。
    const clear = prev ? ease(t, 0.48, 0.85) * (1 - ease(t, 1.1, 1.44)) : 0;
    R.pole!.y += 0.74 * clear + 0.08 * load * ease(t, 1, 1.45);
  }
  return { hands: { L, R }, body, across, load };
}
