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
  // 从原有第一圈向肩头反向续织，保留肘部、卷边和袖口全部原索引。
  // 将布纹和褶皱逐渐收进圆弧袖山，顶点落在肩胛内侧。袖根没有可见截面。
  let prev = 0;
  const stitch = (
    x: number,
    y: number,
    z: number,
    t: number,
    shade: number,
  ) => {
    pos.push(x, y, z);
    ids.push(a.bones.indexOf(a.upper), 0, 0, 0);
    ws.push(1, 0, 0, 0);
    uv.push(t * 11, x / 23);
    colors.push(shade, shade, shade);
  };
  for (const [depth, width, shade] of [
    [10, 1.018, 1],
    [13, 1.021, 0.87],
    [15, 1.04, 1.04],
    [18, 1.037, 1],
    [28, 1.015, 1],
    [40, 0.955, 0.98],
    [53, 0.84, 0.97],
    [64, 0.68, 0.94],
    [73, 0.48, 0.93],
    [78, 0.26, 0.88],
  ]) {
    const first = pos.length / 3;
    for (let j = 0; j <= segments; j++) {
      const f = depth / 81;
      const x = -554 - depth * 0.58 + (pos[j * 3] + 554) * (1 - f);
      stitch(
        x,
        pos[j * 3 + 1] * width,
        (pos[j * 3 + 2] + 2) * width - 2,
        j / segments,
        shade,
      );
      if (j)
        idx.push(
          first + j - 1,
          first + j,
          prev + j,
          prev + j,
          prev + j - 1,
          first + j - 1,
        );
    }
    prev = first;
  }
  const pole = pos.length / 3;
  stitch(-601, 0, -2, 0.5, 0.86);
  for (let j = 0; j < segments; j++) idx.push(pole, prev + j + 1, prev + j);
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // 贴图接缝的两列顶点同位，合并法线，逆光下不出现纵向亮线。
  const normals = g.attributes.normal,
    v = new T.Vector3(),
    w = new T.Vector3();
  for (let j = 0; j < pole; j += segments + 1) {
    v.fromBufferAttribute(normals, j)
      .add(w.fromBufferAttribute(normals, j + segments))
      .normalize();
    normals.setXYZ(j, v.x, v.y, v.z);
    normals.setXYZ(j + segments, v.x, v.y, v.z);
  }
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
