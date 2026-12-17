import * as T from "three";
import { group, random, surface, batch, oval } from "../model";
import { paint, type Kit } from "../rendering/palette";
import { forest, type nursery } from "./grove/forest";
import { marsh, type Plants } from "./marsh";
import { lake } from "./water";
export function pond(
  scene: T.Scene,
  k: Kit,
  stock: Awaited<ReturnType<typeof nursery>>,
  plants: Plants,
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
  let r = random(4206813389);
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
  // 固定 R1 岸石的随机状态，植物抽稀不会挪动石头。
  r = random(1800547125);
  for (let i = 0; i < 84; i++) {
    const x = r() * 13 - 4,
      z = -2.59 + Math.sin(x * 2.4) * 0.3,
      h = 0.08 + r() ** 2 * 0.253;
    oval(fixed, k.stone, x, terrain(x, z) - 0.09, z, h * 1.26, h, h * 1.21, 12);
  }
  batch(fixed);
  const water = lake(p, k);
  const foliage = marsh(p, plants, terrain, water.water.position.y);
  return {
    ...water,
    wind: trees.time,
    plantTime: plants.time,
    setNight(night: boolean) {
      trees.setNight(night);
      water.setNight(night);
    },
    setQuality(high: boolean) {
      foliage.quality(high);
      water.water
        .getRenderTarget()
        .setSize(high ? 1024 : 512, high ? 576 : 288);
      water.invalidate();
    },
    release() {
      foliage.release();
    },
  };
}
