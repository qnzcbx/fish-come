import { MathUtils as M } from "three";
import { pole, type Tackle } from "./physics";

// 每节四次短行程。收竿和取消均沿同一条时间轴倒放。
const start = 1.04,
  period = 0.87,
  pulls = 4,
  count = 3 * pulls;
export const finish = start + period * count,
  duration = finish + 2.13;
const ease = (v: number, a: number, b: number) => {
  const k = M.clamp((v - a) / (b - a), 0, 1);
  return k * k * k * (10 + k * (6 * k - 15));
};
export function strokes(t: Tackle) {
  const state = {
    section: 3,
    index: 0,
    local: 0,
    at: 0,
    radius: 0,
    grip: 0,
    side: 0,
    reach: 0,
    draw: 0,
    work: 0,
    guide: 0,
    turn: 0,
  };
  function update(time: number) {
    const clock = M.clamp((time - start) / period, 0, count);
    const i = Math.min(count - 1, Math.floor(clock)),
      u = clock - i,
      n = 3 - Math.floor(i / pulls),
      j = i % pulls;
    // 每节起手慢一点，换握后逐步提速，末次抽至锁紧。各段首尾速度仍为零。
    const pull = ease(
        u,
        0.15,
        j === 0 ? 0.643 : j === 1 ? 0.592 : j === 2 ? 0.57 : 0.625,
      ),
      back = ease(u, 0.74, 0.995);
    const enter = ease(time, 0, start),
      exit = ease(time, finish + 0.25, finish + 1.82);
    const draw = pull * (1 - back);
    state.index = i;
    state.section = n;
    state.work = enter * (1 - exit);
    state.turn = -0.445 * state.work;
    state.draw = draw;
    t.extension = (i + pull) / count;
    t.release = ease(time, finish + 0.66, finish + 2.03);
    // 记录被夹住的材料坐标，抽出时它在内管上的位置不变。初次只夹露出外管的一小段。
    const [len, closed, opened, root, tip] = pole.sections[n],
      outer = pole.sections[n - 1];
    const range =
      ((opened - outer[2] - closed + outer[1]) * (t.cfg.length - pole.packed)) /
      (pole.length - pole.packed);
    const collar = outer[0] + outer[1],
      local = collar - closed + (j ? 0.027 : 0.008) - (j * range) / pulls;
    const next =
      j === pulls - 1 && n > 1
        ? pole.sections[n - 2][0] + pole.sections[n - 2][1] + 0.008
        : collar + 0.027;
    const locked = t.offset(n) + local;
    state.local = local;
    state.at = M.lerp(locked, next, back);
    const size = M.lerp(root, tip, local / len) * 500;
    state.radius = size * (local > len - 0.05 ? 1.14 : 1);
    const reach =
      ease(time, 0.66, start + 0.05) *
      (1 - ease(time, finish + 0.68, finish + 1.23));
    const guide = ease(time, finish - 0.06, finish + 0.46);
    state.guide = guide;
    state.reach = reach;
    state.grip =
      (ease(u, 0.012, 0.146) * (1 - ease(u, 0.646, 0.75)) * (1 - guide) +
        ease(time, finish + 0.39, finish + 0.57) *
          (1 - ease(time, finish + 0.66, finish + 0.8))) *
      reach;
    state.side =
      0.034 * ease(u, 0.75, 0.84) * (1 - ease(u, 0.84, 1)) * (1 - guide);
  }
  return { update, state, period, start };
}
