import * as T from "three";
import { random, tau, type V } from "../model";
const Vec = T.Vector3,
  up = new Vec(0, 1, 0);
const green = 0x627b2f;
// 同一根花茎从瓶口延伸到花托。花瓣用有纵向弧度和横向折痕的薄曲面。
export function flowers(field = false) {
  const r = random(field ? 349 : 716);
  const p: number[] = [],
    color: number[] = [],
    index: number[] = [];
  function vertex(pt: T.Vector3, c: number, light = 1) {
    const tint = new T.Color(c).multiplyScalar(light);
    p.push(pt.x, pt.y, pt.z);
    color.push(tint.r, tint.g, tint.b);
  }
  function join(first: number, rows: number, cols: number) {
    for (let j = 0; j < rows; j++)
      for (let k = 0; k < cols; k++) {
        const a = first + j * (cols + 1) + k,
          b = a + cols + 1;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
  }
  function disk(
    base: T.Vector3,
    axis: T.Vector3,
    rad: number,
    height: number,
    tint: number,
    sides = 9,
  ) {
    const first = p.length / 3;
    const u = new Vec(0, 0, 1);
    if (Math.abs(axis.z) > 0.8) u.set(1, 0, 0);
    u.cross(axis).normalize();
    const v = axis.clone().cross(u);
    for (let j = 0; j <= 3; j++)
      for (let k = 0; k <= sides; k++) {
        const t = (tau * k) / sides,
          d = rad * [0.55, 1, 0.74, 0.008][j];
        vertex(
          base
            .clone()
            .addScaledVector(u, d * Math.cos(t))
            .addScaledVector(v, d * Math.sin(t))
            .addScaledVector(axis, height * [0, 0.34, 0.78, 1][j]),
          tint,
          0.45 + j * 0.29,
        );
      }
    join(first, 3, sides);
  }
  function blade(
    base: T.Vector3,
    axis: T.Vector3,
    out: T.Vector3,
    len: number,
    width: number,
    bend: number,
    c: number,
    pointed = false,
  ) {
    const side = out.clone().cross(axis).normalize(),
      first = p.length / 3;
    const rows = field ? 3 : 4;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const w =
        width *
        (pointed
          ? 0.035 + Math.sin(Math.PI * t) ** 0.73
          : 0.1 + 0.91 * Math.sin(Math.PI * t * 0.93) ** 0.48);
      for (let k = -1; k <= 1; k++) {
        const q = base
          .clone()
          .addScaledVector(out, t * len)
          .addScaledVector(side, k * w);
        q.addScaledVector(
          axis,
          len * (t * bend - t * t * 0.32) + k * k * w * 0.24,
        );
        vertex(q, c, 0.52 + 0.66 * t + 0.09 * k * k);
      }
    }
    join(first, rows, 2);
  }
  function daisy(pt: T.Vector3, normal: T.Vector3, size: number) {
    const u = new Vec(1, 0, 0).cross(normal).normalize(),
      v = normal.clone().cross(u);
    disk(
      pt.clone().addScaledVector(normal, -0.003),
      normal,
      0.004 * size,
      0.004,
      green,
    );
    const count = field ? 11 : 14;
    for (let i = 0; i < count; i++) {
      const a = (tau * (i + r() * 0.18)) / count;
      const out = u
        .clone()
        .multiplyScalar(Math.cos(a))
        .addScaledVector(v, Math.sin(a));
      const origin = pt.clone().addScaledVector(out, 0.0028 * size);
      blade(
        origin,
        normal,
        out,
        (0.009 + 0.004 * r()) * size,
        0.00195 * size,
        0.22 + 0.37 * r(),
        i % 4 ? 0xfff8ed : 0xfff2cd,
      );
    }
    disk(pt, normal, 0.0051 * size, 0.0041 * size, 0xf0a323, 12);
    if (!field)
      for (let j = 0; j < 15; j++) {
        const a = j * 2.4,
          d = Math.sqrt(j / 15) * 0.0043 * size;
        disk(
          pt
            .clone()
            .addScaledVector(u, d * Math.cos(a))
            .addScaledVector(v, d * Math.sin(a))
            .addScaledVector(normal, 0.0026 * size),
          normal,
          0.00073 * size,
          0.00166,
          0xffcb42,
          4,
        );
      }
  }
  function stem(path: T.CatmullRomCurve3, radius: number, steps: number) {
    const first = p.length / 3;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        pt = path.getPoint(t);
      for (let j = 0; j <= 5; j++) {
        const a = (tau * j) / 5,
          d = radius * (1 - 0.42 * t);
        vertex(
          pt.clone().add(new Vec(Math.cos(a) * d, 0, -Math.sin(a) * d)),
          green,
          0.72 + t * 0.4,
        );
      }
    }
    join(first, steps, 5);
  }
  function spike(top: T.Vector3, axis: T.Vector3, len: number) {
    const tip = top.clone().addScaledVector(axis, len);
    stem(new T.CatmullRomCurve3([top, tip]), 0.00077, 3);
    const layers = field ? 7 : 10;
    for (let j = 0; j < layers; j++) {
      const t = j / layers,
        w = (1 - t * 0.54) * (0.86 + r() * 0.29);
      for (let k = 0; k < 3; k++) {
        const a = (k * tau) / 3 + j * 2.4;
        const pt = top.clone().addScaledVector(axis, (t + 0.02 * r()) * len);
        const out = new Vec(Math.cos(a), 0.45 + t, Math.sin(a)).normalize();
        const bud = pt.clone().addScaledVector(out, 0.0067 * w);
        disk(pt, out, 0.00313 * w, 0.0086 * w, j > 6 ? 0xe8c8ec : 0xb783ce, 5);
        if (j < layers - 2) {
          const side = new Vec(Math.cos(a), 0, Math.sin(a));
          blade(
            bud,
            up,
            side,
            0.0047 * w,
            0.0024 * w,
            0.55,
            j % 3 ? 0xd9b5ed : 0xf1dafe,
          );
        }
      }
    }
  }
  const white: V[] = [
    [-0.091, 0.246, 0.007],
    [-0.067, 0.297, -0.012],
    [-0.036, 0.226, 0.029],
    [-0.018, 0.274, 0.016],
    [0.026, 0.238, 0.033],
    [-0.057, 0.186, 0.01],
    [0.067, 0.217, 0.002],
  ];
  const purple: V[] = [
    [0.068, 0.262, -0.006],
    [0.012, 0.292, -0.018],
    [0.042, 0.309, 0.011],
    [-0.027, 0.285, -0.022],
  ];
  const entries: V[] = field
    ? [
        [-0.1, 0.94, 0],
        [0.045, 0.82, 0.06],
        [0.09, 0.92, -0.036],
      ]
    : [...white, ...purple];
  entries.forEach(([x, y, z], i) => {
    const tall = i >= (field ? 2 : white.length);
    const foot = new Vec(x * 0.102, field ? -0.03 : 0.047, z * 0.19);
    const mouth = field
      ? new Vec(x * 0.14, 0.35, z * 0.14)
      : new Vec(x * 0.112, 0.13, z * 0.24);
    const end = new Vec(x, y, z);
    const mid = mouth
      .clone()
      .lerp(end, 0.58)
      .add(new Vec((r() - 0.5) * 0.023, 0.002, (r() - 0.5) * 0.019));
    const path = new T.CatmullRomCurve3([foot, mouth, mid, end]);
    stem(path, field ? 0.0034 : 0.00118, 12);
    for (let j = 0; j < 6; j++) {
      const a = j * 2.4 + i;
      const origin = path.getPoint(0.405 + 0.074 * j);
      const d = field ? 2.45 : 1;
      blade(
        origin,
        up,
        new Vec(Math.sin(a), 0, Math.cos(a)),
        (0.019 + r() * 0.027) * d,
        0.004 * d,
        0.46 + r() * 0.92,
        j % 2 ? 0x94a743 : 0x66872e,
        true,
      );
    }
    if (tall)
      spike(
        end,
        new Vec(2.7 * x + 0.07, 1, z * 2).normalize(),
        field ? 0.127 : 0.067 + r() * 0.032,
      );
    else
      daisy(
        end,
        new Vec(x * 5 - 0.39, 0.32 + r() * 0.85, 0.46 + r() * 0.49).normalize(),
        field ? 1.64 : 0.76 + r() * 0.41,
      );
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
