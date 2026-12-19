import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Reflector } from "three/addons/objects/Reflector.js";
import { Tree } from "@dgreenheck/ez-tree";
import { treeskin } from "../world/grove/material";
import { compareWind } from "./wind";
import { grow } from "../world/grove/tree";

const $ = (id) => document.getElementById(id);
const r = new T.WebGLRenderer({
  antialias: true,
  preserveDrawingBuffer: true,
  alpha: true,
});
document.body.append(r.domElement);
r.toneMapping = T.ACESFilmicToneMapping;
r.shadowMap.enabled = true;
r.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(39, innerWidth / innerHeight, 0.02, 120);
const orbit = new OrbitControls(cam, r.domElement);
window.onresize = () => {
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  r.setSize(innerWidth, innerHeight);
};
window.onresize();
const sun = new T.DirectionalLight(0xfff0cc, 4.25),
  hemi = new T.HemisphereLight(0xd4eeff, 0xdfbb8b, 0.84);
sun.castShadow = true;
Object.assign(sun.shadow.camera, {
  left: -6,
  right: 6,
  top: 8,
  bottom: -5,
  near: 0.1,
  far: 30,
});
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.016;
sun.shadow.bias = -0.00023;
scene.background = new T.Color(0xbdd6db);
const ground = new T.Mesh(
  new T.PlaneGeometry(130, 130),
  new T.MeshStandardMaterial({ color: 0x99a66c }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
const water = new Reflector(new T.PlaneGeometry(40, 20), {
  textureWidth: 1024,
  textureHeight: 576,
  color: 0x73948c,
});
water.rotation.x = -Math.PI / 2;
water.position.set(0, -0.1, 11.1);
scene.add(sun, hemi, ground, water);
const skin = await treeskin(),
  cache = new Map();
const weather = compareWind(skin);
let specimen,
  playing = false,
  time = 0;
async function asset(id) {
  if (cache.has(id)) return cache.get(id);
  let obj;
  if (id === "vase") obj = (await import("./vase")).arrange();
  else if (id.startsWith("ez")) {
    obj = new Tree();
    obj.loadPreset(id === "ezOak" ? "Oak Medium" : "Pine Medium");
    await Promise.all(
      Array.from(
        new Set(
          obj.children.flatMap((m) =>
            Object.values(m.material)
              .filter((v) => v?.image?.decode)
              .map((t) => t.image),
          ),
        ),
      ).map((im) => im.decode()),
    );
  } else if (["hero", "oak", "willow"].includes(id))
    obj = grow(skin, id === "hero" ? "alder" : id, 948, id === "hero");
  else throw new Error("未登记的植被条目 " + id);
  const box = new T.Box3().setFromObject(obj, true),
    size = box.getSize(new T.Vector3());
  const data = {
    size: size.toArray(),
    meshes: [],
    tris: 0,
  };
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    const g = o.geometry,
      mat = o.material;
    const tris = (g.index?.count ?? g.attributes.position.count) / 3;
    data.tris += tris;
    data.meshes.push({
      name: o.name,
      verts: g.attributes.position.count,
      tris,
      indexed: !!g.index,
      material: mat.type,
      alpha: mat.alphaTest,
      textures: Object.fromEntries(
        Object.entries(mat)
          .filter(([, t]) => t?.isTexture)
          .map(([k, t]) => [k, [t.image?.width, t.image?.height]]),
      ),
    });
  });
  const holder = new T.Group();
  holder.add(obj);
  if (!["hero", "oak", "willow"].includes(id)) {
    const scale = 6.9 / Math.max(size.y, size.x * 0.84, size.z * 0.84);
    holder.scale.setScalar(scale);
    holder.position.copy(box.getCenter(new T.Vector3())).multiplyScalar(-scale);
    holder.position.y = -scale * box.min.y;
    data.displayScale = scale;
  }
  holder.userData = data;
  cache.set(id, holder);
  return holder;
}
let requestId = 0;
async function show(id = "hero", view = "full", light = "side", t = 0) {
  playing = false;
  time = t;
  skin.time.value = t;
  const version = ++requestId;
  const next = await asset(id);
  if (version !== requestId) return;
  if (specimen) scene.remove(specimen);
  specimen = next;
  scene.add(specimen);
  specimen.children[0].update?.(time);
  sun.position.fromArray(
    { front: [-2, 7, 10], side: [-9, 7, 2], back: [-4.55, 6.81, -9] }[light],
  );
  const [pos, focus] = {
    full: [
      [2.6, 3.4, 12.5],
      [0, 3.78, 0],
    ],
    root: [
      [1.02, 0.66, 1.62],
      [0, 0.48, 0],
    ],
    crown: [
      [3.85, 3.85, 3.65],
      [0.34, 4.24, 0.16],
    ],
    fork: [
      [1.3, 1.96, 3.65],
      [0.28, 1.45, 0],
    ],
    leaf: [
      [1.62, 2.32, 1.52],
      [1.58, 2.24, 0],
    ],
    shore: [
      [3, 2.1, 16],
      [0, 1.85, 0],
    ],
  }[view];
  water.visible = view === "shore";
  ground.position.z = water.visible ? -63.9 : 0;
  orbit.target.fromArray(focus);
  cam.position.fromArray(pos);
  orbit.update();
  draw();
  const stats = {
    ...specimen.userData,
    draws: r.info.render.calls,
    submitted: r.info.render.triangles,
  };
  document.querySelector("output").textContent =
    stats.meshes.length + " 个网格　" + stats.tris.toLocaleString() + " 面";
  return stats;
}
function preview() {
  show($("kind").value, $("view").value, $("light").value).then(() => {
    playing = true;
    $("wind").textContent = "暂停风动";
  });
}
for (const id of ["kind", "view", "light"]) $(id).onchange = preview;
$("fold").onclick = () => {
  $("fold").textContent = document
    .querySelector("form")
    .classList.toggle("compact")
    ? "+"
    : "−";
};
let version = 1;
function draw() {
  if (!specimen) return;
  const tree = specimen.children[0].children[0]?.material === skin.bark;
  $("windTools").hidden = !tree;
  if (tree) weather.update(time);
  if (!tree || version !== 2) {
    weather.mode.value = version;
    r.render(scene, cam);
    return;
  }
  // 在各半屏中分别绘制完整视野，共享轨道中心和光源。
  const w = Math.floor(innerWidth / 2);
  r.setScissorTest(true);
  cam.aspect = w / innerHeight;
  cam.updateProjectionMatrix();
  for (let i = 0; i < 2; i++) {
    weather.mode.value = i;
    r.setViewport(i * w, 0, w, innerHeight);
    r.setScissor(i * w, 0, w, innerHeight);
    r.render(scene, cam);
  }
  r.setScissorTest(false);
  r.setViewport(0, 0, innerWidth, innerHeight);
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
}
function configure(options = {}) {
  for (const id of ["angle", "strength", "speed", "version"])
    if (id in options) $(id).value = options[id];
  if ("weights" in options) $("weights").checked = options.weights;
  if ("time" in options) time = options.time;
  version = Number($("version").value);
  weather.debug.value = Number($("weights").checked);
  $("legend").hidden = !weather.debug.value;
  $("amount").textContent = Number($("strength").value).toFixed(2);
  $("degrees").textContent = $("angle").value + "°";
  $("preset").selectedIndex = Array.from($("preset").options).findIndex(
    (o) => Number(o.value) === Number($("strength").value),
  );
  draw();
}
$("preset").onchange = () => configure({ strength: $("preset").value });
for (const id of ["version", "strength", "angle", "weights"])
  $(id).oninput = () => configure();
window.addEventListener("resize", draw);
configure();
$("wind").onclick = () => {
  playing = !playing;
  $("wind").textContent = playing ? "暂停风动" : "开始风动";
};
await show();
// 在固定机位计时，读回一个像素等待前面提交的命令完成。
async function benchmark() {
  const gl = r.getContext();
  const pixel = new Uint8Array(4);
  const sync = () =>
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  r.render(scene, cam);
  sync();
  const start = performance.now();
  for (let i = 0; i < 8; i++) r.render(scene, cam);
  sync();
  return (performance.now() - start) / 8;
}
window.lab = {
  configure,
  inspect: () => ({ skin, cam, r, scene, specimen, time, playing, weather }),
  show,
  benchmark,
  bake: async () => (await import("./bake")).bake(r, skin),
};
let last = 0;
function frame(ms) {
  if (playing) {
    time += Math.min(0.1, (ms - last) * 0.001) * Number($("speed").value);
    skin.time.value = time;
    specimen.children[0].update?.(time);
    draw();
  }
  last = ms;
  requestAnimationFrame(frame);
}
orbit.addEventListener("change", draw);
if (!location.search) {
  playing = true;
  frame(0);
} else document.querySelector("form").hidden = true;
