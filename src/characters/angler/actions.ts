import { V, type Rig } from "../../character-core/rig";
import {
  solve as sample,
  clips,
  type Settings,
  type Clip,
} from "../../character-core/motion";
import { grip } from "../../character-core/digits";
import { poses as handData } from "../../life/poses";
import { targets } from "./contacts";
import { bench } from "../../walk/site";
export const poses = [
  "自然垂臂",
  "双臂前伸",
  "上臂外展",
  "单侧抬肩",
  "旋前与旋后",
  "坐姿放松",
  null, // 旧编号 6 回落到自然垂臂，保留其余动作的历史链接。
  "携竿",
  "展竿",
  "坐姿持竿",
  "收竿",
  "标准坐姿",
  "坐下与起身",
  "单臂前伸",
  "屈肘 90°",
  "深屈肘",
  "抬腕看表",
  "交叉伸手",
  "捏线",
  "青瓷茶杯",
  "翻书",
  "手机",
  "绑定姿态",
];

const custom = [grip(handData.cup), grip(handData.next), grip(handData.pot)];
export const actions: Clip[] = [
  "idle",
  "reach",
  "abduct",
  "shrug",
  "rotate",
  "relax",
  "idle",
  "idle",
  "idle",
  "seated",
  "idle",
  "sit",
  "transition",
  "extend",
  "bend",
  "flex",
  "wrist",
  "cross",
  "inspect",
  "inspect",
  "inspect",
  "inspect",
  "bind",
  "seated",
  "inspect",
];
poses.push("持竿同时看表", "提壶接触");
export function sampleAction(p: number, t: number, corner?: V) {
  const id = p === 23 ? 9 : p;
  const grips = targets(id, t, corner);
  const hands: import("../../character-core/motion").Contacts = grips;
  if (p === 8 || p === 10) {
    if (hands.L) hands.L.pole = new V(1.34, -1, -0.66);
    if (hands.R) hands.R.pole = new V(-1.34, -1, 0.38);
  }
  if (hands.R && [19, 20, 24].includes(p))
    hands.R.grip = custom[p === 24 ? 2 : p - 19];
  return {
    clip: actions[p] ?? "idle",
    hands,
    yaw: p === 9 ? -6 : undefined,
    wrist: p === 23 ? 1 : undefined,
  };
}
export function solve(
  r: Rig,
  o: Omit<Settings, "pose" | "seatHeight"> & { pose: number },
  corner?: V,
) {
  const { clip, hands, yaw, wrist } = sampleAction(o.pose, o.t, corner);
  return sample(
    r,
    { ...o, pose: clips[clip], seatHeight: bench.height, yaw, wrist },
    hands,
  );
}
