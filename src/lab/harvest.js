// 只在离线准备阶段解码标本。把量化顶点和节点变换还原为米制坐标。
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { MeshoptSimplifier as simplify } from "meshoptimizer";
const ktx = new KTX2Loader().setTranscoderPath(
  "/node_modules/three/examples/jsm/libs/basis/",
);
ktx.workerConfig = {};
const loader = new GLTFLoader()
  .setKTX2Loader(ktx)
  .setMeshoptDecoder(MeshoptDecoder);
const tiles = {
  "water-lily-pads": [0, 0, 1024],
  "pink-water-lily": [1024, 0, 512],
  flower_gazania: [1536, 0, 512],
  "wildflower-patch": [1024, 512, 512],
  "cattail-clump-sparse": [1536, 512, 256],
  "common-reed": [1792, 512, 256],
  fern_02: [1536, 768, 256],
};
async function read(id) {
  const path = id.includes("_") ? id + "/" + id + ".gltf" : id + ".glb";
  const root = (await loader.loadAsync("/.cache/vegetation/pond/" + path)).scene;
  root.updateMatrixWorld();
  const parts = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry,
      p = [],
      n = [],
      uv = [],
      colors = [];
    const a = g.attributes,
      normal = new T.Matrix3().getNormalMatrix(o.matrixWorld);
    const pos = new T.Vector3(),
      dir = new T.Vector3(),
      tex = new T.Vector2();
    for (let i = 0; i < a.position.count; i++) {
      p.push(
        ...pos
          .fromBufferAttribute(a.position, i)
          .applyMatrix4(o.matrixWorld)
          .toArray(),
      );
      n.push(
        ...dir
          .fromBufferAttribute(a.normal, i)
          .applyNormalMatrix(normal)
          .toArray(),
      );
      uv.push(...tex.fromBufferAttribute(a.uv, i).toArray());
      const c = o.material.color.clone();
      if (a.color) c.multiply(new T.Color().fromBufferAttribute(a.color, i));
      colors.push(c.r, c.g, c.b);
    }
    parts.push({
      name: o.name,
      p,
      n,
      uv,
      colors,
      idx: [...g.index.array],
      map: o.material.map,
    });
  });
  return parts;
}
// 只从完整连通片中取样，避免简单切三角面留下半片叶子。
function partsOf({ idx, p }) {
  const link = p.map((v, i) => i);
  function find(i) {
    while (link[i] !== i) {
      link[i] = link[link[i]];
      i = link[i];
    }
    return i;
  }
  for (let i = 0; i < idx.length; i += 3)
    for (let j = 1; j < 3; j++) link[find(idx[i + j])] = find(idx[i]);
  const groups = new Map();
  for (const i of idx) {
    const key = find(i);
    if (!groups.has(key)) groups.set(key, { box: new T.Box3(), indices: [] });
    const part = groups.get(key);
    part.indices.push(i);
    part.box.expandByPoint(new T.Vector3().fromArray(p, 3 * i));
  }
  return [...groups.values()];
}
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";

