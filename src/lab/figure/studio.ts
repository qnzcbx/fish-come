import { training } from "./sport";
import { indicators } from "./inspect";
import { equipment } from "./props";
import { finish } from "./finish";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { skeleton, V, type Rig } from "./rig";
import { solve, poses } from "./motion";
import { bench } from "../../walk/site";
import { reference } from "./reference";
const $ = (id: string) => document.getElementById(id) as HTMLInputElement;
const select = (id: string) => document.getElementById(id) as HTMLSelectElement;
const idx = (id: string) =>
  id === "pose" ? Number(select(id).value) : select(id).selectedIndex;
function setPose(i: number) {
  select("pose").value = String(poses[i] ? i : 0);
}
const panel = document.querySelector("aside")!;
const views = [
  "正面",
  "背面",
  "人物右侧",
  "人物左侧",
  "俯视",
  "第一人称 · 站立",
  "第一人称 · 左下",
  "第一人称 · 右下",
  "四分之三",
  "肩部",
  "上臂",
  "肘部",
  "手背",
  "膝盖",
  "第一人称 · 坐姿",
  "第一人称 · 垂直",
  "掌侧",
  "手侧面",
  "第一人称 · 动作",
  "肩胸 · 正面",
  "肩胸 · 侧面",
  "肩胸 · 背面",
  "下肢 · 正面",
  "下肢 · 侧面",
  "下肢 · 背面",
  "动作 · 正面",
  "动作 · 侧面",
  "动作 · 俯视",
  "俯视 · 白模 / 衬衣",
  "肩颈半身 · 三视图",
  "后上方 45° · 白模 / 衬衣",
  "严格背面 · 白模 / 衬衣",
  "严格侧面 · 白模 / 衬衣",
  "外展 · 正背四视图",
  "外展 · 肩腋放大",
  "领口 · 正面",
  "领口 · 侧面",
  "领口 · 背面",
  "领口 · 斜前方",
  "领口 · 俯视剖检",
  "前伸 · 半身三视图",
  "前伸 · 肩肘放大",
  "前伸 · 肘窝 / 腕掌 / 前臂俯视",
  "前伸 · 严格侧视（等比例）",
];
const toggles = {
  shirt: "上衣",
  pants: "长裤",
  shoes: "皮鞋",
  watch: "腕表",
  props: "道具",
  bones: "骨架",
  ik: "启用 IK",
  correct: "修正形变",
  keys: "形态键（修正开启时）",
  proxy: "碰撞体",
  targets: "IK 与肘向",
  pads: "手部接触",
  eco: "轻量预览",
};
for (const [id, label] of Object.entries(toggles))
  $("checks").insertAdjacentHTML(
    "beforeend",
    `<label>${label}<input type="checkbox" id="${id}" ${["bones", "proxy", "targets", "pads", "eco"].includes(id) ? "" : "checked"}></label>`,
  );
