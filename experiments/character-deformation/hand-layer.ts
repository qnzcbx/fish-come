import { V, Q, step, frame } from "../../src/character-core/rig";
import type { State } from "./pose";
import { seconds } from "../../src/characters/game/timing";

type Clip = { name: string; frame: number; mix: number; pressure: number };
type Bank = { takes: Record<string, [number, number]>; samples: Int16Array };
export type Sheet = {
  front: V;
  back: V;
  normal: V;
  corner: V;
  release: number;
};
const basis = (x: V, y: V) => frame(x, x.clone().cross(y));
const ramp = (t: number, a: number, b: number, c: number, d: number) =>
  step(t, a, b) * (1 - step(t, c, d));

// 动作帧来自 Handcraft 的 catalog，时间来自鱼来的实际拿取、承重和释放事件。
// 轨道使用绝对时刻求值，倒放、跳帧和三列对照都不依赖上一帧。
function cue(o: State, side: string, release: number): Clip | undefined {
  const t = o.t,
    right = side === "R",
    m = o.mode;
  const clip = (name: string, frame: number, mix: number, pressure = 0) => ({
    name,
    frame,
    mix,
    pressure,
  });
  if (m === "write" && right) {
    const u = Math.min(t, 3.97 - t);
    return clip(
      "Stylus",
      t < 2 ? Math.min(126, t * 78) : 134 + 94 * step(t, 2, 3.97),
      0.67,
      step(u, 1, 1.7) * 0.29,
    );
  }
  if (m === "seatSwipe" && !right)
    return clip("Swipe", 40 + (t - 1.39) * 167, 0.28);
  if (m === "rodWatch" || m === "rod" || m === "castLine" || m === "drawLine") {
    if (!right) return;
    if (m === "drawLine")
      return clip(
        "AdvanceLine",
        Math.min(174, t * 31),
        0.23,
        ramp(t, 1, 2.45, 3.3, 5.8),
      );
    return clip(
      "Rail",
      74 + 34 * step(t, 0.1, m === "rodWatch" ? 2.45 : 5.9),
      0.42,
      0.66 + 0.3 * Math.sin(t * 2.2),
    );
  }
  if (m === "fold" || m === "unfold") {
    const tick = m === "fold" ? 6 - t : t;
    return right
      ? clip("RollGrip", tick * 24, 0.32, 0.75)
      : clip("FollowLine", tick * 28, 0.26, 0.65);
  }
  if ((m === "cup" || m === "pot") && right) {
    const u = Math.min(t, 6 - t),
      loaded = step(u, 1.05, 1.93);
    const f =
      t < 3
        ? u < 1
          ? 63 * u
          : 63 + 29 * loaded + 14 * step(t, 2.7, 3)
        : 106 +
          14 * step(t, 3, 3.3) +
          42 * step(t, 3.3, 5.1) +
          64 * step(t, 5.1, 6);
    return clip(
      "Handle",
      f,
      (0.24 + 0.23 * (1 - step(u, 0.65, 1))) * step(u, 0, 0.43),
      loaded * (m === "pot" ? 1 : 0.4),
    );
  }
  if (
    ["next", "prev", "pinch", "cross", "drop"].includes(m) &&
    right === (m !== "prev")
  ) {
    const pinch = seconds.approach;
    const f =
      t <= pinch
        ? (t * 64) / pinch
        : t <= release
          ? 64 + (55 * (t - pinch)) / (release - pinch)
          : 119 + 71 * step(t, release, release + 0.77);
    return clip(
      "Pinch",
      f,
      0.33 * ramp(t, 0.5, 0.94, release + 0.14, 2.31),
      ramp(t, pinch - 0.2, pinch + 0.05, release - 0.01, release + 0.17) * 0.15,
    );
  }

  if (/Tap$|Swipe$|Phone$|lower/.test(m)) {
    if (right)
      return clip("Card", 61 * step(t, 0.1, seconds.phone), 0.12, 0.28);
    if (m.endsWith("Tap"))
      return clip(
        "Tap",
        42 + (t - seconds.phone - 0.31 - seconds.tap / 2) * 65,
        0.18,
      );
    return;
  }
  if (m === "lap" || m === "relax" || m === "idle")
    return clip("Rest", t * 37 + (right ? 0 : 37), m === "idle" ? 0.6 : 0.22);
}

