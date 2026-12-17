import * as T from "three";
import { random, tau, mesh } from "../../model";
import type { Skin, Species } from "./material";

const V = T.Vector3,
  up = new V(0, 1, 0);
const radial = (a: number, d: number, y = 0) =>
  new V(Math.cos(a) * d, y, Math.sin(a) * d);
class Surface {
  p: number[] = [];
  n: number[] = [];
  c: number[] = [];
  uv: number[] = [];
  flex: number[] = [];
  index: number[] = [];
  vertex(
    v: T.Vector3,
    n: T.Vector3,
    c: T.Color,
    u: number,
    t: number,
    flutter = 0,
  ) {
    this.p.push(v.x, v.y, v.z);
    this.n.push(n.x, n.y, n.z);
    this.c.push(c.r, c.g, c.b);
    this.uv.push(u, t);
    const reach = Math.hypot(v.x, v.z);
    this.flex.push(
      Math.min(1, Math.max(0, v.y - 0.8) ** 2 * 0.038 + reach * reach * 0.095) *
        T.MathUtils.smoothstep(v.y, 0, 1),
      Math.min(1, reach * 0.49) * T.MathUtils.smoothstep(v.y, 0, 1.7),
      flutter,
    );
  }
  quad(a: number, b: number, c: number, d: number) {
    this.index.push(a, b, c, a, c, d);
  }
  build() {
    const g = new T.BufferGeometry();
    for (const [name, data] of Object.entries({
      position: this.p,
      normal: this.n,
      color: this.c,
      uv: this.uv,
      flex: this.flex,
    }))
      g.setAttribute(
        name,
        new T.Float32BufferAttribute(data, name === "uv" ? 2 : 3),
      );
    g.setIndex(this.index);
    g.computeBoundingSphere();
    g.boundingSphere!.radius += 0.12;
    return g;
  }
}

