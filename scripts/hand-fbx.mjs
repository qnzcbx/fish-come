// 只读本地 FBX 的绑定网格和权重，贴图在实验室由浏览器载入。
import fs from "node:fs";
import * as T from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
globalThis.window = { URL };
T.TextureLoader.prototype.load = () => new T.Texture();
const dir = ".cache/hands/";
const bin = fs.readFileSync(dir + "FPS ARMS RIG 1.fbx");
const obj = new FBXLoader().parse(
  bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length),
  "",
);
obj.updateMatrixWorld();
obj.traverse((o) => {
  if (!o.isSkinnedMesh) return;
  const g = o.geometry.applyMatrix4(o.matrixWorld);
  fs.writeFileSync(
    dir + "oga.json",
    JSON.stringify({
      p: Array.from(g.attributes.position.array),
      uv: Array.from(g.attributes.uv.array),
      idx: Array.from(g.attributes.skinIndex.array),
      w: Array.from(g.attributes.skinWeight.array),
      bones: o.skeleton.bones.map((b) => [
        b.name,
        ...b.getWorldPosition(new T.Vector3()).toArray(),
      ]),
    }),
  );
});
