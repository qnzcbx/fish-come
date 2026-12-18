import type { Environment } from "../environment";
import * as T from "three";

export function lighting(scene: T.Scene, r: T.WebGLRenderer) {
  const sun = new T.DirectionalLight(),
    ambient = new T.HemisphereLight(),
    fill = new T.PointLight(0xffdeae, 2, 6);
  sun.target.position.set(2, 0.7, 1.18);
  sun.position.set(-2.55, 7.51, -7.82);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -5,
    right: 5,
    top: 5,
    bottom: -5,
    near: 0.2,
    far: 21,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.radius = 2.45;
  sun.shadow.bias = -0.00011;
  sun.shadow.normalBias = 0.003;
  fill.position.set(2.15, 1.9, 1.05);
  scene.add(sun, sun.target, ambient, fill);
  const env = new T.WebGLCubeRenderTarget(128, { type: T.HalfFloatType });
  // 自主管理探针的预过滤目标，确保在渲染器清空资源索引前释放临时缓冲。
  const filter = new T.PMREMGenerator(r);
  let reflection: T.WebGLRenderTarget | undefined;
  const probe = new T.CubeCamera(0.12, 180, env);
  probe.position.set(1.93, 1.08, 0.48);

  const fog = new T.FogExp2(0, 0.008);
  scene.fog = fog;
  const last = new T.Vector3(),
    white = new T.Color(0xe2ecff),
    blue = new T.Color(0x77aaf3),
    floor = new T.Color(0xc8a88d),
    cool = new T.Color(0x454061);
  let lastShadow = -1,
    lastProbe = -100,
    oldDark = -2,
    oldCloud = -2,
    oldHour = -2,
    probes = 0;
  function mode(e: Environment, forced = false) {
    const a = e.sky,
      d = a.dark,
      t = e.time;
    sun.intensity = a.direct;
    sun.color.copy(a.light);
    ambient.color.copy(white).lerp(blue, d).lerp(a.horizon, 0.17);
    ambient.groundColor.copy(floor).lerp(cool, d);
    ambient.intensity = a.ambient;
    fill.color.set(0xffdeae).lerp(blue, 0.42 * d);
    fill.intensity = (1.38 - 1.085 * d) * (1 - 0.36 * a.cloud) + a.flash;
    scene.environmentIntensity = 0.51 - 0.03 * d;
    fog.color.copy(a.fog);
    fog.density =
      0.008 + 0.026 * a.mist + 0.013 * e.weather.rain + 0.005 * a.cloud;
    // 投影方向和阴影贴图同一帧刷新，避免阴影随光源滑动。
    if (
      forced ||
      (t - lastShadow > 0.22 && last.distanceToSquared(a.axis) > 0.000012)
    ) {
      sun.position.copy(a.axis).multiplyScalar(12).add(sun.target.position);
      last.copy(a.axis);
      lastShadow = t;
      r.shadowMap.needsUpdate = true;
    }
    const h = e.clock.hour;
    if (
      !probes ||
      ((forced || t - lastProbe > 3) &&
        (Math.abs(d - oldDark) > 0.075 ||
          Math.abs(oldCloud - a.cloud) > 0.18 ||
          Math.abs(h - oldHour) > 0.42))
    ) {
      const lake = scene.getObjectByName("pond");
      if (lake) lake.visible = false;
      scene.environment = null;
      probe.update(r, scene);
      reflection = filter.fromCubemap(env.texture, reflection);
      scene.environment = reflection.texture;
      if (lake) lake.visible = true;
      oldHour = h;
      oldDark = d;
      oldCloud = a.cloud;
      lastProbe = t;
      probes++;
    }
  }
  return {
    mode,
    dispose() {
      scene.environment = null;
      reflection?.dispose();
      filter.dispose();
      env.dispose();
    },
    probes: () => probes,
    shadows(high: boolean) {
      const side = high ? 2048 : 1024;
      sun.shadow.mapSize.set(side, side);
      sun.shadow.map?.setSize(side, side);
      sun.shadow.radius = high ? 2.45 : 1.3;
      r.shadowMap.needsUpdate = true;
    },
  };
}
