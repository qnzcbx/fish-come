import { type Character } from "../../src/character-core";
import {
  V,
  X,
  up,
  front,
  hinge,
  axis,
  swing,
  step,
} from "../../src/character-core/rig";
import { width, height } from "../../src/phone/model";
import { seconds } from "../../src/characters/game/timing";
import type { State } from "./pose";

// 将收机末段的高速度分摊到回程与原有短暂停顿内。保留按下屏幕与开始收机的时刻。
export function sampleTime(o: State, coordinated: boolean) {
  if (!coordinated || !/Phone$|Tap$|lower/.test(o.mode)) return o.t;
  const tap = o.mode.endsWith("Tap");
  const start = seconds.phone + 0.85 + (tap ? seconds.tap : 0);
  if (tap && o.t > seconds.phone && o.t < start) {
    // 点击时刻两边各借用一段阅读停留。坐姿需从膝上抬手，站姿左手已在胸前。
    const extra = o.mode === "seatTap" ? 0.25 : 0.115;
    const half = seconds.tap / 2;
    const mid = seconds.phone + 0.31 + half;
    const u = Math.max(-1, Math.min(1, (o.t - mid) / (half + extra)));
    // 两端保持原有阅读姿态，避免取机或收机过程也被变速。
    if (o.t < mid - half - extra)
      return seconds.phone + (o.t - seconds.phone) * (0.31 / (0.31 - extra));
    if (o.t > mid + half + extra)
      return (
        start -
        (start - o.t) * ((start - mid - half) / (start - mid - half - extra))
      );
    return mid + half * u;
  }
  if (o.t <= start) return o.t;
  const u = Math.min(1, (o.t - start) / (seconds.lower + 0.126));
  const travel = seconds.lower * (u + 0.121 * Math.sin(Math.PI * u));
  return start + travel + Math.max(0, o.t - start - seconds.lower - 0.126);
}

