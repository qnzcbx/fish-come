import * as T from "three";
import { grain, type Arm } from "./rig";

// 由上臂向袖口收束，最后几圈折回内侧。保留袖口内沿和卷起处的布厚。
export const profile = [
  [-554, 63],
  [-517, 64],
  [-432, 62],
  [-360, 57],
  [-321, 56],
  [-295, 58],
  [-280, 54],
  [-269, 55],
  [-263, 59],
  [-250, 61],
  [-236, 61],
  [-221, 56],
  [-207, 53],
  [-202, 55],
  [-193, 54],
  [-175, 48],
  [-171, 50],
  [-162, 51],
  [-155, 47],
  [-145, 44],
  [-149, 47],
  [-145, 50],
  [-140, 51],
  [-135, 49],
  [-132, 47],
  [-129, 48],
  [-126, 48],
  [-119, 45],
  [-108, 44],
  [-101, 44],
  [-99, 43],
  [-98, 42],
  [-96, 42],
  [-92, 42],
  [-90, 41],
  [-89, 39],
  [-90, 37],
  [-94, 36],
  [-107, 37],
  [-132, 40],
];
export const segments = 64;
export function sleeve(a: Arm) {
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [],
    ids: number[] = [],
    ws: number[] = [],
    colors: number[] = [];

  for (const [i, [x, r]] of profile.entries()) {
    for (let j = 0; j <= segments; j++) {
      const t = (j / segments) * 2 * Math.PI;
      const cuff = i >= 20;
      const fold = cuff ? 1.6 : 5.8;
      const ripple =
        Math.sin(t * 5 + 0.019 * x) +
        0.57 * Math.sin(t * 8 - 0.033 * x) +
        0.35 * Math.cos(t * 11 + 0.06 * x);
      const radius =
        r + ripple * fold * 0.42 + Math.sin(2 * t - 0.006 * x) * 1.5;
      const u =
        x +
        Math.sin(t + 0.6) * fold * 1.6 +
        Math.cos(t * 3 + x * 0.013) * fold * 0.74;
      pos.push(u, Math.cos(t) * radius, Math.sin(t) * radius - 2);
      uv.push((j / segments) * 11, x / 23);
      const shade =
        i >= 36
          ? 0.52
          : i === 31 || i === 24
            ? 0.69
            : i === 19
              ? 0.56
              : i === 30 || i === 32
                ? 1.12
                : 1;
      colors.push(shade, shade, shade);
      const elbow = T.MathUtils.smoothstep(x, -307, -192);
      const roll = T.MathUtils.smoothstep(x, -191, -95) * 0.55;
      ids.push(a.bones.indexOf(a.upper), 0, 1, 0);
      ws.push(1 - elbow, elbow - roll, roll, 0);
      if (j && i) {
        const k = pos.length / 3 - 1,
          l = k - segments - 1;
        idx.push(l - 1, l, k, k, k - 1, l - 1);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.setAttribute("skinIndex", new T.Uint8BufferAttribute(ids, 4));
  g.setAttribute("skinWeight", new T.Float32BufferAttribute(ws, 4));
  const cloth = grain(128, "linen");
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    color: 0xd9d4c1,
    map: cloth,
    roughness: 0.91,
    bumpMap: cloth,
    bumpScale: 0.00013,
    side: T.DoubleSide,
  });
  const o = new T.SkinnedMesh(g, m);
  o.name = "rolled-linen";
  o.frustumCulled = false;
  o.receiveShadow = true;
  o.bind(a.skeleton, new T.Matrix4());
  a.root.add(o);
  return o;
}