// 量化颜色与纹理坐标。纹理坐标留在 glTF 的左上原点，生产纹理关闭 flipY。
function geometry(part, rect, target) {
  const { p, n, uv, colors, idx } = part;
  const [x, y, size] = rect;
  const g = new T.BufferGeometry();
  let indices = new Uint32Array(idx);
  if (target && target * 3 < idx.length) {
    const result = simplify.simplifyWithAttributes(
      indices,
      new Float32Array(p),
      3,
      new Float32Array(uv),
      2,
      [0.052, 0.052],
      null,
      target * 3,
      0.032,
    );
    indices = result[0];
  }
  const [remap, count] = simplify.compactMesh(indices);
  const pos = new Float32Array(count * 3),
    normal = new Int16Array(count * 3),
    st = new Uint16Array(count * 2),
    rgb = new Uint8Array(count * 3);
  for (let i = 0; i < p.length / 3; i++) {
    const k = remap[i];
    if (k >= count) continue;
    for (let j = 0; j < 3; j++) {
      pos[k * 3 + j] = p[i * 3 + j];
      normal[k * 3 + j] = Math.round(n[i * 3 + j] * 32767);
      rgb[k * 3 + j] = Math.round(255 * colors[i * 3 + j]);
    }
    st[k * 2] = Math.round((65535 * (x + uv[i * 2] * size)) / 2048);
    st[k * 2 + 1] = Math.round((65535 * (y + uv[i * 2 + 1] * size)) / 1024);
  }
  g.setAttribute("position", new T.BufferAttribute(pos, 3));
  g.setAttribute("normal", new T.BufferAttribute(normal, 3, true));
  g.setAttribute("color", new T.BufferAttribute(rgb, 3, true));
  g.setAttribute("uv", new T.BufferAttribute(st, 2, true));
  g.setIndex(new T.Uint16BufferAttribute(indices, 1));
  return g;
}
function tile(ctx, map, [x, y, size]) {
  let source = map.image;
  if (map.mipmaps.length) {
    source = document.createElement("canvas");
    source.width = map.image.width;
    source.height = map.image.height;
    source
      .getContext("2d")
      .putImageData(
        new ImageData(
          new Uint8ClampedArray(map.mipmaps[0].data),
          source.width,
          source.height,
        ),
        0,
        0,
      );
  }
  ctx.drawImage(source, x, y, size, size);
}
export async function harvest() {
  await simplify.ready;
  const sheet = document.createElement("canvas");
  sheet.width = 2048;
  sheet.height = 1024;
  const ctx = sheet.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  const root = new T.Group(),
    mat = new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
    });
  const report = {};
  for (const [id, rect] of Object.entries(tiles)) {
    const parts = await read(id);
    tile(ctx, parts[0].map, rect);
    const put = (name, part, target = 0) => {
      const g = geometry(part, rect, target);
      const mesh = new T.Mesh(g, mat);
      mesh.name = name;
      root.add(mesh);
      report[name] = [
        part.idx.length / 3,
        g.index.count / 3,
        g.attributes.position.count,
      ];
    };
    const part = parts[0];
    if (id === "water-lily-pads") {
      // 叶面最低点贴近水面，压缩离水偏高的叶片，保留花朵高度。
      for (let i = 1; i < part.p.length; i += 3)
        part.p[i] = Math.max(0, part.p[i] - 0.002);
      put("white", part);
      const pieces = partsOf(part);
      const half = pieces.filter(
        (c) =>
          c.indices.length >= 56 * 3 &&
          c.box.getCenter(new T.Vector3()).x < -0.17,
      );
      put("edge", { ...part, idx: half.flatMap((c) => c.indices) });
    } else if (id === "pink-water-lily") {
      // 原来的厚底不适合浮叶。保持花冠，压平叶盘下部，换算成 32 厘米宽。
      for (let i = 0; i < part.p.length; i += 3) {
        const h = part.p[i + 1] + 0.27259716;
        part.p[i] *= 0.169;
        part.p[i + 2] *= 0.169;
        part.p[i + 1] =
          Math.max(0, h - 0.155) * 0.172 +
          Math.max(0, Math.min(h, 0.155)) * 0.011;
      }
      put("pink", part, 3100);
    } else if (id === "flower_gazania") {
      for (const i of [3, 7]) {
        const a = parts[i],
          center = new T.Box3().setFromArray(a.p).getCenter(new T.Vector3());
        for (let j = 0; j < a.p.length; j += 3) {
          a.p[j] -= center.x;
          a.p[j + 2] -= center.z;
        }
        put(i === 3 ? "gold" : "amber", a, i === 3 ? 670 : 1050);
      }
    } else if (id === "wildflower-patch") put("meadow", part, 2130);
    else if (id === "cattail-clump-sparse") put("rush", part, 1750);
    else if (id === "common-reed") put("reed", part, 4600);
    else put("fern", part);
  }
  const buffer = await new GLTFExporter().parseAsync(root, { binary: true });
  const file = await new Promise((done) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result);
    reader.readAsDataURL(new Blob([buffer]));
  });
  ktx.dispose();
  return { report, file, sheet: sheet.toDataURL("image/webp", 0.94) };
}
