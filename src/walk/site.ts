import { random } from "../model";
export type Point = [number, number];
export const level = -0.61,
  radius = 0.26;
export const seatExit: Point = [2.5, 1.98],
  fishing: Point = [2.02, -1.87];
export const trees: Record<"oak" | "willow" | "alder", number[][]> = {
  oak: [
    [10.95, 1, 0.95],
    [-7, 8, 0.88],
    [10, 10, 0.86],
  ],
  willow: [
    [-4.97, -1.4, 0.83],
    [10.3, -1.65, 0.72],
  ],
  alder: [
    [-4.8, 3, 0.93],
    [6.3, 11, 0.82],
    [-0.4, 10, 0.73],
  ],
};
export const roots = [[-0.18, -2.16, 1], ...Object.values(trees).flat()];
// 同一条折线决定灌木、石块和内侧的通行界限，北边沿水线收口。
export const hedge: Point[] = [
  [-5.42, -3.4],
  [-5.93, -0.4],
  [-5.64, 1.6],
  [-6.05, 4.7],
  [-5.42, 6.38],
  [-4.4, 8.05],
  [-2.15, 8.66],
  [0.84, 9.57],
  [3.6, 9.27],
  [5.65, 10.14],
  [8.03, 9.17],
  [9.32, 7.12],
  [9.04, 4.72],
  [9.82, 2.82],
  [9.46, 0.54],
  [8.83, -1.84],
  [8.1, -3.4],
];
export const trail: Point[] = [
  [1.1, 5.35],
  [1.1, 6.39],
  [0.91, 6.72],
  [0.54, 6.89],
  [-0.65, 6.91],
  [-1.55, 6.5],
  [-1.96, 5.71],
  [-2.03, 4.94],
  [-1.72, 3.12],
  [-1.91, 1.14],
  [-1.74, 0.05],
  [-1.32, -0.81],
  [-0.72, -1.08],
  [0.09, -1.06],
  [1.15, -1.21],
  [2, -1.43],
  [3.57, -1.17],
  [5.6, -1.29],
  [6.72, -1.04],
  [7.33, -0.44],
  [7.58, 0.38],
  [7.47, 1.67],
  [7.84, 3.56],
  [7.67, 5.43],
  [7.12, 6.27],
  [6.38, 6.75],
  [5.22, 6.98],
  [3.42, 6.68],
  [2, 6.7],
  [1.1, 6.84],
  [0.54, 6.89],
];
export function distance(x: number, z: number, line: Point[]) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1],
      dx = line[i][0] - a,
      dz = line[i][1] - b;
    const t = Math.min(
      1,
      Math.max(0, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)),
    );
    best = Math.min(best, (x - a - t * dx) ** 2 + (z - b - t * dz) ** 2);
  }
  return Math.sqrt(best);
}
export function pathDist(x: number, z: number) {
  return Math.min(
    distance(x, z, trail),
    Math.sqrt(((x - fishing[0]) * 0.55) ** 2 + ((z - fishing[1]) * 0.86) ** 2) *
      0.75,
  );
}
export function terrain(x: number, z: number) {
  const rise = Math.max(0, Math.abs(x - 2) - 7.25, z - 9.1);
  // 院外延续原地面，去掉高坡。留出玩家脚下及相邻网格插值所需的原始高程。
  const hill = 0.21 * Math.min(1, rise) ** 2;
  return (
    -0.43 -
    0.12 * Math.sin(0.9 * x) * Math.exp(-Math.abs(z + 2)) -
    0.34 * Math.max(0, -z - 2.35) +
    hill * Math.min(1, Math.max(0, (z + 3) * 0.48))
  );
}
// 地形网格的两个三角面分别按重心坐标取高，与渲染的折面一致。
export function ground(x: number, z: number) {
  const u = ((x + 26) * 132) / 58,
    v = ((20 - z) * 60) / 24;
  const ix = Math.floor(u),
    iz = Math.floor(v),
    s = u - ix,
    t = v - iz;
  const at = (a: number, b: number) =>
    terrain(((ix + a) * 58) / 132 - 26, 20 - ((iz + b) * 24) / 60);
  return t > s
    ? at(0, 0) * (1 - t) + at(0, 1) * (t - s) + at(1, 1) * s
    : at(0, 0) * (1 - s) + at(1, 0) * (s - t) + at(1, 1) * t;
}
export function shore(x: number) {
  let a = -4,
    b = -1.9;
  for (let i = 0; i < 13; i++) {
    const z = (a + b) * 0.5;
    if (ground(x, z) < level) a = z;
    else b = z;
  }
  return b;
}
export const coast: Point[] = Array.from({ length: 65 }, (_, i) => {
  const x = -6 + i * 0.25;
  return [x, shore(x)];
});
export const steps = [
  [5.64, -0.0015],
  [5.901, -0.1425],
  [6.162, -0.2835],
];
export function floor(x: number, z: number) {
  if (x >= 0 && x <= 6 && z >= 0 && z <= 5.202) return 0;
  if (x >= 0.465 && x <= 1.735 && z >= 5.202)
    for (const [end, y] of steps) if (z <= end) return y;
  return ground(x, z);
}
const r = random(1800547125);
export const rocks = Array.from({ length: 84 }, () => {
  const x = r() * 13 - 4,
    z = -2.59 + Math.sin(x * 2.4) * 0.3,
    h = 0.08 + r() ** 2 * 0.253;
  return { x, z, h };
}).filter(({ x, z }) => Math.abs(x - fishing[0]) > 0.84 || z < -2.65);
export const boulders = [
  [-3.64, 5.97, 0.64],
  [-4.29, 5.62, 0.42],
  [4.92, 8.54, 0.53],
  [5.47, 8.68, 0.42],
  [8.63, 2.32, 0.49],
  [8.86, 1.8, 0.34],
  [-3.84, -1.54, 0.48],
  [6.95, -1.98, 0.36],
];

export const lilies = [
  ["white", 4.58, -5.78, 1.06, 0.48],
  ["white", 5.95, -8.93, 1.12, -1.37],
  ["edge", 4.7, -8.15, 0.87, -0.38],
  ["edge", 7.08, -10.12, 0.69, 2.74],
  ["edge", 6.24, -6.72, 0.73, 1.55],
  ["pink", 4.48, -9.21, 1.07, 0.54],
  ["pink", 5.72, -5.38, 0.82, -1.85],
] as const;

// 侧面保留原站姿钓位，座面与岸线平行，脚下高度使用实际三角网格。
const bx = fishing[0] + 0.81,
  bz = fishing[1] - 0.035;
export const bench = {
  x: bx,
  z: bz,
  y: ground(bx, bz),
  height: 0.4465,
  eye: 1.205,
  exit: fishing,
};
export const rack = { x: 0.245, y: 0.84, z: 2.31 };
