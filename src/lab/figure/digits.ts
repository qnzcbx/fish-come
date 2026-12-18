import { V, Q, X, up, front, rad, axis, palm, frame, type Rig } from "./rig";
import { poses } from "../../life/poses";
export const shapes = [
  "自然",
  "握柄",
  "斜握",
  "夹梢",
  "捏线",
  "搭膝",
  "茶杯",
  "页角",
  "手机",
  "抬腕",
  "前伸",
  "外展",
];
const curl = [
  [
    [12, 33, 46, -3],
    [16, 39, 54, -0.7],
    [19, 42, 55, 1.5],
    [21, 46, 60, 4],
  ],
  [
    [16.25, 57.55, 111.21, 0.27],
    [39.44, 117.31, 167.52, -2.08],
    [55.21, 120.4, 172.26, 1.77],
    [49.05, 108.33, 159.07, 4.03],
  ],
  [
    [-2.91, 26.02, 59.18, -2.96],
    [27.73, 101.55, 166.64, 0.43],
    [53.25, 127.02, 174.98, 1.57],
    [60.81, 144.94, 182.1, 2.98],
  ],
  [
    [36.65, 86.89, 128.65, -1.78],
    [38, 93, 122, -0.65],
    [41, 102, 133, 2.5],
    [43, 108, 140, 5],
  ],
  [
    [39.26, 88.24, 132.85, -2.15],
    [46, 107, 146, 0],
    [53, 115, 155, 3],
    [58, 125, 165, 6],
  ],
  [
    [11, 29, 43, -6],
    [6, 22, 38, -2],
    [8.6, 28, 40, 3],
    [13.5, 30, 46, 7],
  ],
  ...[poses.cup, poses.next].map((a) =>
    [0, 1, 2, 3].map((i) => [...a.slice(6 + 3 * i, 9 + 3 * i), a[18 + i]]),
  ),
  [
    [15.15, 18.97, 69.35, 5.22],
    [-3.19, 44.11, 136.83, -0.38],
    [-6.6, 41.31, 135.61, -0.91],
    [-8, 68.38, 142.36, -1.7],
  ],
  [
    [35, 91, 124, -1.6],
    [41, 98, 135, -0.3],
    [47, 105, 141, 1.5],
    [51, 111, 149, 4.3],
  ],
  [
    [17, 39, 57, 5.1],
    [19, 44, 63, 1.1],
    [22, 48, 68, -1.4],
    [25, 53, 72, -4.8],
  ],
  [
    [7, 19, 29, -5],
    [10, 23, 34, -1],
    [13, 29, 41, 2],
    [16, 35, 48, 6],
  ],
];
const thumbs = [
  [4, -6, 4, 4, -3, 3, 8, -2, 1],
  [12.09, 1.94, 12.55, 9.13, -2, 5.79, 16.29, -22.69, 2.22],
  [11.22, -5, 19.27, 8.23, -2.35, 7.44, 12, -18, 1.24],
  [6.06, 0, 8.94, 20.9, 0.15, 4.35, 21.76, -13.97, 2.1],
  [12.51, 0.03, 8.02, 16.91, -2.05, 3.3, 20.17, -10.56, 0.94],
  [-10, -12, 3, 5, 3, 0, 6, 0, 0],
  poses.cup.slice(22),
  poses.next.slice(22),
  [-1.26, 2.7, -7.19, -0.45, 4.03, 2.88, 5.38, -9.8, 0.69],
  [9, -3, 7, 10, -2, 3, 13, -11, 1],
  [3, -6, 3, 3, -3, 2, 7, -3, 0],
  [5, -9, 4, 6, -3, 4, 10, -4, 1],
];
export function fingers(r: Rig, side: string, h: Q, shape: number, amount = 1) {
  const s = side === "L" ? 1 : -1;
  const base = r.study ? frame(new V(s, 0, 0), up) : palm;
  // 坐下时从松弛指形连续过渡到搭膝，避免刚开始移动就突然伸直手指。
  const mix = (idle: readonly number[], target: readonly number[]) =>
    amount >= 1
      ? target
      : target.map((v, i) => idle[i] + (v - idle[i]) * amount);
  const thumb = new Q();
  for (let i = 1; i <= 5; i++)
    for (let k = 1; k <= 3; k++) {
      const id = (j: number) => "D" + i + j + side;
      const q = new Q();
      if (i === 1) {
        const a = mix(thumbs[0], thumbs[shape]),
          j = 3 * k - 3;
        thumb
          .multiply(axis(front, a[j]))
          .multiply(axis(up, a[j + 1]))
          .multiply(axis(X, a[j + 2]));
        q.copy(thumb);
      } else {
        const a = mix(curl[0][i - 2], curl[shape][i - 2]);
        const v = r.link(id(Math.min(k, 2)), id(Math.min(k, 2) + 1));
        if (!r.study) v.x *= s;
        v.applyQuaternion(base.clone().invert());
        // 接物时小指侧先收，左右手保留轻微的屈曲差异。
        const bias =
          shape === 10 ? amount * s * [1.8, 0.6, -0.9, -1.55][i - 2] : 0;
        q.copy(axis(up, a[k - 1] + bias * k))
          .multiply(axis(front, a[3]))
          .multiply(frame(v, front).invert());
      }

      if (s < 0 && !r.study) q.set(-q.x, -q.y, q.z, q.w);
      r.turn(
        id(k),
        h.clone().multiply(base).multiply(q).multiply(base.clone().invert()),
      );
    }
}
