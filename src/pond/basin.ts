import * as T from "three";
import { ground, level, rocks, terrain, lilies } from "../walk/site";
import { random } from "../model";
export { level };
const { clamp, smoothstep } = T.MathUtils;
const { abs, exp, sin, cos, min, max } = Math;
export const cols = 264,
  rows = 170,
  dx = 58 / cols,
  dz = 0.2;
export type Solid = {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  kind: "rock" | "wood" | "bank";
};
function hollow(x: number, z: number, start: number) {
  if (z >= -4) return ground(x, z);
  const u = -z - 4;

  const cut =
    0.38 * exp(-((x - 2.5 - 2 * sin(u * 0.49)) ** 2) / 3) * smoothstep(u, 0, 6);
  const shelf =
    0.12 * sin(x * 1.4 + z * 0.79 + cos(z * 0.84)) +
    0.055 * cos(x * 3.17 - z * 1.4 + 2 * sin(x - z)) +
    0.18 * sin(z * 0.78 - x * 0.3 + sin(x * 0.65));
  const depth =
    start +
    smoothstep(u, 0, 1.45) * shelf +
    0.58 * (1 - exp(-u * 0.54)) +
    1.16 * smoothstep(u, 2.1, 12) +
    cut +
    0.83 * exp(-((x - 1) ** 2 / 59 + (z + 17) ** 2 / 23)) -
    0.44 * exp(-((x + 4) ** 2 / 23 + (z + 10) ** 2 / 12));
  // 东西两翼为远景水体的渐浅过渡。鱼的活动范围不延伸到镜面边缘。
  const side =
    1 -
    smoothstep(abs(x - 2 + sin(z * 0.28) * 1.6), 13 + 2 * cos(z * 0.36), 25);
  const far =
    level -
    (-0.69 +
      (-z - 34) * 0.128 +
      (0.62 * sin(x * 0.31 + z * 0.17) +
        0.3 * cos(x * 0.42 - z * 0.33) +
        0.13 * sin(2 * x)) *
        min(1, abs(z + 34) * 0.18));
  return level - T.MathUtils.lerp(depth * side, far, smoothstep(-z, 23, 31));
}
export function cover(x: number, z: number) {
  let v = 0;
  for (const [, a, b, s] of lilies)
    v = max(v, 1 - ((x - a) ** 2 + (z - b) ** 2) / (1.04 * s * s));
  return max(v, 0.75 * exp(-((x + 0.42) ** 2 / 4 + (z + 3) ** 2 / 9)));
}
export function weeds(x: number, z: number, d: number) {
  const m =
    0.46 +
    0.23 * sin(2.4 * x + 0.81 * z + 1.6 * cos(z)) +
    0.17 * cos(x * 3.8 - 2 * z + sin(x * 3)) +
    0.11 * sin(4 * z + x * 0.7) +
    0.16 * cos(0.81 * x - 0.47 * z);
  return (
    smoothstep(d, 0.11, 0.39) *
    (1 - smoothstep(d, 1.18, 1.9)) *
    smoothstep(m, 0.42, 0.89)
  );
}
export class Basin {
  readonly heights = new Float32Array((rows + 1) * (cols + 1));
  readonly solids: Solid[] = [];
  private cells = new Map<number, Solid[]>();
  readonly shore = new Float32Array(cols + 1);
  constructor() {
    for (let i = 0; i <= cols; i++) {
      const x = i * dx - 26,
        start = level - ground(x, -4);
      for (let j = 0; j <= rows; j++) {
        const n = j * (cols + 1) + i,
          h = (this.heights[n] = hollow(x, -2 - j * dz, start));
        if (h <= level && !this.shore[i]) {
          const above = this.heights[n - cols - 1];
          this.shore[i] = -2 - dz * (j - 1 + (above - level) / (above - h));
        }
      }
    }
    const add = (s: Solid) => {
      this.solids.push(s);
      for (let x = Math.floor(s.x - s.rx - 0.35); x <= s.x + s.rx + 0.35; x++)
        for (
          let z = Math.floor(s.z - s.rz - 0.35);
          z <= s.z + s.rz + 0.35;
          z++
        ) {
          const key = x * 128 + z;
          if (!this.cells.has(key)) this.cells.set(key, []);
          this.cells.get(key)!.push(s);
        }
    };
    for (const { x, z, h } of rocks)
      add({
        kind: "bank",
        x,
        z,
        y: terrain(x, z) - 0.09,
        rx: h * 1.26,
        ry: h,
        rz: h * 1.21,
      });
    const r = random(941);
    for (const [a, b, size] of [
      [1, -3.55, 0.18],
      [2.72, -3.72, 0.19],
      [3.64, -4.36, 0.25],
      [0.44, -5.2, 0.28],
      [5.9, -3.48, 0.17],
      [-1.6, -4.4, 0.21],
      [7, -6, 0.3],
      [-5, -7, 0.26],
      [4, -9, 0.4],
    ]) {
      for (let i = 0; i < 14; i++) {
        const x = a + (r() - 0.5) * 1.3,
          z = b + (r() - 0.5) * 0.9,
          h = size * (0.16 + r() ** 3);
        add({
          kind: "rock",
          x,
          z,
          y: this.bottom(x, z) - h * 0.18,
          rx: h * (0.85 + r() * 0.65),
          ry: h * 0.71,
          rz: h * (0.62 + r() * 0.7),
        });
      }
    }
    // 相交的扁球描述沉木的粗细变化，表面几何和避障共用同一串支点。
    for (const [a, b, dir] of [
      [3.3, -5.09, 0.37],
      [-1.3, -6.8, 2.7],
      [5.8, -7.4, -0.63],
    ]) {
      for (let i = 0; i < 22; i++) {
        const u = (i - 11) * 0.063,
          x = a + u * cos(dir),
          z = b + u * sin(dir) + 0.057 * sin(5 * u),
          h = 0.084 - i * 0.0021;
        add({
          kind: "wood",
          x,
          z,
          y: this.bottom(x, z) + h * 0.32,
          rx: h,
          ry: h,
          rz: h,
        });
      }
    }
  }
  // 按网格对角线取重心高度，碰撞和后续钩饵查询与可见三角面一致。
  bottom(x: number, z: number) {
    const u = clamp((x + 26) / dx, 0, cols - 0.00001),
      v = clamp((-z - 2) / dz, 0, rows - 0.00001);
    const i = u | 0,
      j = v | 0,
      s = u - i,
      t = v - j,
      k = j * (cols + 1) + i,
      b = k + cols + 1,
      h = this.heights;
    return t > s
      ? h[k] * (1 - t) + h[b] * (t - s) + h[b + 1] * s
      : h[k] * (1 - s) + h[k + 1] * (s - t) + h[b + 1] * t;
  }
  distance(x: number, z: number) {
    const u = clamp((x + 26) / dx, 0, cols - 0.001),
      i = u | 0;
    return min(
      T.MathUtils.lerp(this.shore[i], this.shore[i + 1], u - i) - z,
      z + 33.8,
      24 - abs(x - 2 + sin(z * 0.28) * 1.6),
    );
  }
  blocks(x: number, z: number) {
    return this.cells.get(Math.floor(x) * 128 + Math.floor(z));
  }
  floor(x: number, z: number, pad = 0) {
    let f = this.bottom(x, z);
    const local = this.blocks(x, z);
    if (local)
      for (const s of local) {
        const q =
          1 - ((x - s.x) / (s.rx + pad)) ** 2 - ((z - s.z) / (s.rz + pad)) ** 2;
        if (q > 0) f = max(f, s.y + s.ry * Math.sqrt(q));
      }
    return f;
  }
  sample(x: number, z: number) {
    const bottom = this.bottom(x, z),
      depth = max(0, level - bottom),
      shore = this.distance(x, z);
    const grass = weeds(x, z, depth),
      shade = cover(x, z),
      solid = this.floor(x, z);
    const substrate =
      solid > bottom + 0.005
        ? "石木"
        : depth > 1.4 || grass > 0.55
          ? "淤泥"
          : shore < 0.9
            ? "砾沙"
            : "泥沙";
    return {
      level,
      bottom,
      depth,
      shore,
      grass,
      shade,
      solid,
      substrate,
      clearance: max(0, level - solid),
      valid: shore > 0 && depth > 0,
      habitat:
        shade > 0.36
          ? "叶下"
          : grass > 0.38
            ? "草沿"
            : depth > 1.85
              ? "深潭"
              : "浅滩",
    };
  }
}
