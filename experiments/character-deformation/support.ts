import { atDesk } from "./desk-cycle";
import { seconds } from "../../src/characters/game/timing";
import { sampleTime } from "./motion";
import { fitPalm } from "./surface";
import type { Character, Side } from "../../src/character-core";
import { V, X, axis, step, hinge, swing } from "../../src/character-core/rig";
import type { State } from "./pose";

// 复用原有过渡动画的骨架和指形。屈髋先于受力，接触后骨盆才向后滚动。
export function sitClock(t: number) {
  const r = Math.max(0, Math.min(t, 6 - t));
  return Math.min(3, r * 1.26);
}
export function seatProgress(o: State, seated: boolean) {
  if (!seated) return { amount: 0, load: 0, spread: 0 };
  if (o.mode !== "settle") return { amount: 1, load: 1, spread: 1 };
  const t = sitClock(o.t);
  const amount = step(0.5 - 0.5 * Math.cos((t * Math.PI) / 3), 0.055, 0.7);
  return { amount, load: step(amount, 0.93, 1), spread: step(t, 0.63, 2.74) };
}
type Bearing = ReturnType<typeof seatProgress>;

// 以双脚为支点反推髋高。保留膝关节微屈，左右腿取都能触地的高度。
export function standingHeight(hip: V, foot: V, thigh: V, shin: V) {
  const a = thigh.length(),
    b = shin.length();
  const flex = (2 * Math.PI) / 180;
  const reach2 = a * a + b * b + 2 * a * b * Math.cos(flex);
  return (
    foot.y +
    Math.sqrt(
      Math.max(0, reach2 - (hip.x - foot.x) ** 2 - (hip.z - foot.z) ** 2),
    )
  );
}
export function standingShare(o: State, seated: boolean, amount: number) {
  if (!o.ground) return 0;
  if (o.mode === "settle") return 1 - step(amount, 0, 0.16);
  return seated ? 0 : 1;
}

// 双脚作为支点。落座后膝盖延迟向外展开，越接近伸直，越保留髌骨的朝向。
export function balance(
  a: Character,
  s: Side,
  o: State,
  progress: Bearing,
  foot: V,
  start: V,
  pole: V,
  b: V,
  c: V,
  fitted: boolean,
) {
  const r = a.rig,
    d = s === "L" ? 1 : -1;
  if (fitted) {
    const { amount, spread } = progress;
    const plant = o.mode === "settle" || atDesk(o.mode);
    if (!plant) foot.z += 0.034 * amount;
    pole
      .normalize()
      .lerp(new V(d * (0.17 + 0.067 * spread + 0.008 * d), 0, 1), amount);
  }
  const mid = hinge(start, foot, b.length(), c.length(), pole);
  const upper = mid.clone().sub(start),
    lower = foot.clone().sub(mid);
  const extend =
    o.mode === "extend" && s === o.side
      ? step(o.t, 0.54, 2.48) * (1 - step(o.t, 3.12, 5.38))
      : 0;
  if (extend > 0) {
    const across = upper.clone().cross(lower).normalize();
    // 小腿摆过竖直方向时踝会低于原来位置，髋先屈曲给后跟和鞋底让出净空。
    const lift = 2.2 * extend + 42 * extend * Math.exp(-extend / 0.173);
    upper.applyQuaternion(axis(across, -lift));
    const flex = upper.angleTo(lower);
    lower.applyQuaternion(axis(across, extend * (14 - (flex * 180) / Math.PI)));
  }
  const qa = swing(b, upper),
    qb = swing(c, lower);
  if (fitted && progress.amount > 0) {
    // 屈膝和外展共用一条铰链轴，避免股骨与胫骨各自取最短旋转后剪切膝侧。
    const across = upper.clone().cross(lower).normalize();
    const share = progress.amount * step(upper.angleTo(lower), 0.07, 0.24);
    for (const [segment, rotation] of [
      [upper, qa],
      [lower, qb],
    ] as const) {
      const along = segment.clone().normalize();
      const x = X.clone()
        .applyQuaternion(rotation)
        .projectOnPlane(along)
        .normalize();
      const twist = Math.atan2(
        along.dot(x.clone().cross(across)),
        x.dot(across),
      );
      rotation.premultiply(axis(along, (twist * 180 * share) / Math.PI));
    }
  }
  r.turn("Thigh" + s, qa);
  r.turn("Shin" + s, qb);
  r.turn("Knee" + s, qa.clone().slerp(qb, 0.5));
  const q = r.delta["Foot" + s].clone();
  if (extend) q.multiply(axis(X, -67 * extend));
  r.turn("Foot" + s, q);
}

// 只调整已来到同侧膝上的支撑手。握物端、纸页端及正在抬起的手由原目标约束。
export function restPalm(
  a: Character,
  s: Side,
  o: State,
  clay: boolean,
  progress: Bearing,
) {
  if (!progress.load || atDesk(o.mode)) return;
  const r = a.rig,
    hand = "Hand" + s,
    upper = "Upper" + s,
    fore = "Fore" + s;
  const wrist = r.pos(hand),
    knee = r.pos("Shin" + s);
  const rel = wrist.clone().sub(knee);
  let share =
    progress.load *
    (1 - step(Math.abs(rel.z + 0.111), 0.042, 0.103)) *
    (1 - step(Math.abs(rel.x), 0.056, 0.124)) *
    (1 - step(rel.y, 0.173, 0.248)) *
    step(rel.y, 0.063, 0.108);
  // 接触目标转向面板时，先解除膝面的支撑，再允许手掌穿过膝盖上方的空间。
  if (s === "L" && o.mode.endsWith("Tap")) {
    const u = (sampleTime(o, o.motion) - seconds.phone - 0.31) / seconds.tap;
    share *= 1 - step(u, 0, 0.135) * (1 - step(u, 0.865, 1));
  }
  if (share < 1e-5) return;
  const start = r.pos(upper),
    el = r.pos(fore),
    finger = r.pos("D31" + s);
  const d = s === "L" ? 1 : -1;
  const fingerOffset = finger.sub(wrist).applyQuaternion(axis(X, -5 * share));
  const goal = wrist.clone();
  goal.y +=
    (knee.y + (clay ? 0.092 : 0.104) - wrist.y - fingerOffset.y) * share;
  goal.x += (knee.x - d * 0.009 - wrist.x - fingerOffset.x) * share;
  goal.z += (knee.z - 0.018 - wrist.z - fingerOffset.z) * share;
  const tilt = fitPalm(a, s, clay, wrist, goal, share);
  const joint = hinge(
    start,
    goal,
    r.link(upper, fore).length(),
    r.link(fore, hand).length(),
    el.clone().sub(start),
  );
  const armQ = swing(el.clone().sub(start), joint.clone().sub(start));
  const foreQ = swing(wrist.sub(el), goal.sub(joint));
  r.turn(upper, armQ.multiply(r.delta[upper]));
  r.turn(fore, foreQ.clone().multiply(r.delta[fore]));
  r.turn("Elbow" + s, r.delta[upper].clone().slerp(r.delta[fore], 0.5));
  for (const part of ["Roll1", "Roll2", "Roll3"])
    r.turn(part + s, foreQ.clone().multiply(r.delta[part + s]));
  r.turn(hand, tilt.multiply(r.delta[hand]));
}
