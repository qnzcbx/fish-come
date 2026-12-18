import { begin, measure } from "../startup/trace";
import { terrain, rocks } from "../walk/site";
import { falling } from "./fall";
import { soil, yard } from "./yard";
import * as T from "three";
import { group, random, surface, batch, oval } from "../model";
import { paint, type Kit } from "../rendering/palette";
import { forest, type nursery } from "./grove/forest";
import { marsh, type Plants } from "./marsh";
import type { Environment } from "../environment";
import { lake } from "./water";
export function pond(
  scene: T.Scene,
  env: Environment,
  k: Kit,
  stock: Awaited<ReturnType<typeof nursery>>,
  plants: Plants,
  dirt: Awaited<ReturnType<typeof soil>>,
) {
  stock.skin.flow.value = plants.flow.value = env.weather.vector;
  const p = group(scene, "valley"),
    mountain = random(814),
    fixed = group(p, "banks");
  const meadow = paint(0x92a258, 1, 0, k.fleck);
  meadow.side = T.DoubleSide;

  const endGround = begin("ground");
  const lawn = surface(fixed, meadow, 132, 60, (u, v) => {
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
  // 用网格顶点给林下铺苔色、泥斑与散射暗部，保留原有小径和水岸色调。
  meadow.vertexColors = true;
  const vertices = lawn.geometry.attributes.position,
    shade = [];
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      z = vertices.getZ(i);
    const edge = T.MathUtils.smoothstep(
      Math.max(Math.abs(x - 2) - 4.6, z - 6.55),
      0.1,
      3.5,
    );
    const moss =
      0.5 +
      0.31 * Math.sin(x * 1.7 + z * 2.1) +
      0.19 * Math.cos(z * 3.6 - x * 0.81);
    const canopy =
      0.44 +
      0.25 * Math.sin(x * 0.91 + z * 0.34) +
      0.22 * Math.cos(x * 0.71 - z * 1.32) +
      0.19 * moss;
    for (const value of [
      0.14 + canopy * (0.45 - moss * 0.23),
      0.14 + canopy * (0.22 + moss * 0.44),
      0.18 + canopy * 0.54,
    ])
      shade.push(1 - edge + edge * Math.max(0.2, value));
  }
  lawn.geometry.setAttribute("color", new T.Float32BufferAttribute(shade, 3));
  meadow.userData.ground = true;
  k.stone.userData.shoreStone = true;
  dirt.coat(meadow);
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
  endGround();
  const trees = measure("trees", () =>
    forest(p, stock, terrain, hill, slope.geometry),
  );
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
  for (const { x, z, h } of rocks) {
    oval(fixed, k.stone, x, terrain(x, z) - 0.09, z, h * 1.26, h, h * 1.21, 12);
  }
  batch(fixed);
  const water = measure("skyLake", () => lake(p, k, env));
  const foliage = measure("plants", () =>
    marsh(p, plants, terrain, water.water.position.y),
  );
  const fall = measure("leaves", () => falling(p, stock.skin.leaves));
  trees.partition();
  return {
    ...water,
    fleck: k.fleck,
    ripple: k.ripple,
    pads: p.getObjectByName("lily beds") as T.Group,
    hedge: measure("yard", () => yard(p, k, stock.skin.leaves.map!)),
    dirt,
    fall,
    wind: trees.time,
    plantTime: plants.time,
    rain: plants.rain,
    setNight(night: number) {
      trees.setNight(night);
      water.setNight(night);
    },
    setQuality(high: boolean) {
      if (high) void stock.skin.upgrade();
      foliage.quality(high);
      water.water
        .getRenderTarget()
        .setSize(high ? 1024 : 512, high ? 576 : 288);
      water.invalidate();
    },
  };
}
