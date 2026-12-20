import { seconds } from "../../src/characters/game/timing";
import type { State } from "./pose";

// 同一张桌子的各动作共用一套支撑和道具。连续回放只切换手上任务及其局部时间。
export const atDesk = (mode: string) =>
  [
    "readingTea",
    "readLap",
    "read",
    "cup",
    "pot",
    "next",
    "prev",
    "pinch",
    "cross",
    "drop",
  ].includes(mode);

// 让后腰和衣摆与椅背横档分离。三个桌前动作共用同一把椅子。
export const deskChairPull = 0.055;

const turnDuration = seconds.approach + seconds.turn + seconds.withdraw + 0.67;
export const cycle = { pot: 1, cup: 7.5, next: 14.5 };
export const readingMarks = [
  [0.5, "读书"],
  [2, "取壶"],
  [4, "倒茶"],
  [8.5, "取杯"],
  [10.5, "饮茶"],
  [12.5, "放杯"],
  [14, "再读"],
  [16.14, "翻页"],
] as const;
export function deskDuration(mode: string) {
  if (mode === "readLap") return 5;
  if (mode === "readingTea") return cycle.next + turnDuration;
  return mode === "cup" || mode === "pot" ? 6 : turnDuration;
}
export function deskPhase(o: State): State {
  if (o.mode !== "readingTea") return o;
  const t = o.t;
  if (t >= cycle.next) return { ...o, mode: "next", t: t - cycle.next };
  for (const mode of ["pot", "cup"] as const) {
    const local = t - cycle[mode];
    if (local >= 0 && local < 6) return { ...o, mode, t: local };
  }
  return { ...o, mode: "read", t };
}