// 绝对时间采样，可任意倒放。手与纸面接触期间沿用控制器求出的掌根、掌向与指节。
export function coordinate(
  a: Character,
  o: State,
  seated: boolean,
  clearance?: V,
) {
  const r = a.rig,
    t = sampleTime(o, true),
    watch = o.mode.endsWith("Watch"),
    mobile = /Phone$|Tap$|lower/.test(o.mode);
  const paper = ["next", "prev", "cross", "drop", "pinch", "read"].includes(
    o.mode,
  );
  const resting = o.mode === "relax" || o.mode === "lap";
  if (!watch && !mobile && !paper && !resting) return;
  const lift = paper ? seconds.approach : watch ? seconds.watch : seconds.phone;
  const release =
    lift +
    (paper ? seconds.turn : 0.85 + (o.mode.endsWith("Tap") ? seconds.tap : 0));
  const fall = paper ? seconds.withdraw : seconds.lower;
  // 视线较早进入目标区，回程时肘先落、指节后松。支撑手保留原来的接触。
  const stage = (start: number, full: number, drop: number, end: number) =>
    resting
      ? 0
      : step(t, lift * start, lift * full) *
        (1 - step(t, release + drop * fall, release + end * fall));
  const eyes = stage(0, 0.62, -0.08, 0.71),
    trunk = stage(0.052, 0.83, -0.1, 0.93),
    send = stage(0.11, 0.92, 0, 0.85);
  const wind = resting
    ? 0
    : step(t, 0, lift * 0.33) * (1 - step(t, 0.33 * lift, lift * 0.76));
  const transit = resting
    ? 0
    : step(t, 0.08 * lift, 0.47 * lift) * (1 - step(t, 0.52 * lift, lift));
  const lower = resting
    ? 0
    : step(t, release, release + fall * 0.48) *
      (1 - step(t, release + fall * 0.48, release + fall));
  const track =
    paper && o.mode !== "read"
      ? step(t, lift - 0.09, lift + seconds.turn * 0.66)
      : 0;
  const lead = watch
    ? 1
    : paper
      ? (o.mode === "prev" ? 1 : -1) * (1 - 2 * track)
      : -1;
  const targets = (["L", "R"] as const).map((s) => ({
    s,
    base: r.pos("Upper" + s),
    elbow: r.pos("Fore" + s),
    wrist: r.pos("Hand" + s),
  }));
  const pitch = seated ? 1.65 : 0.86,
    yaw = lead * (paper ? 1.52 : 1.03);
  for (const [name, amount] of [
    ["Chest", 0.55],
    ["Thorax", 1],
    ["Neck", 1.3],
    ["Head", 1.9],
  ] as const) {
    const gaze = name === "Neck" || name === "Head";
    const f = amount * (gaze ? eyes : trunk);
    r.turn(
      name,
      axis(up, yaw * f)
        .multiply(axis(X, pitch * f + (gaze ? wind * 2.6 : 0)))
        .multiply(r.delta[name]),
    );
  }
  for (const target of targets) {
    const { s, elbow, base, wrist } = target;
    const sign = s === "L" ? 1 : -1;
    const active = watch ? s === "L" : s === "R";
    const drive = active ? 1 : mobile && !seated ? 0.42 : 0.1;
    const cl = "Clav" + s,
      scapula = "Scapula" + s,
      arm = "Upper" + s,
      fore = "Fore" + s;
    const prev = wrist.clone(),
      links = [r.link(arm, fore).length(), r.link(fore, "Hand" + s).length()];
    const reach =
      drive * ((seated ? 3 : 2.1) * send - 1.65 * wind + 0.6 * transit);
    const elevate = drive * (1.65 * transit - 0.92 * lower - 0.68 * send);
    const clav = r.delta[cl].clone();
    const rotate = axis(up, -sign * reach).multiply(
      axis(front, sign * elevate),
    );
    r.turn(cl, rotate.multiply(clav));
    // 若接触点已接近伸展极限，将锁骨转向可达区域，绝不按距离缩放长骨。
    let shoulder = r.pos(arm);
    if (shoulder.distanceTo(wrist) > links[0] + links[1] - 0.00001) {
      const origin = r.pos(cl);
      r.turn(
        cl,
        swing(shoulder.clone().sub(origin), base.clone().sub(origin)).multiply(
          r.delta[cl],
        ),
      );
      shoulder = r.pos(arm);
    }
    r.turn(
      scapula,
      axis(up, -sign * (reach * 1.58 + 0.4 * trunk))
        .multiply(axis(front, sign * (elevate + drive * send)))
        .multiply(r.delta[scapula]),
    );
    const sweep = transit + 0.73 * lower;
    if (resting && a.outfit === "clay" && o.ground) {
      // 脱鞋后膝盖随足底下降。掌根跟随部分高度差，指端保留自然屈曲。
      wrist.y -= 0.011;
    }
    if (!paper && !resting && active) {
      wrist.add(
        new V(
          sign * (watch ? 0.028 : 0.016) * sweep,
          -0.018 * transit - 0.036 * lower,
          -0.016 * sweep,
        ),
      );
    }
    if (s === "L" && clearance) wrist.add(clearance);
    const pole = elbow.clone().sub(base);
    const chord = wrist.clone().sub(shoulder).normalize();
    const plane =
      drive *
      (paper
        ? 4 * send - 6 * track * trunk
        : (watch ? (seated ? -5 : -3) : 3) * send + 5.7 * transit - 4 * lower);
    pole.applyQuaternion(axis(chord, sign * plane));
    const joint = hinge(shoulder, wrist, links[0], links[1], pole);
    const upper = swing(elbow.clone().sub(base), joint.clone().sub(shoulder));
    const distal = swing(prev.sub(elbow), wrist.sub(joint));
    r.turn(arm, upper.multiply(r.delta[arm]));
    r.turn(fore, distal.clone().multiply(r.delta[fore]));
    r.turn("Elbow" + s, r.delta[arm].clone().slerp(r.delta[fore], 0.5));
    for (const n of ["Roll1", "Roll2", "Roll3"])
      r.turn(n + s, distal.clone().multiply(r.delta[n + s]));
    // 表带随桡侧转动，掌骨只在过渡时跟随。夹持时不改变捏点。
    const roll = watch && active ? -8 * transit + 4.5 * lower : 0;
    const axisFore = r
      .pos("Hand" + s)
      .sub(joint)
      .normalize();
    if (roll)
      for (let j = 1; j <= 3; j++)
        r.turn(
          "Roll" + j + s,
          axis(axisFore, (roll * j) / 3).multiply(r.delta["Roll" + j + s]),
        );
    r.turn("Hand" + s, axis(axisFore, roll).multiply(r.delta["Hand" + s]));
    if (watch && active) {
      for (let i = 2; i <= 5; i++) {
        const amount =
          step(t, release + (i - 2) * 0.025, release + 0.29 + (i - 2) * 0.034) *
          (1 - step(t, release + 0.48, release + fall));
        r.bones["D" + i + "1" + s].quaternion.multiply(
          axis(up, (3 + i * 0.8) * (amount - 0.65 * transit)),
        );
      }
    }
  }
}

// 在设备自身的毫米坐标里判断指腹与面板的位置。先绕至屏幕前，再逐渐减小法向净空。
// 手指沿法线离开，反向播放同样成立。边缘外用较宽的过渡带，避免擦过边框时突然弹起。
export function panelClearance(pad: V, target: V, t: number) {
  const phase = (t - seconds.phone - 0.31) / seconds.tap;
  const active = step(phase, 0, 0.21) * (1 - step(phase, 0.79, 1));
  const outside = Math.max(
    Math.abs(pad.x) - width / 2,
    Math.abs(pad.y) - height / 2,
  );
  const radius = Math.hypot(pad.x - target.x, pad.y - target.y);
  const rise = target.z + 14 * (1 - Math.exp(-((radius / 38) ** 2))) - pad.z;
  return Math.max(0, rise) * active * (1 - step(outside, 18, 212));
}