poses.forEach((s, i) => {
  if (s) select("pose").add(new Option(s, String(i)));
});
views.forEach((s) => select("view").add(new Option(s)));
const renderer = new T.WebGLRenderer({
  canvas: document.querySelector("canvas")!,
  antialias: true,
  preserveDrawingBuffer: true,
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(32, 1, 0.009, 60),
  orbit = new OrbitControls(cam, renderer.domElement);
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
const gear = equipment(scene),
  inspect = indicators(scene);
const stool = new T.Group();
scene.add(stool);
function wood(w: number, h: number, d: number, x: number, y: number) {
  const o = new T.Mesh(
    new RoundedBoxGeometry(w, h, d, 2, 0.005),
    new T.MeshStandardMaterial({ color: 0xb08a62 }),
  );
  o.position.set(x, y, 0);
  o.castShadow = o.receiveShadow = true;
  stool.add(o);
}
wood(0.77, 0.047, 0.32, 0, bench.height - 0.0235);
for (const s of [-1, 1])
  wood(
    0.052,
    bench.height - 0.047,
    0.277,
    s * 0.315,
    (bench.height - 0.047) / 2,
  );
wood(0.59, 0.06, 0.04, 0, 0.174);
const white = new T.MeshStandardMaterial({ color: 0xe5daca }),
  wire = new T.MeshBasicMaterial({ wireframe: true, color: 0x25453e }),
  normal = new T.MeshNormalMaterial(),
  heat = new T.MeshBasicMaterial({ vertexColors: true });
const check = new T.DataTexture(
  new Uint8Array([
    42, 78, 80, 255, 213, 194, 167, 255, 213, 194, 167, 255, 42, 78, 80, 255,
  ]),
  2,
  2,
);
check.wrapS = check.wrapT = T.RepeatWrapping;
check.repeat.set(7, 7);
check.needsUpdate = true;
const checker = new T.MeshBasicMaterial({ map: check, side: T.DoubleSide });
const vest = training();
let r: Rig,
  meshes: T.SkinnedMesh[] = [],
  helper: T.SkeletonHelper,
  playing = false,
  t = 0,
  version = 0,
  loaded = "",
  state: ReturnType<typeof solve>,
  elapsed = 0;
function dispose(root: T.Object3D) {
  const resources = new Set<{ dispose(): void }>();
  root.traverse((o) => {
    if (
      o instanceof T.Mesh ||
      o instanceof T.Line ||
      o instanceof T.SkeletonHelper
    ) {
      resources.add(o.geometry);
      const m = o.userData.original ?? o.material;
      for (const mat of Array.isArray(m) ? m : [m]) {
        resources.add(mat);
        for (const a of Object.values(mat))
          if (a instanceof T.Texture) resources.add(a);
      }
      if (o instanceof T.SkinnedMesh) resources.add(o.skeleton);
    }
  });
  resources.forEach((o) => o.dispose());
  root.removeFromParent();
}
function style() {
  const mode = idx("mode"),
    dressed = $("model").value === "angler" && ![1, 2].includes(mode);
  const shirt = dressed && $("shirt").checked,
    pants = dressed && $("pants").checked,
    shoes = dressed && $("shoes").checked;
  const first = !orbit.enabled && idx("view") < 28;
  for (const m of meshes) {
    const n = m.name,
      head = /^(Crown|Ear|Neckline)/.test(n);
    m.visible = !(head && first);
    if (n === "TrainingShorts") {
      m.visible = !pants;
      if (mode <= 3) {
        m.material = m.userData.original;
        continue;
      }
    }
    if (/^Shirt/.test(n)) m.visible = shirt;
    if (/^Pants/.test(n)) m.visible = pants;
    if (/^Shoe/.test(n)) m.visible = shoes;
    if (shirt && ["Body", "Biceps", "Neckline"].includes(n)) m.visible = false;

    if (pants && ["Shorts", "Legs"].includes(n)) m.visible = false;
    if (shoes && n === "Feet") m.visible = false;
    if (mode !== 4 && m.userData.tint)
      m.geometry.setAttribute("color", m.userData.tint);
    if (mode === 4) {
      const g = m.geometry,
        a = g.attributes,
        colors = new Float32Array(a.position.count * 3);
      const j = m.skeleton.bones.findIndex((b) => b.name === $("joint").value);
      for (let i = 0; i < a.position.count; i++) {
        let w = 0;
        for (let k = 0; k < 4; k++)
          if (a.skinIndex.getComponent(i, k) === j)
            w += a.skinWeight.getComponent(i, k);
        new T.Color()
          .setHSL(0.64 * (1 - w), 0.86, 0.25 + 0.3 * w)
          .toArray(colors, i * 3);
      }
      if (!m.userData.weights) {
        m.userData.weights = new T.BufferAttribute(colors, 3);
      } else {
        m.userData.weights.array.set(colors);
        m.userData.weights.needsUpdate = true;
      }
      g.setAttribute("color", m.userData.weights);
    }
    m.material = [
      loaded === "angler" ? m.userData.original : white,
      white,
      ["Body", "Neckline", "Shorts", "Legs", "Biceps", "Study"].includes(n)
        ? vest
        : white,
      white,
      heat,
      wire,
      normal,
      checker,
    ][mode];
  }
  helper.visible = $("bones").checked;
}
async function loadModel() {
  const name = $("model").value;
  if (name === "legacy") {
    location.href =
      "/body-r3.html?pose=" +
      Math.min(10, idx("pose")) +
      "&view=" +
      Math.min(8, idx("view"));
    return;
  }
  const id = ++version,
    start = performance.now();
  const root = (
    await new GLTFLoader().loadAsync(
      "/art/figure/" + (name === "base" ? "angler" : name) + ".glb",
    )
  ).scene;
  if (id !== version) {
    dispose(root);
    return;
  }
  if (r) {
    dispose(r.root);
    dispose(helper);
  }
  loaded = name;
  r = skeleton(root);
  scene.add(root);
  helper = new T.SkeletonHelper(root);
  helper.renderOrder = 50;
  scene.add(helper);
  meshes = [];
  const shade = finish();
  root.traverse((m) => {
    if (m instanceof T.SkinnedMesh) {
      if (m.name.startsWith("Skin")) m.name = m.material.name;
      m.frustumCulled = false;
      m.castShadow = true;
      m.receiveShadow = true;
      shade(m);
      m.userData.tint = m.geometry.attributes.color;
      m.userData.original = m.material;
      meshes.push(m);
    }
  });
  select("joint").replaceChildren(
    ...Object.keys(r.bones).map((n) => new Option(n)),
  );
  $("joint").value = "UpperR";
  refresh();
  elapsed = performance.now() - start;
}
function viewport() {
  const pad = panel.hidden || width < 680 ? 0 : 285;
  const light = $("eco").checked;
  if (renderer.getPixelRatio() !== (light ? 0.72 : 1))
    renderer.setPixelRatio(light ? 0.72 : 1);
  renderer.shadowMap.enabled = !light;
  floor.visible = !light;
  renderer.setSize(width, innerHeight);
  cam.aspect = width / innerHeight;
  cam.clearViewOffset();
  if (pad && orbit.enabled)
    cam.setViewOffset(width, innerHeight, -pad / 2, 0, width, innerHeight);
  cam.updateProjectionMatrix();
}
function camera() {
  const v = idx("view"),
    s = $("side").value,
    sign = s === "L" ? 1 : -1;
  orbit.enabled = v < 28 && ![5, 6, 7, 14, 15, 18].includes(v);
  cam.near = r.study && !orbit.enabled ? 0.12 : 0.009;
  cam.fov =
    v === 18 && idx("pose") === 16
      ? 48
      : orbit.enabled
        ? 31
        : v === 18 && [8, 10].includes(idx("pose"))
          ? T.MathUtils.clamp(108 / Math.max(0.7, width / innerHeight), 72, 106)
          : 67;
  viewport();
  if (!orbit.enabled) return;
  const seated = state.sit > 0.9 && idx("pose") !== 12;
  const target = new V(
    0,
    seated ? 0.68 : 0.91,
    seated ? 0.12 : idx("pose") === 12 ? 0.19 : 0,
  );
  const distance =
    (seated ? 3.14 : 3.76) *
    Math.max(
      1,
      ((idx("pose") === 2 ? 1.02 : 0.52) * innerHeight) /
        Math.max(width - (panel.hidden ? 0 : 280), 220),
    );
  let direction = new V()
    .fromArray(
      [
        [0, 0, 1],
        [0, 0, -1],
        [-1, 0, 0],
        [1, 0, 0],
        [0, 1, 0.001],
        [],
        [],
        [],
        [-0.67, 0.22, 1],
      ][v] ?? [sign, 0.2, 0.8],
    )
    .setLength(distance);
  if (v >= 19) {
    const upper = v <= 21,
      legs = v >= 22 && v <= 24,
      side = (v - 19) % 3 === 1,
      top = v === 27,
      reach = idx("pose") === 1;
    const height = upper ? 0.912 : legs ? 1.195 : reach ? 1.36 : 1.21;
    target.set(
      0,
      upper ? 1.383 : legs ? 0.533 : top ? 1.25 : reach ? 1.22 : 1.262,
      upper
        ? 0.02
        : legs
          ? 0.038
          : top
            ? reach
              ? 0.26
              : 0.053
            : side
              ? reach
                ? 0.303
                : 0.14
              : 0.06,
    );
    cam.fov = top ? 27 : 14;
    cam.updateProjectionMatrix();
    const usable = width - (panel.hidden || width < 680 ? 0 : 285);
    direction
      .fromArray(
        top
          ? [0, 1, 0.38]
          : side
            ? [-1, 0, 0]
            : [0, 0, (v - 19) % 3 === 2 ? -1 : 1],
      )
      .setLength(
        ((height * 0.5) / Math.tan((cam.fov * Math.PI) / 360)) *
          Math.max(
            1,
            ((side && reach ? 0.65 : 0.58) * innerHeight) /
              Math.max(usable, 240),
          ),
      );
  } else if (v >= 9) {
    const { elbow, hand, q } = state.limbs[s];
    const a = r.pos("Upper" + s);
    target.copy(
      v === 9
        ? a
        : v === 10
          ? a.lerp(elbow, 0.5)
          : v === 11
            ? elbow
            : v === 13
              ? r.pos("Shin" + s)
              : hand.clone().add(new V(0, -0.083, 0).applyQuaternion(q)),
    );
    direction
      .set(sign, 0.24, 0.8)
      .setLength(v === 9 ? 1.12 : v === 10 ? 0.92 : v === 13 ? 0.79 : 0.63);
    if ([12, 16, 17].includes(v))
      direction
        .set(
          v === 17 ? 0 : sign * (v === 12 ? 1 : -1),
          0.2,
          v === 17 ? 1 : 0.32,
        )
        .applyQuaternion(q)
        .setLength(0.33);
  }
  // 搭膝和纸页接触时，直接从掌心正下方取景会钻入裤腿或桌板。
  if (
    v === 16 &&
    ([5, 11, 12, 20].includes(idx("pose")) || (idx("pose") === 9 && sign > 0))
  )
    direction.set(sign, 0.12, 0.82).setLength(0.36);
  if (v === 17 && idx("pose") === 16 && s === "L")
    direction.set(-0.34, 0.15, 1).setLength(0.42);
  orbit.target.copy(target);
  cam.position.copy(target).add(direction);
  orbit.update();
}
// 两次绘制使用同一帧的同一套关节矩阵，只替换上半身材质和可见分区。
const overheadCam = new T.PerspectiveCamera(9, 1, 0.1, 60);
overheadCam.up.set(1, 0, 0);
function overhead() {
  const pad = panel.hidden || width < 680 ? 0 : 285;
  const w = Math.floor((width - pad) / 2),
    h = innerHeight;
  const extent = Math.max(
    0.23,
    ...Object.values(state.limbs).map(({ hand }) => hand.z + 0.165),
  );
  const size = Math.max(0.565, extent + 0.24);
  const height = Math.max(0.83, (size * h) / w);
  const view = idx("view");
  overheadCam.aspect = w / h;
  overheadCam.up.set(1, 0, 0);
  overheadCam.position.set(
    0,
    1.57 + (height * 0.5) / Math.tan((9 * Math.PI) / 360),
    0.024 + (size - 0.565) * 0.5,
  );
  overheadCam.lookAt(0, 1.57, overheadCam.position.z);
  if (view !== 28) {
    overheadCam.up.set(0, 1, 0);
    const center = new V(0, 1.398, 0.01);
    const aim =
      view === 30
        ? new V(0, 1, -1)
        : view === 32
          ? new V(-1, 0, 0)
          : new V(0, 0, -1);
    const distance =
      (Math.max(0.885, (0.603 * h) / w) * 0.5) / Math.tan((Math.PI * 9) / 360);
    overheadCam.position.copy(center).add(aim.setLength(distance));
    overheadCam.lookAt(center);
  }
  overheadCam.updateProjectionMatrix();
  const saved = meshes.map((m) => [m.visible, m.material] as const);
  renderer.clear();
  renderer.setScissorTest(true);
  const quad = view === 33 || view === 34;
  const close = view === 34;
  const rows = quad ? 2 : 1;
  const watch = gear.band.visible;
  for (let row = 0; row < rows; row++) {
    const rowH = Math.floor(h / rows);
    if (quad) {
      const zoom = close ? 0.478 : 1.022;
      const center = new V(close ? 0.218 : 0, close ? 1.458 : 1.34, 0.018);
      const distance =
        (Math.max(zoom, ((close ? 0.78 : 1.81) * rowH) / w) * 0.5) /
        Math.tan((Math.PI * 9) / 360);
      overheadCam.aspect = w / rowH;
      overheadCam.position
        .copy(center)
        .add(new V(0, 0, row ? -distance : distance));
      overheadCam.lookAt(center);
      overheadCam.updateProjectionMatrix();
    }
    for (const right of [false, true]) {
      gear.band.visible = watch && (!quad || right);

      for (const [index, m] of meshes.entries()) {
        if (
          !right &&
          ["Pants", "PantsSeams", "Shorts", "TrainingShorts", "Legs"].includes(
            m.name,
          )
        ) {
          m.visible = !/^Pants/.test(m.name);
          m.material =
            m.name === "TrainingShorts" ? m.userData.original : white;
        } else if (right) {
          [m.visible, m.material] = saved[index];
        }
        if (/^Shirt/.test(m.name)) {
          m.visible = right;
          m.material = m.userData.original;
        }
        if (["Body", "Biceps", "Neckline"].includes(m.name)) m.visible = !right;
        if (/^(Body|Biceps|Neckline|Crown|Ear|Arms)/.test(m.name))
          m.material = white;
      }
      const x = pad + (right ? w : 0);
      const y = (rows - row - 1) * rowH;
      renderer.setViewport(x, y, w, rowH);
      renderer.setScissor(x, y, w - 1, rowH - (quad ? 1 : 0));
      renderer.render(scene, overheadCam);
    }
  }
  gear.band.visible = watch;
  meshes.forEach((m, i) => {
    [m.visible, m.material] = saved[i];
  });
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, width, h);
  $("stats").textContent = ["base", "angler"].includes(loaded)
    ? "同帧对照　左为白模，右为衬衣"
    : "请切换到 R4 或 R5 查看衬衣";
}
// 按第 10 张原图的分幅比例共用投影尺度，不随动作重新自动取景。
function shoulderStudy() {
  const pad = panel.hidden || width < 680 ? 0 : 285;
  const w = width - pad,
    h = innerHeight;
  const height = 0.867 * Math.max(1, (1.77 * h) / w);
  const camera = new T.PerspectiveCamera(4, 1, 0.1, 50);
  const distance = (height * 0.5) / Math.tan((2 * Math.PI) / 180);
  const cut = Math.round((w * 610) / 1672);
  const borders = [0, cut, w - cut, w];
  const mid = state.sit > 0.9 ? 0.993 : 1.398;
  renderer.clear();
  renderer.setScissorTest(true);
  for (let i = 0; i < 3; i++) {
    const x = pad + borders[i],
      span = borders[i + 1] - borders[i];
    camera.aspect = span / h;
    camera.position.set(
      i === 1 ? -distance : 0,
      mid,
      0.016 + (i === 0 ? distance : i === 1 ? 0 : -distance),
    );
    camera.lookAt(0, mid, 0.016);
    camera.updateProjectionMatrix();
    renderer.setViewport(x, 0, span, h);
    renderer.setScissor(x, 0, span - 1, h);
    renderer.render(scene, camera);
  }
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, width, h);
  $("stats").textContent = "肩颈同尺度　正面 / 侧面 / 背面";
}
const collarCam = new T.PerspectiveCamera(12, 1, 0.01, 12);
function collarStudy(index: number) {
  const pad = panel.hidden || width < 680 ? 0 : 285;
  const c = r.pos("Neck").add(new V(0, -0.021, 0.032));
  const d = new V().fromArray(
    [
      [0, 0, 1],
      [-1, 0, 0],
      [0, 0, -1],
      [-1, 0.26, 1],
      [0, 1, 0],
    ][index],
  );
  const cam = collarCam;
  cam.up.set(0, 1, 0);
  if (index === 4) cam.up.set(1, 0, 0);
  cam.aspect = (width - pad) / innerHeight;
  cam.position
    .copy(c)
    .add(
      d.setLength(
        Math.max(0.31, 0.335 / cam.aspect) / 2 / Math.tan(Math.PI / 30),
      ),
    );
  cam.lookAt(c);
  cam.updateProjectionMatrix();
  const heads = meshes.filter(
    (m) => index === 4 && m.visible && /^(Crown|Ear)/.test(m.name),
  );
  heads.forEach((m) => (m.visible = false));
  renderer.clear();
  renderer.setViewport(pad, 0, width - pad, innerHeight);
  renderer.render(scene, cam);
  heads.forEach((m) => (m.visible = true));
  renderer.setViewport(0, 0, width, innerHeight);
  $("stats").textContent =
    index === 4 ? "领圈检查 · 临时隐藏头顶与双耳" : "领口 · 跟随颈根";
}
function reachStudy() {
  const pad = panel.hidden || width < 680 ? 0 : 285;
  const side = idx("view") === 43;
  const span = side ? width - pad : Math.floor((width - pad) / 3),
    h = innerHeight;
  const camera = collarCam;
  const close = idx("view") === 41;
  const detail = idx("view") === 42;
  const ground = floor.visible;
  floor.visible = false;

  renderer.clear();
  renderer.setScissorTest(true);
  for (let i = side ? 1 : 0; i < (side ? 2 : 3); i++) {
    const center = new V(
      0,
      [1.242, 1.237, 1.28][i] + (loaded === "angler" ? 0.02 : 0),
      [0.06, 0.284, 0.252][i],
    );
    const dir = [new V(0, 0, 1), new V(-1, 0.069, 0.087), new V(0, 1, 0.11)][i];
    let height = [1.19, 1.214, 1.155][i] * Math.max(1, (0.593 * h) / span);
    // 局部特写检查同一侧的胸、腋、卷袖。整组机位与动作时间无关。
    if (close) center.set(i === 1 ? 0 : -0.172, 1.395, i === 0 ? 0.12 : 0.215);
    camera.fov = [12, 7.5, 23][i];
    if (detail) {
      // 同侧分别对准肘窝、手掌与前臂，避免另一只手遮挡轮廓。
      const e = r.pos("ForeR"),
        w = r.pos("HandR");
      center.copy(i === 1 ? w : e);
      if (i === 1) center.z += 0.021;
      if (i === 2) center.lerp(w, 0.59);
      dir.copy([new V(-1, 0, 0), new V(-1, 0.19, 0.18), new V(0, 1, 0.075)][i]);
      height = [0.62, 0.59, 0.56][i] * Math.max(1, (0.593 * h) / span);
      camera.fov = 9;
    }
    // 参考图侧栏的横、纵取景分别按背部至指尖和头顶至衣摆标定。
    // 机位 43 保留方形像素及严格侧轴，供独立检查真实长宽比。
    if (side) {
      dir.set(-1, 0, 0);
      height = Math.max(1.2, (0.86 * h) / span);
      camera.fov = 10;
    }
    camera.aspect = (span / h) * (i === 1 && !detail && !side ? 1.196 : 1);
    camera.up.set(0, 1, 0);
    camera.position
      .copy(center)
      .add(
        dir.setLength(
          (height * (close ? 0.62 : 1) * 0.5) /
            Math.tan((camera.fov * Math.PI) / 360),
        ),
      );
    camera.lookAt(center);
    camera.far = detail ? camera.position.distanceTo(center) + 0.165 : 12;
    camera.updateProjectionMatrix();
    const x = pad + span * (side ? 0 : i);
    renderer.setViewport(x, 0, span, h);
    renderer.setScissor(x, 0, span - 2, h);
    renderer.render(scene, camera);
  }
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, width, h);
  camera.fov = 12;
  camera.far = 12;
  floor.visible = ground;
  $("stats").textContent = side
    ? "严格侧视 · 等比例"
    : detail
      ? "肘窝 / 腕掌 / 前臂俯视"
      : "前伸 · 正面 / 侧面 / 俯视";
}

