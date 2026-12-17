import * as T from "three";
import {
  group,
  random,
  surface,
  tau,
  batch,
  oval,
  type V,
  type P,
} from "../model";
import { paint, type Kit } from "../rendering/palette";
import { forest, type nursery } from "./grove/forest";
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
export function pond(
  scene: T.Scene,
  k: Kit,
  stock: Awaited<ReturnType<typeof nursery>>,
) {
  const p = group(scene, "valley"),
    mountain = random(814),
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
  const hillside = meadow.clone();
  hillside.vertexColors = true;
  const slope = surface(fixed, hillside, 200, 42, (u, v) => {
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
              mountain() * 0.38);
      return [x, y, -54 - 19 * j - 7 * v + Math.sin(x * 0.28 + v)];
    });
  }
  const trees = forest(p, stock, terrain, hill, slope.geometry);
  // 固定旧版第一块岸石前的随机状态，使树林的改动不会移动花草和石头。
  const r = random(4206813389);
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
  const water = lake(p, k);
  // 轻量档保留草叶两端与花朵的连接。
  const fine = blade.index!;
  const coarse = new T.Uint16BufferAttribute([0, 6, 1, 6, 7, 1], 1);
  return {
    ...water,
    wind: trees.time,
    setNight(night: boolean) {
      trees.setNight(night);
      water.setNight(night);
    },
    setQuality(high: boolean) {
      blade.setIndex(high ? fine : coarse);
      water.water
        .getRenderTarget()
        .setSize(high ? 1024 : 512, high ? 576 : 288);
      water.invalidate();
    },
    release() {
      // 销毁两档索引缓冲。
      blade.setIndex(fine);
      blade.dispose();
      blade.setIndex(coarse);
    },
  };
}