export async function readHandBank(): Promise<Bank> {
  const url = new URL("./views/f/handcraft/motions.bin", location.href);
  const response = await fetch(url);
  const data = await response.arrayBuffer();
  const size = data.byteLength < 4 ? 0 : new DataView(data).getUint32(0, true);
  if (!response.ok || !size || size >= data.byteLength - 4)
    throw Error("请在实验目录运行 python -B pack_hands.py 生成手指轨道");
  const { rate, takes } = JSON.parse(
    new TextDecoder().decode(new Uint8Array(data, 4, size)),
  );
  const samples = new Int16Array(data, 4 + size);
  if (
    rate !== 60 ||
    Object.values(takes as Bank["takes"]).some(
      ([s, n]) => s < 0 || n < 2 || (s + n) * 64 > samples.length,
    )
  )
    throw Error("手部动作包损坏");
  return { takes, samples };
}

export function fingersFor(
  bank: Bank,
  bone: (name: string) => V,
  side: "L" | "R",
) {
  const h = "_" + side.toLowerCase();
  const names = ["thumb", "index", "middle", "ring", "pinky"];
  const joint = (k: number, n = 1) => bone(names[k] + "_0" + n + h).clone();
  const radial = joint(1).sub(joint(4));
  const palm = basis(
    joint(2)
      .lerp(joint(3), 0.5)
      .sub(bone("hand" + h)),
    radial,
  );
  const y = new V(0, 1, 0).applyQuaternion(palm);
  // 每条指骨均有自己的近端方向，避免错误地把外来骨轴、滚转或指长写入母版。
  const inverse = names.flatMap((_, k) =>
    [1, 2, 2].map((j) => basis(joint(k, j + 1).sub(joint(k, j)), y).invert()),
  );
  const q = (p: number) => new Q().fromArray(bank.samples, p).normalize();
  return (o: State, release = 1.87) => {
    if (o.handLayer === "original" || o.match !== "surface") return;
    const take = cue(o, side, release);
    if (!take) return;
    const [base, n] = bank.takes[take.name + h];
    const raw = o.handLayer === "bank";
    function sample(slot: number, lag = 0) {
      const t = Math.min(n - 1, Math.max(0, take!.frame - lag)),
        i = Math.floor(t);
      const p = (base + i) * 64 + slot * 4;
      const a = q(p);
      return i + 1 < n ? a.slerp(q(p + 64), t - i) : a;
    }
    const wrist = palm
      .clone()
      .multiply(sample(0))
      .multiply(palm.clone().invert());
    const load = new Q().slerp(
      wrist,
      raw
        ? 0
        : Math.min(0.22, 0.052 / Math.max(0.001, wrist.angleTo(new Q()))) *
            take.pressure,
    );
    return {
      raw,
      load,
      pressure: take.pressure,
      adapt(original: Q, hand: Q, k: number, j: number) {
        const index = k * 3 + j - 1;
        const lag = raw || take!.name === "Rest" ? 0 : [2, 0, 0.4, -1, -1.8][k];
        const fromClip = hand
          .clone()
          .multiply(palm)
          .multiply(sample(1 + index, lag))
          .multiply(inverse[index]);
        const strength =
          take!.mix * (k === 0 ? 0.72 : 1) * (j === 3 ? 0.86 : 1);
        // 掌根对齐后，拇食指已经在竿的两侧。保留原握距，后三指分时收紧。
        const anchor =
          k < 2 && ["Rail", "RollGrip", "AdvanceLine"].includes(take!.name);
        return raw
          ? fromClip
          : original.slerp(fromClip, anchor ? strength * 0.02 : strength);
      },
    };
  };
}