function draw() {
  if (idx("view") >= 40) return reachStudy();
  if (idx("view") >= 35) return collarStudy(idx("view") - 35);
  if (idx("view") === 29) return shoulderStudy();
  if ([28, 30, 31, 32, 33, 34].includes(idx("view"))) return overhead();
  if (!orbit.enabled) {
    const v = idx("view");
    cam.position.copy(r.pos("Eye"));
    const neck = r.pos("Neck");
    cam.position
      .sub(neck)
      .applyAxisAngle(new V(1, 0, 0), v === 18 ? 0.22 : 0.55)
      .add(neck);
    cam.rotation.set(
      v === 15
        ? -1.56
        : v === 18
          ? idx("pose") === 20
            ? -1.13
            : idx("pose") === 16
              ? -0.94
              : -0.8
          : v === 5
            ? -1.54
            : v === 14
              ? -1.3
              : -1,
      Math.PI + (v === 6 ? 0.65 : v === 7 ? -0.65 : 0),
      0,
      "YXZ",
    );
    if (v === 18 && idx("pose") === 16) {
      const { hand, elbow } = state.limbs.L;
      const eyeTarget = new V(0.025, 1.04, 0.46);
      const lock = T.MathUtils.smoothstep(state.check, 0.35, 1);
      cam.lookAt(eyeTarget.lerp(hand.clone().lerp(elbow, 0.165), lock));
      cam.fov = 65 - lock * 16;
      cam.updateProjectionMatrix();
    }
    if (v === 18 && [1, 13].includes(idx("pose"))) {
      const ahead = state.limbs.R.hand.clone();
      ahead.x = 0;
      ahead.z = Math.max(0.315, ahead.z);
      cam.lookAt(ahead);
    }
    if (v === 18 && [8, 10].includes(idx("pose")))
      cam.lookAt(0.079, 1.31, 0.35);
  }
  renderer.render(scene, cam);
  $("stats").textContent =
    renderer.info.render.triangles.toLocaleString() +
    " 面 · " +
    renderer.info.render.calls +
    " 次绘制";
}
function pose() {
  const start = performance.now();
  state = solve(
    r,
    {
      pose: idx("pose"),
      t,
      side: $("side").value,
      ik: $("ik").checked,
      correct: $("correct").checked,
      turn: +$("turn").value,
      bend: +$("bend").value,
      roll: +$("roll").value,
      pants:
        loaded === "angler" &&
        $("pants").checked &&
        ![1, 2].includes(idx("mode")),
      shoes:
        loaded === "angler" &&
        $("shoes").checked &&
        ![1, 2].includes(idx("mode")),
    },
    gear.prepare(idx("pose"), t),
  );
  inspect(
    r,
    state,
    $("proxy").checked,
    $("targets").checked,
    $("pads").checked,
  );
  gear.update(
    r,
    idx("pose"),
    t,
    state,
    $("props").checked && $("ik").checked,
    $("watch").checked &&
      (loaded === "angler" || idx("pose") === 16) &&
      ![1, 2].includes(idx("mode")),
  );
  for (const m of meshes)
    if (m.morphTargetInfluences && m.morphTargetDictionary) {
      for (const [name, i] of Object.entries(m.morphTargetDictionary)) {
        const s = name.slice(-1);
        m.morphTargetInfluences[i] =
          !$("correct").checked || !$("keys").checked
            ? 0
            : name === "Flex"
              ? Number([4, 14, 15].includes(idx("pose")))
              : name === "Check"
                ? state.check * state.check
                : name === "Raise45"
                  ? state.low
                  : name === "Raise120"
                    ? state.high
                    : name === "Raise"
                      ? state.raise
                      : name === "Grip"
                        ? Number(state.limbs.R.shape === 2)
                        : name.startsWith("Radial")
                          ? state.radial[s]
                          : name.startsWith("Reach")
                            ? (state.reach[s] ?? 0)
                            : name === "Seated"
                              ? state.sit
                              : r.delta["Upper" + s].angleTo(
                                  r.delta["Fore" + s],
                                ) / 2.2;
      }
    }
  stool.visible = $("props").checked && (state.sit > 0 || idx("pose") === 12);
  $("abduction").hidden = idx("pose") !== 2;
  $("abduction").value = String(state.angle);
  $("clock").textContent =
    t.toFixed(2) +
    " 秒" +
    (idx("pose") === 2 ? " · " + state.angle.toFixed(1) + "°" : "");
  $("seek").value = String(t);
  return performance.now() - start;
}
function seek(time: number) {
  t = T.MathUtils.clamp(time, 0, 6);
  pose();
  draw();
}
function refresh() {
  if (!r) return;
  pose();
  camera();
  style();
  lighting();
  draw();
}
function play(value: boolean) {
  playing = value;
  $("play").textContent = playing ? "暂停" : "播放";
}
let width = innerWidth;
const resize = reference((w) => {
  width = w;
  refresh();
});
const hide = (on: boolean) => {
  panel.hidden = on;
  $("open").hidden = !on;
  refresh();
};
$("hide").onclick = () => hide(true);
$("open").onclick = () => hide(false);
window.onkeydown = (e) => {
  if (e.key.toLowerCase() === "h") hide(!panel.hidden);
};
$("model").onchange = () => void loadModel();
$("abduction").oninput = () => {
  play(false);
  seek(2 + (3 / Math.PI) * Math.acos(1 - Number($("abduction").value) / 60));
};
$("seek").oninput = () => {
  play(false);
  seek(+$("seek").value);
};
$("prev").onclick = () => {
  play(false);
  seek(t - 1 / 60);
};
$("next").onclick = () => {
  play(false);
  seek(t + 1 / 60);
};
$("play").onclick = () => {
  if (t >= 6) seek(0);
  play(!playing);
};
$("reset").onclick = () => {
  $("turn").value = $("bend").value = $("roll").value = "0";
  refresh();
};
$("save").onclick = () =>
  localStorage.setItem(
    "figure.camera",
    JSON.stringify([cam.position.toArray(), orbit.target.toArray()]),
  );
