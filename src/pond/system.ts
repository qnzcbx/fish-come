import { Wild } from "./wild";
import { school } from "./school";
import { habitat } from "./habitat";
import * as T from "three";
import type { Assets } from "../startup/resources";
import type { pond } from "../world/pond";
import type { Environment } from "../environment";
import { riverbed } from "./bed";
import { Basin, level } from "./basin";
// 首屏稳定后分批生成高度、颜色和法线。只有场景仍存活才创建渲染目标和鱼群。
export async function prepareBasin(pool: Assets) {
  const basin = new Basin();
  const bed = await riverbed(basin, () => pool.pause());
  await pool.pause();
  return { basin, ...bed };
}
export function underwater(
  prepared: Awaited<ReturnType<typeof prepareBasin>>,
  r: T.WebGLRenderer,
  cam: T.PerspectiveCamera,
  lake: ReturnType<typeof pond>,
  env: Environment,
  pool: Assets,
  sound: (x: number, z: number, size: number) => void,
  opt: URLSearchParams,
) {
  const scene = new T.Scene(),
    stage = opt.get("pond");
  const { basin, floor, cull } = prepared;
  scene.add(floor);
  scene.background = new T.Color(0x345f56);
  const optics = lake.optics;
  const plain = stage === "terrain" || stage === "B2" || stage === "B1";
  const detail = plain
    ? undefined
    : habitat(scene, floor, basin, env, lake.fleck, lake.ripple, lake.pads);
  const fishOn =
    detail && !["B3", "flat", "fullres", "water"].includes(stage ?? "");
  const wild = fishOn
    ? new Wild(
        basin,
        Math.max(4, Math.min(200, Number(opt.get("count")) || 56)),
        Number(opt.get("seed") ?? 731) >>> 0,
      )
    : undefined;
  const fish = wild ? school(scene, wild, env, pool) : undefined;
  let cpu = 0;
  const target = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  });
  const config = {
    paused: false,
    step: false,
    caustic: true,
    debug: 0,
    reflection: true,
    transmission: true,
    refraction: stage !== "flat",
    preview: false,
    turbidity: 0,
    scale: stage === "fullres" ? 1 : 0,
  };
  const size = new T.Vector2(),
    projection = new T.Matrix4(),
    frustum = new T.Frustum(),
    waterBox = new T.Box3(
      new T.Vector3(-23, level - 0.01, -34),
      new T.Vector3(26, level + 0.01, -2.52),
    );
  let passes = 0,
    wet = 0,
    blend = 0,
    foot = 0,
    splash = 0,
    wake = 0,
    alarmed = 0;
  function disturb(x: number, z: number, radius = 2.1, power = 1) {
    if (!basin.sample(x, z).valid) return 0;
    lake.emitRipple({ x, z }, 0.46, 0.7, 1.18, "cast");
    return wild?.stimulate(x, z, radius, power) ?? 0;
  }
  function simulate(dt: number, speed: number) {
    if (!wild || !fish) return;
    const { position: p } = cam;
    const { sky, weather } = env;
    wild.night = T.MathUtils.damp(wild.night, sky.dark, 0.56, dt);
    wild.twilight = T.MathUtils.damp(
      wild.twilight,
      Math.exp(-((sky.elevation / 0.23) ** 2)),
      0.5,
      dt,
    );
    wild.rain = T.MathUtils.damp(wild.rain, weather.rain, 0.26, dt);
    if (speed > 0.76 && p.z < -1.24 && wild.time > foot) {
      alarmed += wild.stimulate(p.x, p.z, 3.35, speed * 0.94);
      foot = wild.time + 0.46;
    }
    if (config.paused && !config.step) return;
    wild.tick(config.paused ? 1 / 30 : dt, p, stage !== "fish");
    config.step = false;
    if (wild.time < wake) return;
    for (const f of wild.fish) {
      const b = f.body,
        q = b.state;
      if (
        !f.active ||
        wild.time - f.lastWake < 2.65 ||
        level - b.pos.y > 0.23 ||
        q.speed < 0.19
      )
        continue;
      if (
        q.action !== "escape" &&
        q.action !== "burst" &&
        Math.abs(q.bend) < 0.96
      )
        continue;
      const tail = b.point(-0.46, 0, 0);
      if (level - tail.y > 0.15 + f.L * 0.23) continue;
      const strength = Math.min(0.69, 0.15 + f.L * 0.9 + q.speed * 0.12);
      lake.emitRipple(tail, 0.095 + f.L * 0.72, strength, 0.79 + f.L, "fish");
      f.lastWake = wild.time;
      wake = wild.time + 0.45;
      if (q.speed > 0.32 && wild.time > splash) {
        sound(tail.x, tail.z, strength);
        splash = wild.time + 6.3;
      }
      break;
    }
  }

  function update(dt: number, high: boolean, speed: number) {
    cam.updateWorldMatrix(true, false);
    const inside = cam.position.y < level || stage === "B1";
    const tic = performance.now();
    simulate(dt, speed);
    cpu = performance.now() - tic;
    if (inside) fish?.update(cam, high, r.domElement.height, true);
    detail?.update(high, inside, config.caustic, config.debug);
    if (inside) {
      cull(cam);
      optics.clarity.value.x = 0;
      return scene;
    }
    const close = 1 - T.MathUtils.smoothstep(cam.position.z, -1.25, -0.14);
    const visible =
      close > 0 &&
      frustum
        .setFromProjectionMatrix(
          projection.multiplyMatrices(
            cam.projectionMatrix,
            cam.matrixWorldInverse,
          ),
        )
        .intersectsBox(waterBox);
    const { sky, weather } = env;
    wet = T.MathUtils.damp(
      wet,
      weather.rain * 0.55,
      weather.rain > 0.3 ? 0.16 : 0.047,
      dt,
    );
    fish?.update(cam, high, r.domElement.height, visible);
    if (!visible || stage === "terrain") {
      optics.clarity.value.x = 0;
      return;
    }
    cull(cam);
    r.getDrawingBufferSize(size);
    const ratio = config.scale || (high ? 0.76 : 0.56);
    target.setSize(
      Math.max(1, Math.round(size.x * ratio)),
      Math.max(1, Math.round(size.y * ratio)),
    );
    const old = r.getRenderTarget(),
      shadow = r.shadowMap.enabled;
    r.shadowMap.enabled = false;
    try {
      r.setRenderTarget(target);
      r.render(scene, cam);
      passes++;
    } finally {
      r.setRenderTarget(old);
      r.shadowMap.enabled = shadow;
    }
    blend = Math.min(1, blend + dt * 2.7);
    optics.below.value = target.texture;
    optics.waterDepth.value = target.depthTexture;
    optics.viewport.value.set(size.x, size.y, cam.near, cam.far);
    optics.clarity.value.set(
      close * blend,
      +config.reflection,
      +config.refraction,
      wet + config.turbidity,
    );
    optics.transmission.value.set(+config.transmission, +config.preview, 0, 0);
    optics.skyTint.value
      .copy(sky.horizon)
      .lerp(sky.light, 0.5)
      .multiplyScalar(0.3 + sky.ambient * 0.9);
  }
  return {
    basin,
    scene,
    config,
    disturb,
    update,
    wild,
    fish,
    ready: true,
    stats: () => ({
      passes,
      wet,
      cpu,
      alarmed,
      wakes: lake.history.fish ?? 0,
      active: wild?.active,
      ...fish?.stats(),
      rt: [target.width, target.height],
    }),
    dispose() {
      optics.below.value = optics.waterDepth.value = null;
      optics.clarity.value.x = 0;
      fish?.dispose();
      target.dispose();
      if (detail) detail.dispose();
      else {
        floor.geometry.dispose();
        floor.material.dispose();
      }
    },
  };
}
