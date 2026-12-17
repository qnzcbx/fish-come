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
  const probe = new T.CubeCamera(0.12, 180, env);
  probe.position.set(1.93, 1.08, 0.48);
  let captured: boolean | undefined;
  function mode(n: boolean) {
    sun.intensity = n ? 0.42 : 4.25;
    sun.color.set(n ? 0x87adff : 0xffebc4);
    ambient.color.set(n ? 0x77aaf3 : 0xe2ecff);
    ambient.groundColor.set(n ? 0x454061 : 0xc8a88d);
    ambient.intensity = n ? 0.43 : 0.81;
    fill.intensity = n ? 0.295 : 1.38;
    scene.environmentIntensity = n ? 0.48 : 0.51;
    scene.fog = new T.FogExp2(n ? 0x203357 : 0xb8cfed, 0.008);
    if (n !== captured) {
      const lake = scene.getObjectByName("pond");
      if (lake) lake.visible = false;
      scene.environment = null;
      r.shadowMap.needsUpdate = true;
      probe.update(r, scene);
      scene.environment = env.texture;
      if (lake) lake.visible = true;
      captured = n;
    }
    r.shadowMap.needsUpdate = true;
  }
  return {
    mode,
    env,
    shadows(high: boolean) {
      const side = high ? 2048 : 1024;
      sun.shadow.mapSize.set(side, side);
      sun.shadow.map?.setSize(side, side);
      sun.shadow.radius = high ? 2.45 : 1.3;
      r.shadowMap.needsUpdate = true;
    },
  };
}
