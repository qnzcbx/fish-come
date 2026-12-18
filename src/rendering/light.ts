import { begin, measure } from "../startup/trace";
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
  function placeholder() {
    // 与 Three 当前 128 像素立方探针预过滤后的尺寸及映射一致。
    const blank = new T.DataTexture(new Uint8Array(384 * 512 * 4), 384, 512);
    blank.mapping = T.CubeUVReflectionMapping;
    blank.needsUpdate = true;
    return blank;
  }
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
      const strength = scene.environmentIntensity;
      // 采集时不叠加旧反射。沿用相同规格的采样器，避免为每种材质再编译一套无环境贴图的程序。
      const blank = reflection ? undefined : placeholder();
      scene.environment = reflection?.texture ?? blank!;
      scene.environmentIntensity = 0;
      measure("probe", () => probe.update(r, scene));
      scene.environmentIntensity = strength;
      blank?.dispose();
      reflection = measure("pmrem", () =>
        filter.fromCubemap(env.texture, reflection),
      );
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
    async warm(camera: T.Camera, signal: AbortSignal, high: boolean) {
      // compileAsync 使用材质属性轮询。这里直接查询同一扩展，以便场景取消后停止访问已释放的程序。
      const end = begin("precompile");
      const gl = r.getContext(),
        ext = gl.getExtension("KHR_parallel_shader_compile");
      const blank = placeholder();
      scene.environment = blank;
      try {
        r.setRenderTarget(env);
        r.compile(scene, camera);
        r.setRenderTarget(null);
        // 轻量档直出屏幕，需要独立的颜色空间和色调映射变体。
        if (!high) r.compile(scene, camera);
        filter.compileCubemapShader();
      } finally {
        r.setRenderTarget(null);
        scene.environment = null;
        blank.dispose();
      }
      gl.flush();

      signal.throwIfAborted();
      if (ext) {
        const pending = new Set(r.info.programs ?? []);
        while (pending.size) {
          signal.throwIfAborted();
          if (gl.isContextLost()) throw Error("图形设备已断开");
          for (const program of pending) {
            if (
              gl.getProgramParameter(program.program, ext.COMPLETION_STATUS_KHR)
            )
              pending.delete(program);
          }
          if (pending.size)
            await new Promise<void>((resolve) =>
              requestAnimationFrame(() => resolve()),
            );
        }
      }
      end();
    },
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
