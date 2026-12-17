import * as T from "three";
import {
  group,
  random,
  surface,
  tau,
  pi,
  rod,
  batch,
  oval,
  type V,
  type P,
} from "../model";
import { canvasMap, paint, type Kit } from "../rendering/palette";
import { lake } from "./water";
function instances(
  root: P,
  geo: T.BufferGeometry,
  mat: T.Material,
  count: number,
  shadow = false,
) {
  const o = new T.InstancedMesh(geo, mat, count),
    tmp = new T.Object3D();
  o.count = 0;
  o.castShadow = shadow;
  o.receiveShadow = true;
  root.add(o);
  return (pos: V, scale: V, rot: V, col: T.Color) => {
    if (o.count >= count) throw Error("instance capacity");
    tmp.position.set(...pos);
    tmp.rotation.set(...rot);
    tmp.scale.set(...scale);
    tmp.updateMatrix();
    o.setMatrixAt(o.count, tmp.matrix);
    o.setColorAt(o.count++, col);
  };
}
export function pond(scene: T.Scene, k: Kit) {
  const p = group(scene, "valley"),
    r = random(814),
    fixed = group(p, "banks");
  const meadow = paint(0x92a258, 1, 0, k.fleck);
  meadow.side = T.DoubleSide;
  const terrain = (x: number, z: number) =>
    -0.43 -
    0.12 * Math.sin(0.9 * x) * Math.exp(-Math.abs(z + 2)) -
    0.34 * Math.max(0, -z - 2.35);
  surface(fixed, meadow, 132, 60, (u, v) => {
    const x = u * 58 - 26,
      z = 20 - v * 24;
    return [x, terrain(x, z), z];
  });
  const hill = (x: number, z: number) =>
    -0.69 +
    (-z - 34) * 0.128 +
    (0.62 * Math.sin(x * 0.31 + z * 0.17) +
      0.3 * Math.cos(x * 0.42 - z * 0.33) +
      0.13 * Math.sin(2 * x)) *
      Math.min(1, Math.abs(z + 34) * 0.18);
  surface(fixed, meadow, 200, 42, (u, v) => {
    const x = u * 140 - 70,
      z = -31 - 52 * v;
    return [x, hill(x, z), z];
  });
  for (let j = 0; j < 4; j++) {
    const m = paint([0x617746, 0x507057, 0x445e62, 0x426081][j], 1, 0, k.fleck);
    m.side = T.DoubleSide;
    surface(fixed, m, 420, 24, (u, v) => {
      const x = 190 * u - 95,
        y =
          -2 +
          v *
            (7 +
              j * 3.42 +
              2 * Math.cos(x * 0.12 + j * 12) +
              0.8 * Math.sin(x * 0.36 + j) +
              0.32 * Math.cos(x * 1.36) +
              r() * 0.38);
      return [x, y, -54 - 19 * j - 7 * v + Math.sin(x * 0.28 + v)];
    });
  }
  const foliage = canvasMap(512, 512, (c) => {
    for (let i = 0; i < 95; i++) {
      const x = 76 + r() * 360,
        y = 70 + r() * 360;
      if (Math.hypot(x - 256, y - 256) > 188) continue;
      for (let j = 0; j < 52; j++) {
        c.fillStyle = "hsl(64 14% " + (46 + r() * 49) + "%)";
        c.beginPath();
        c.ellipse(
          x + (r() - 0.5) * 120,
          y + (r() - 0.5) * 96,
          4 + r() * 8,
          3 + r() * 5,
          r() * pi,
          0,
          tau,
        );
        c.fill();
      }
    }
  });
  const leafMat = new T.MeshLambertMaterial({
    map: foliage,
    alphaTest: 0.43,
    side: T.DoubleSide,
  });
  // Bent normals keep the upper canopy sunlit even on vertical leaf clusters.
  leafMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <defaultnormal_vertex>",
      `
 vec3 transformedNormal = normalMatrix*normalize(vec3(instanceMatrix[2].xz*0.22,1.).xzy);
 `,
    );
  };
  const crown = instances(p, new T.PlaneGeometry(), leafMat, 9200);
  const bark = paint(0x836b55, 0.94, 0, k.bark);
  bark.bumpMap = k.bark;
  bark.bumpScale = 0.019;
  const branchRandom = random(774);
  function branch(a: V, b: V, ra: number, rb: number) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b),
      dir = end.clone().sub(start).normalize();
    const side = dir
        .clone()
        .cross(new T.Vector3(0.03, 0, 1))
        .normalize(),
      up = dir.clone().cross(side);
    const curve = (branchRandom() - 0.5) * ra * 1.64;
    const segments = ra > 0.1 ? 20 : 10;
    oval(fixed, bark, ...b, rb * 1.04, rb * 1.04, rb * 1.04, 10);
    surface(fixed, bark, segments, 7, (u, v) => {
      const ang = u * tau,
        radius =
          (ra * (1 - v) + rb * v) *
          (1 +
            0.055 * Math.cos(ang * 5 + v * 1.53) +
            0.064 * Math.sin(ang * 8 - v * 4));
      const q = start.clone().lerp(end, v);
      q.addScaledVector(
        side,
        radius * Math.cos(ang) + Math.sin(v * pi) * curve,
      );
      q.addScaledVector(
        up,
        radius * Math.sin(ang) + Math.sin(v * pi * 2) * ra * 0.16,
      );
      return q.toArray();
    });
  }
  const trunks = instances(p, new T.CylinderGeometry(0.48, 1, 1, 7), bark, 360);
  for (let i = 0; i < 177; i++) {
    const x = -46 + 92 * r(),
      z = -34 - r() ** 2 * 19,
      h = 1 + r() ** 2 * 3.4,
      y = hill(x, z);
    trunks(
      [x, y + h * 0.29, z],
      [h * 0.035, h * 0.63, h * 0.035],
      [0, 0, r() * 0.12 - 0.06],
      new T.Color(0x795236),
    );
    const tint = r() * 0.076 + 0.166;
    for (let j = 0; j < 30; j++) {
      const a = r() * tau,
        rad = Math.sqrt(r()) * 0.335,
        t = (r() - 0.5) * 0.43,
        size = (0.32 + r() * 0.32) * h;
      crown(
        [
          x + h * rad * Math.cos(a),
          y + h * (0.708 + t - rad * 0.24),
          z + h * rad * Math.sin(a),
        ],
        [size, size, 1],
        [r() * 1.4 - 0.7, r() * pi, r() * tau],
        new T.Color().setHSL(
          tint,
          0.29 + r() * 0.34,
          0.15 + t * 0.26 + r() * 0.105,
        ),
      );
    }
  }
  const leafGeo = new T.PlaneGeometry(1, 1, 1, 4);
  const pos = leafGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i);
    pos.setXYZ(i, t, 0.11 * t * t, pos.getX(i) * (0.04 + Math.cos(t * pi)));
  }
  leafGeo.computeVertexNormals();
  const leafSurface = new T.MeshLambertMaterial({ side: T.DoubleSide });
  function tree(x: number, z: number, scale: number) {
    const near = instances(p, leafGeo, leafSurface, 9600, true);
    const y = terrain(x, z),
      end: V = [x + 0.28 * scale, y + 3.6 * scale, z];
    branch([x, y - 0.26, z], end, 0.317 * scale, 0.093 * scale);
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4,
        b: V = [x + 0.22 * scale, y + (1.32 + r() * 2.04) * scale, z],
        dx = Math.cos(a),
        dz = Math.sin(a);
      const mid: V = [
        x + dx * scale,
        b[1] + (0.48 + r() * 0.55) * scale,
        z + dz * scale,
      ];
      if (mid[0] > -0.8 && mid[0] < 6.8 && mid[2] > -0.8 && mid[2] < 5.8)
        continue;
      branch(b, mid, 0.096 * scale, 0.031 * scale);
      // Keep secondary shoots on the outside of the eaves.
      if (x > 6 || x < -1) {
        const stub: V = [mid[0], mid[1] + 0.34, mid[2]];
        branch(mid, stub, 0.03, 0.006);
        for (let j = 0; j < 72; j++) {
          const a = j * 2.39,
            t = j / 72;
          near(
            [
              mid[0] + 0.126 * Math.cos(a),
              mid[1] + 0.34 * t,
              mid[2] + 0.126 * Math.sin(a),
            ],
            [0.24, 0.16, 0.112],
            [0.5, -a, 0.48],
            new T.Color().setHSL(0.18 + 0.043 * t, 0.47, 0.165 + 0.137 * t),
          );
        }
      }
      for (let j = 0; j < 4; j++) {
        const tip: V = [
          mid[0] + (dx + r() - 0.5) * scale,
          mid[1] + r() * scale,
          mid[2] + (dz + r() - 0.5) * scale,
        ];
        if (tip[0] > -1.5 && tip[0] < 7.5 && tip[2] > -1.5 && tip[2] < 6.5)
          continue;
        branch(mid, tip, 0.035 * scale, 0.007 * scale);
        for (let f = 0; f < 7; f++) {
          const leaf: V = [
            tip[0] + (r() - 0.5) * 1.26,
            tip[1] + (r() - 0.5) * 0.92,
            tip[2] + (r() - 0.5) * 1.26,
          ];
          rod(fixed, bark, tip, leaf, 0.012, 0.002, 6);
          for (let e = 0; e < 23; e++) {
            const w = 0.088 + r() * 0.114,
              t = e / 23;
            near(
              [
                leaf[0] * t + tip[0] * (1 - t) + 0.12 * (r() - 0.5),
                leaf[1] * t + tip[1] * (1 - t) + 0.09 * (r() - 0.5),
                leaf[2] * t + tip[2] * (1 - t) + 0.14 * (r() - 0.5),
              ],
              [w, w, w * 0.56],
              [r() * 2 - 1, r() * pi, r() * 1.85 - 0.91],
              new T.Color().setHSL(
                0.166 + r() * 0.087,
                0.52,
                0.192 + r() * 0.216,
              ),
            );
          }
        }
      }
    }
  }
  tree(-0.11, -2.16, 0.86);
  tree(9.65, -0.65, 1.39);
  tree(-3.63, 2.34, 1.26);
  tree(8, 6, 1.19);
  for (let i = 0; i < 105; i++)
    oval(
      fixed,
      k.stone,
      30 * r() - 13,
      -0.64,
      -34.5 + r() * 0.91,
      r() * 0.66,
      r() * 0.38,
      r() * 0.64,
      10,
    );
  const grass = new T.MeshLambertMaterial({ side: T.DoubleSide });
  const blade = new T.PlaneGeometry(1, 1, 1, 3),
    q = blade.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const t = q.getY(i) + 0.5;
    q.setXYZ(i, q.getX(i) * (1.01 - t), t, t * t * 0.28);
  }
  blade.computeVertexNormals();
  const shore = instances(p, blade, grass, 18100),
    meadowGrass = instances(p, blade, grass, 25100);
  const petals = instances(p, new T.OctahedronGeometry(1), grass, 6000);
  for (let i = 0; i < 3800; i++) {
    const grassAdd = i < 1600 ? shore : meadowGrass;
    const x = i < 1600 ? r() * 9 - 2.8 : r() * 16 - 5,
      z = i < 1600 ? -2.85 + r() * 0.99 : r() * 12 - 3;
    if (
      (x > -0.3 && x < 6.3 && z > -0.3 && z < 5.4) ||
      (x > 0.57 && x < 1.64 && z > 5)
    )
      continue;
    const y = terrain(x, z) - 0.057,
      h = 0.28 + r() ** 2 * (i < 1600 ? 1.25 : 0.319);
    for (let j = 0; j < 11; j++)
      grassAdd(
        [x + r() * 0.081, y, z + r() * 0.081],
        [0.012 + r() * 0.026, h * (0.45 + r() * 0.63), h],
        [0, tau * r(), (r() - 0.5) * 0.43],
        new T.Color().setHSL(0.172 + r() * 0.094, 0.52, 0.123 + r() * 0.26),
      );
    if (i % 6 === 0) {
      const color = new T.Color([0xffedd6, 0xffcc4d, 0xe6aae1][(i % 5) % 3]);
      grassAdd(
        [x, y, z],
        [0.012, h, 0.01],
        [0, 0, 0],
        new T.Color(0.12, 0.25, 0.03),
      );
      for (let j = 0; j < 6; j++)
        petals(
          [
            x + 0.019 * Math.cos(j * 1.047),
            y + h,
            z + 0.019 * Math.sin(j * 1.047),
          ],
          [0.023, 0.011, 0.012],
          [0, -j * 1.047, 0.3],
          color,
        );
    }
  }
  const pad = instances(
      p,
      new T.CylinderGeometry(1, 1, 1, 24, 1, false, 0, 6.09),
      grass,
      150,
    ),
    lily = paint(0xffeec9);
  for (let i = 0; i < 142; i++) {
    const x = 3.75 + r() * 5,
      z = -4 - r() * 5;
    pad(
      [x, -0.602 + r() * 0.006, z],
      [0.073 + r() * 0.174, 0.009, 0.14],
      [0, r() * tau, 0],
      new T.Color().setHSL(0.203, 0.48, 0.1 + r() * 0.148),
    );
    if (i % 9 === 0) oval(fixed, lily, x, -0.557, z, 0.049, 0.045, 0.049, 10);
  }
  for (let i = 0; i < 84; i++) {
    const x = r() * 13 - 4,
      z = -2.59 + Math.sin(x * 2.4) * 0.3,
      h = 0.08 + r() ** 2 * 0.253;
    oval(fixed, k.stone, x, terrain(x, z) - 0.09, z, h * 1.26, h, h * 1.21, 12);
  }
  batch(fixed);
  for (let i = 0; i < 115; i++) {
    const a = pi * r(),
      x = 3 + Math.cos(a) * 15,
      z = 12 + 6 * Math.sin(a);
    crown(
      [x, 1.31, z],
      [5 + r() * 6, 4 + r() * 6, 1],
      [0, r() - 0.5, 0],
      new T.Color().setHSL(0.226, 0.51, 0.09 + r() * 0.16),
    );
  }
  const water = lake(p, k);
  // Preserve both ends of every blade in the light LOD, including supports for flowers.
  const fine = blade.index!;
  const coarse = new T.Uint16BufferAttribute([0, 6, 1, 6, 7, 1], 1);
  const leafFine = leafGeo.index!;
  const leafCoarse = new T.Uint16BufferAttribute(
    [0, 4, 5, 0, 5, 1, 4, 8, 9, 4, 9, 5],
    1,
  );
  return {
    ...water,
    setQuality(high: boolean) {
      blade.setIndex(high ? fine : coarse);
      leafGeo.setIndex(high ? leafFine : leafCoarse);
      water.water
        .getRenderTarget()
        .setSize(high ? 1024 : 512, high ? 576 : 288);
      water.invalidate();
    },
    release() {
      // Return the cached indices to WebGL's resource manager.
      blade.setIndex(fine);
      leafGeo.setIndex(leafFine);
      blade.dispose();
      leafGeo.dispose();
      blade.setIndex(coarse);
      leafGeo.setIndex(leafCoarse);
    },
  };
}
