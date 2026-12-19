import * as T from "three";
export function lights(scene: T.Scene, idx: (id: string) => number) {
  const sky = new T.HemisphereLight(),
    sun = new T.DirectionalLight(),
    rim = new T.DirectionalLight(0xfff8ed, 1);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -1.5,
    right: 1.5,
    top: 2.25,
    bottom: -1.2,
    near: 0.1,
    far: 14,
  });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 3.7;
  sun.shadow.intensity = 0.63;
  sun.shadow.normalBias = 0.004;
  sun.shadow.bias = -0.00025;
  rim.position.set(-2, 3, -3);
  scene.add(sky, sun, rim);
  function lighting() {
    const i = idx("light");
    scene.background = new T.Color(
      [0xbab8bc, 0xc5d2d1, 0xc49678, 0x77695d, 0x767b7b][i],
    );
    sky.color.set([0xfffaff, 0xd0e5ff, 0xffd4b9, 0xffdeb6, 0xd8ecff][i]);
    sky.groundColor.set(0xc6b7ac);
    sky.intensity = [1.99, 1.48, 1.12, 0.98, 0.5][i];
    sun.color.set([0xfff5e9, 0xfff8ee, 0xffad64, 0xffcf91, 0xffffff][i]);
    sun.intensity = [1.56, 3.1, 3, 2.1, 4][i];
    sun.position.fromArray(
      [
        [3.3, 5.5, 4.8],
        [-4, 7, 3],
        [4, 2, 1],
        [-2, 4, 4],
        [5, 1, 0.3],
      ][i],
    );
  }
  const floor = new T.Mesh(
    new T.PlaneGeometry(30, 30),
    new T.ShadowMaterial({ opacity: 0.106 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  return { lighting, sun, floor };
}
