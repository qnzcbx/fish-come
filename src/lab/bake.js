import * as T from "three";
import { Tree } from "@dgreenheck/ez-tree";
import { grow } from "../world/grove/tree";

// 只取 EZ-Tree 的枝条与叶片网格，自绘针簇，图集不依赖包内的照片。
function conifer(seed) {
  const pine = new Tree();
  pine.loadPreset("Pine Medium");
  pine.options.seed = seed;
  pine.generate();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const c = canvas.getContext("2d");
  c.strokeStyle = "#fff";
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(128, 256);
  c.lineTo(128, 5);
  for (let i = 0; i < 72; i++) {
    const x = 128 + (i % 2 ? 1 : -1) * (24 + i * 0.95),
      y = 47 + i * 2.52;
    c.moveTo(128, y);
    c.lineTo(x, y - 36);
    for (let k = 1; k < 7; k++) {
      const a = 128 + ((x - 128) * k) / 7,
        b = y - (36 * k) / 7;
      c.moveTo(a, b);
      c.lineTo(a + (x - 128) * 0.22, b - 23);
    }
  }
  c.stroke();
  pine.leavesMesh.material = new T.MeshLambertMaterial({
    map: new T.CanvasTexture(canvas),
    color: 0x678755,
    side: T.DoubleSide,
    alphaTest: 0.32,
  });
  pine.branchesMesh.material = new T.MeshLambertMaterial({ color: 0x75563c });
  return pine;
}
export function bake(r, skin) {
  const sheet = document.createElement("canvas");
  sheet.width = 1536;
  sheet.height = 1152;
  const ctx = sheet.getContext("2d");
  const scene = new T.Scene(),
    sun = new T.DirectionalLight(0xffefc8, 3.4);
  sun.position.set(-6, 9, -2);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -6,
    right: 6,
    top: 9,
    bottom: -4,
    near: 0.1,
    far: 26,
  });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.015;
  scene.add(sun, new T.HemisphereLight(0xe3efff, 0xa3ac76, 1.07));
  r.setSize(768, 768);
  r.setClearColor(0, 0);
  const cam = new T.OrthographicCamera(-5, 5, 9.85, -0.15, 0.1, 80);
  cam.position.set(0, 0, 24);
  for (let j = 0; j < 12; j++) {
    const seed = 728 + j * 19139;
    const tree =
      j % 4 === 3
        ? conifer(seed)
        : grow(skin, ["alder", "oak", "willow"][j % 4], seed);
    const box = new T.Box3().setFromObject(tree, true);
    tree.scale.setScalar(4.83 / Math.max(box.max.y / 2, box.max.x, -box.min.x));
    scene.add(tree);
    r.render(scene, cam);
    ctx.drawImage(
      r.domElement,
      384 * (j % 4),
      384 * Math.floor(j / 4),
      384,
      384,
    );
    scene.remove(tree);
  }
  return sheet.toDataURL("image/webp", 0.94);
}