// 朝屋檐的枝条在生长时就缩短，分叉保持连续，运行时无需裁剪。
export function grow(
  skin: Skin,
  species: Species,
  seed: number,
  hero = false,
  medium = false,
) {
  const r = random(seed),
    wood = new Surface(),
    green = new Surface();
  const willow = species === "willow",
    oak = species === "oak";
  const tip = (p: T.Vector3) => {
    if (hero && p.z > 0.65) p.z = 0.65 + 0.21 * Math.tanh((p.z - 0.65) * 2);
    return p;
  };
  function stem(
    points: T.Vector3[],
    radius: number,
    end: number,
    steps: number,
    sides: number,
    foot = false,
  ) {
    const curve = new T.CatmullRomCurve3(points),
      span = Math.max(0.26, Math.round(radius * tau));
    const offset = r(),
      shade = new T.Color(0xfff4db).multiplyScalar(0.86 + r() * 0.34);
    let arc = 0,
      prev = points[0],
      axis = new V(1, 0, 0);
    if (Math.abs(curve.getTangent(0).x) > 0.83) axis.set(0, 0, 1);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        p = curve.getPoint(t),
        dir = curve.getTangent(t);
      axis.addScaledVector(dir, -dir.dot(axis)).normalize();
      const second = dir.clone().cross(axis);
      arc += p.distanceTo(prev);
      prev = p;
      const rad = end + (radius - end) * (1 - t) ** 0.83;
      const flare = foot
        ? 0.66 * Math.exp(-p.y * 3.6)
        : 0.25 * Math.exp(-t * 12);
      for (let j = 0; j <= sides; j++) {
        const a = (tau * j) / sides;
        const rib =
          0.049 * Math.sin(5 * a - arc) + 0.034 * Math.sin(9 * a + arc * 1.7);
        const rr =
          rad * (1 + rib + flare * (0.83 + 0.39 * Math.sin(6 * a + 1)));
        const normal = axis
          .clone()
          .multiplyScalar(Math.cos(a))
          .addScaledVector(second, Math.sin(a));
        const pos = p.clone().addScaledVector(normal, rr);
        const id = wood.p.length / 3;
        wood.vertex(pos, normal, shade, (j / sides) * span, offset + arc * 0.5);
        if (i && j) wood.quad(id - sides - 2, id - sides - 1, id, id - 1);
      }
    }
    // 从实际网格环之间插值取芽点，避免曲线和低细分折线产生间隙。
    return {
      getPoint(t: number) {
        const k = Math.min(steps - 1, Math.floor(t * steps));
        return curve
          .getPoint(k / steps)
          .lerp(curve.getPoint((k + 1) / steps), t * steps - k);
      },
    };
  }
  function leaf(
    p: T.Vector3,
    dir: T.Vector3,
    len: number,
    angle: number,
    single = false,
  ) {
    const col = single ? 0 : willow ? 3 : oak ? 2 : 1;
    const w = len * (single ? 0.59 : 1) * (0.78 + r() * 0.3);
    const side = new V(Math.cos(angle), r() - 0.5, Math.sin(angle))
      .cross(dir)
      .normalize();
    const normal = dir.clone().cross(side).normalize();
    const shade = new T.Color(
      0.56 + r() * 0.48,
      0.77 + r() * 0.31,
      1.28 + r() * 0.62,
    ).multiplyScalar(
      (0.49 + r() * 0.49) *
        (0.65 + 0.35 * T.MathUtils.smoothstep(p.length(), 2, 5)),
    );
    // 南侧冠层留疏枝透光，让日照穿过斜向林隙。保持随机序列和其余枝条不变。
    if (hero && !single) {
      const center = p.clone().addScaledVector(dir, len * 0.5);
      const gap = Math.hypot(
        (center.x + 0.67 * center.y - 2.61) / 1.12,
        (center.z + 1.32 * center.y - 4.29) / 1.17,
      );
      if (gap < 1 && p.y > 2.62) return;
    }
    const origin = green.p.length / 3;
    const fold = single || hero;
    for (let row = 0; row <= (fold ? 2 : 1); row++) {
      const t = fold ? row / 2 : row;
      for (let k = 0; k <= 1; k++) {
        const q = p
          .clone()
          .addScaledVector(dir, t * len)
          .addScaledVector(side, (k - 0.5) * w);
        q.y += t * (1 - t) * len * 0.48;
        const n = normal
          .clone()
          .multiplyScalar(0.42)
          .add(new V(q.x * 0.22, 1.12 + (q.y - 4) * 0.14, q.z * 0.22))
          .addScaledVector(side, (k - 0.5) * 0.84)
          .normalize();
        green.vertex(
          q,
          n,
          shade,
          (col + 0.004 + 0.992 * k) / 4,
          0.502 + 0.496 * t,
          t,
        );
      }
      const i = origin + row * 2;
      if (row) green.quad(i - 2, i - 1, i + 1, i);
    }
  }
  function spray(p: T.Vector3, a: number, droop: number) {
    const count = willow ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const b = a + i * 2.4;
      const dir = radial(
        b,
        0.38 + r() * 0.68,
        willow ? -1.25 : r() * 1.6 - 0.45 - droop,
      ).normalize();
      leaf(p, dir, (willow ? 0.72 : 0.388) + r() * 0.24, b + r() * 2);
    }
  }
  function bough(
    start: T.Vector3,
    angle: number,
    reach: number,
    rise: number,
    width: number,
    low = false,
  ) {
    const at = (d: number, y: number, da = 0) =>
      tip(start.clone().add(radial(angle + da, d * reach, y)));
    const curve = stem(
      [
        start,
        at(0.18, rise * 0.31 + 0.09, 0.14),
        at(0.47, rise * 0.55, 0.19),
        at(0.72, rise * 0.68 - 0.02, -0.03),
        at(1, rise),
      ],
      width,
      0.014,
      hero ? 16 : 9,
      hero ? 12 : 7,
    );
    const count = 6;
    for (let j = 0; j < count; j++) {
      const t =
          (low ? 0.43 : 0.23) +
          ((low ? 0.57 : 0.77) * (j + 0.45 * r())) / count,
        p = curve.getPoint(t);
      const a = angle + (j % 2 ? 1 : -1) * (0.48 + r() * 1.05);
      const length = (0.48 + r() * 0.62) * (oak ? 1.28 : 1),
        dy = low
          ? 0.09 + r() * 0.64
          : willow
            ? 0.17 + r() * 0.51
            : 0.28 + r() * 0.98;
      const q = tip(p.clone().add(radial(a, length, dy)));
      const sub = stem(
        [
          p,
          tip(
            p
              .clone()
              .lerp(q, 0.37)
              .add(radial(a + 1.3, 0.125, 0.11)),
          ),
          q,
        ],
        width * (0.32 - 0.15 * t),
        0.006,
        hero ? 7 : medium ? 3 : 4,
        hero ? 7 : medium ? 4 : 5,
      );
      for (let k = 0; k < 6; k++) {
        const root = sub.getPoint(0.21 + k * 0.156);
        const b = a + 2.4 * k + r() * 0.52,
          h = low
            ? r() * 0.47 - 0.28
            : willow
              ? -0.1 - r() ** 2 * 2.03
              : r() * 0.76 - 0.13;
        const end = tip(root.clone().add(radial(b, 0.21 + r() * 0.37, h)));
        const twig = stem(
          [
            root,
            root
              .clone()
              .lerp(end, 0.54)
              .add(radial(b + 1.56, 0.063, 0.08)),
            end,
          ],
          0.008,
          0.0025,
          medium ? 1 : 3,
          medium ? 3 : 4,
        );
        if (!low) spray(end, b, 0);
        else if (k % 3 === 0)
          leaf(end, radial(b, 0.6, 0.28).normalize(), 0.405, b);
        if (willow) {
          leaf(root, new V(0.01, 1, 0.07).normalize(), 0.52, b);
          leaf(root, radial(b, 0.3, 0.62).normalize(), 0.76, b + 1);
        }
        if (!low && (willow || r() > 0.72)) spray(twig.getPoint(0.55), a, 0);
        if (low) {
          for (let l = 0; l < 3; l++) {
            const a2 = b + 2.4 * l,
              base = twig.getPoint(0.52 + l * 0.21);
            const small = stem(
              [
                base,
                base.clone().add(radial(a2, 0.096, 0.034)),
                base.clone().add(radial(a2, 0.192, r() * 0.19 - 0.13)),
              ],
              0.003,
              0.001,
              4,
              3,
            );
            for (let n = 0; n < 8; n++) {
              const dir = a2 + n * 2.4;
              leaf(
                small.getPoint(0.11 + n * 0.126),
                radial(dir, 1, r() - 0.61).normalize(),
                0.078 + r() * 0.038,
                dir + 1,
                true,
              );
            }
          }
          for (let m = 0; m < 12; m++) {
            const ang = m * 2.4 + b;
            leaf(
              twig.getPoint(0.04 + 0.079 * m),
              radial(ang, 1, r() - 0.57).normalize(),
              0.066 + r() * 0.051,
              ang + 1,
              true,
            );
          }
        }
      }
    }
  }
  const trunk = stem(
    [
      new V(0, -0.14, 0),
      new V(0.016, 0.43, 0.016),
      new V(-0.106, 1.13, -0.018),
      new V(-0.075, 1.62, 0.045),
      new V(0.11, 2.37, 0),
      new V(0.08, 3.01, -0.2),
      new V(-0.21, 3.65, -0.24),
      new V(-0.32, 4.57, 0.02),
      new V(0.02, 5.26, 0.14),
    ],
    oak ? 0.34 : 0.28,
    0.043,
    hero ? 50 : 26,
    hero ? 32 : 12,
    true,
  );
  for (let j = 0; j < 8; j++) {
    const a = (j * tau) / 8 + r() * 0.38;
    stem(
      [
        new V(0, 0.46, 0),
        radial(a, 0.27, 0.18),
        radial(a + 0.08, 0.5, 0.023),
        radial(a - 0.16, 0.78 + r() * 0.36, -0.17),
      ],
      0.136,
      0.022,
      medium ? 4 : 9,
      medium ? 5 : 8,
    );
  }
  if (hero) bough(trunk.getPoint(0.324), -0.16, 1.76, 0.86, 0.113, true);
  const phase = r() * tau;
  for (let i = 0; i < 12; i++) {
    const t = i / 12,
      angle = phase + i * 2.4 + r() * 0.35;
    const origin = trunk.getPoint(0.36 + 0.63 * t);
    const reach =
      (oak ? 2.96 : willow ? 2.37 : 1.89) *
      (0.68 + r() * 0.64) *
      (1 - t ** 3 * 0.79);
    bough(
      origin,
      angle,
      reach,
      (willow ? 1.45 : oak ? 0.96 : 1.32) + r() * 1.21 - t * 0.72,
      0.119 - 0.081 * t,
    );
  }
  const tree = new T.Group();
  tree.name = species + "-" + seed;
  tree.userData.budget = "near";
  mesh(tree, wood.build(), skin.bark);
  mesh(tree, green.build(), skin.leaves);
  return tree;
}