$("load").onclick = () => {
  const data = localStorage.getItem("figure.camera");
  if (!data) return;
  const [a, b] = JSON.parse(data);
  select("view").selectedIndex = 8;
  refresh();
  cam.position.fromArray(a);
  orbit.target.fromArray(b);
  orbit.update();
  draw();
};
for (const id of [
  "pose",
  "view",
  "mode",
  "side",
  "light",
  "joint",
  "roll",
  "turn",
  "bend",
  ...Object.keys(toggles),
])
  $(id).oninput = () => {
    if (id === "pose") t = 0;
    if (id === "view" && idx("view") >= 40) {
      setPose(1);
      t = 0;
    }
    if (id === "view" && [33, 34].includes(idx("view"))) {
      setPose(2);
      t = 0;
    }
    if (id === "view" && idx(id) === 14 && ![5, 9, 11].includes(idx("pose")))
      setPose(5);
    if (id === "view" && idx(id) === 5 && [5, 9, 11].includes(idx("pose")))
      setPose(0);
    refresh();
  };
orbit.addEventListener("change", () => {
  if (r) draw();
});
window.onresize = resize;
let last = 0;
renderer.setAnimationLoop((now) => {
  if (playing && r) {
    let next =
      t + Math.min(0.08, (now - last) * 0.001) * Number($("speed").value);
    if (next >= 6) {
      if ($("loop").checked) next %= 6;
      else play(false);
    }
    seek(next);
  }
  last = now;
});
async function show(o: Record<string, any>) {
  play(false);
  for (const [key, value] of Object.entries(o)) {
    if (key === "pose") setPose(Number(value));
    else if (key === "t") t = value;
    else if (key === "hidden") hide(value);
    else if (typeof value === "boolean") $(key).checked = value;
    else if (typeof value === "number" && $(key).tagName === "SELECT")
      select(key).selectedIndex = value;
    else $(key).value = value;
  }
  if (loaded !== $("model").value) await loadModel();
  else refresh();
}
const params = new URLSearchParams(location.search);
if (params.get("model")) $("model").value = params.get("model")!;
setPose(Number(params.get("pose")));
select("view").selectedIndex = Number(params.get("view"));
t = T.MathUtils.clamp(Number(params.get("t")) || 0, 0, 6);
for (const id of ["light", "mode"]) {
  const i = Number(params.get(id));
  if (params.has(id) && select(id).options[i]) select(id).selectedIndex = i;
}
if (params.has("turn")) $("turn").value = params.get("turn")!;
if (params.has("angle")) {
  setPose(2);
  t =
    2 +
    (3 / Math.PI) *
      Math.acos(
        1 - T.MathUtils.clamp(Number(params.get("angle")) || 0, 0, 120) / 60,
      );
}
for (const id of ["ik", "correct", "keys"])
  if (params.has(id)) $(id).checked = params.get(id) !== "0";
if (params.has("eco")) $("eco").checked = true;
if (innerWidth < 650 || params.has("clean")) hide(true);
loadModel()
  .then(() =>
    Object.assign(window, {
      studio: {
        show,
        seek,
        advance: (time: number) => {
          t = time;
          return pose();
        },
        draw,
        pose,
        renderer,
        scene,
        cam,
        get r() {
          return r;
        },
        get state() {
          return state;
        },
        get elapsed() {
          return elapsed;
        },
        get meshes() {
          return meshes;
        },
      },
    }),
  )
  .catch((e) => {
    $("stats").textContent = String(e);
    console.error(e);
  });
window.addEventListener("pagehide", (e) => {
  if (e.persisted) return;
  renderer.setAnimationLoop(null);
  orbit.dispose();
  gear.dispose();
  dispose(scene);
  for (const m of [white, wire, normal, heat, vest, checker, check])
    m.dispose();
  sun.shadow.dispose();
  renderer.dispose();
});
