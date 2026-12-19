import { footprints, deskLayout } from "../plan";
import {
  boulders,
  bench,
  coast,
  hedge,
  radius,
  rocks,
  roots,
  type Point,
} from "./site";

export type Block = {
  id: string;
  a: number;
  b: number;
  c: number;
  d: number;
  r: number;
  box: boolean;
};
const rect = (
  id: string,
  a: number,
  b: number,
  c: number,
  d: number,
): Block => ({ id, a, b, c, d, r: 0, box: true });
const line = (
  id: string,
  a: number,
  b: number,
  c: number,
  d: number,
  r = 0,
): Block => ({ id, a, b, c, d, r, box: false });
const circle = (id: string, x: number, z: number, r: number) =>
  line(id, x, z, x, z, r);
const chain = (name: string, path: Point[], r: number) =>
  path.slice(1).map(([x, z], i) => line(name, ...path[i], x, z, r));
export const fixed = [
  rect(
    "bankBench",
    bench.x - 0.385,
    bench.z - 0.16,
    bench.x + 0.385,
    bench.z + 0.16,
  ),
  rect("wall", -0.23, -0.26, 6.23, 0.024),
  rect("wall", -0.23, 0, 0.024, 5.22),
  rect("wall", 5.976, 0, 6.23, 5.22),
  rect("frame", -0.22, 4.95, 0.65, 5.256),
  rect("frame", 1.55, 4.95, 6.22, 5.256),
  // 台阶侧缘限制横向跨越两级以上的高度差。
  line("step", 0.465, 5.2, 0.465, 5.91),
  line("step", 1.735, 5.2, 1.735, 5.91),
  ...Object.entries(footprints)
    .filter(([id]) => id !== "chair")
    .map(([id, v]) => rect(id, v[0], v[1], v[2], v[3])),
  ...roots.map(([x, z, s]) => circle("tree", x, z, s * 0.44)),
  ...boulders.map(([x, z, r]) => circle("rock", x, z, r)),
  ...rocks
    .filter((o) => o.h > 0.19)
    .map(({ x, z, h }) => circle("rock", x, z, h * 1.26)),
  ...chain("hedge", hedge, 0.38),
  ...chain("water", coast, 0.055),
];
export function moving(
  door: number,
  window: number,
  drawer: number,
  right = window,
  slide = 0,
) {
  const a = (door * Math.PI) / 2,
    cos = Math.cos(a),
    sin = Math.sin(a),
    x = 0.656 + 0.039 * sin,
    z = 5.006 + 0.039 * cos;
  return [
    line("door", x, z, x + 0.888 * cos, z - 0.888 * sin, 0.052),
    circle(
      "handle",
      x + 0.792 * cos + 0.04 * sin,
      z - 0.792 * sin + 0.04 * cos,
      0.091,
    ),
    ...[-1, 1].map((s) =>
      line(
        "window",
        1.9 + s * 1.434,
        -0.225,
        1.9 + s * (1.434 - 0.534 * Math.cos((s < 0 ? window : right) * 1.44)),
        -0.225 - 0.534 * Math.sin((s < 0 ? window : right) * 1.44),
        0.04,
      ),
    ),
    rect(
      "drawer",
      1.65,
      0.3,
      2.15,
      deskLayout.drawerZ + 0.06 + drawer * deskLayout.drawerTravel,
    ),
    rect(
      "chair",
      footprints.chair[0],
      footprints.chair[1] + slide,
      footprints.chair[2],
      footprints.chair[3] + slide,
    ),
  ];
}
export type Body = { x: number; z: number };
export function gap(p: Body, o: Block, push = false) {
  const { a, b, c, d, r, box } = o,
    dx = c - a,
    dz = d - b;
  const t = box
    ? 0
    : Math.min(
        1,
        Math.max(
          0,
          ((p.x - a) * dx + (p.z - b) * dz) / (dx * dx + dz * dz || 1),
        ),
      );
  const x = p.x - (box ? Math.max(a, Math.min(c, p.x)) : a + t * dx);
  const z = p.z - (box ? Math.max(b, Math.min(d, p.z)) : b + t * dz);
  const dist = Math.hypot(x, z),
    n = dist - r - radius;
  if (push && n < 0 && dist > 0) {
    p.x -= (n * x) / dist;
    p.z -= (n * z) / dist;
  }
  return n;
}
export function clear(p: Body, list: Block[], pad = 0) {
  return list.every((o) => gap(p, o) >= pad - 1e-6);
}
// 平面圆柱截面与静态矩形、线段胶囊。窄步进只消除指向障碍的分量。
export function move(p: Body, x: number, z: number, parts: Block[]) {
  const count = Math.max(1, Math.ceil(Math.hypot(x, z) / 0.04));
  for (let i = 0; i < count; i++) {
    const a = p.x,
      b = p.z;
    p.x += x / count;
    p.z += z / count;
    for (let j = 0; j < 6; j++) {
      let hit = false;
      for (const list of [fixed, parts])
        for (const o of list) {
          const margin = o.r + radius;
          if (
            p.x < Math.min(o.a, o.c) - margin ||
            p.x > Math.max(o.a, o.c) + margin ||
            p.z < Math.min(o.b, o.d) - margin ||
            p.z > Math.max(o.b, o.d) + margin
          )
            continue;
          if (gap(p, o, true) < -1e-6) hit = true;
        }
      if (!hit) break;
      if (j === 5) {
        p.x = a;
        p.z = b;
      }
    }
  }
}
