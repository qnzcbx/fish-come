import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  createInstance,
  cacheStats,
  type Character,
  type Clip,
  type Outfit,
} from "../../character-core";
import { angler, tall } from "../../characters/angler/profile";
const canvas = document.querySelector("canvas")!,
  renderer = new T.WebGLRenderer({ canvas, antialias: true });
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(31, 1, 0.009, 20);
scene.background = new T.Color(0xe7e6e2);
const controls = new OrbitControls(cam, canvas);
controls.target.set(0, 0.92, 0);
const key = new T.DirectionalLight(0xfff4e6, 2.15);
key.position.set(2, 4, 3);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 });
key.shadow.normalBias = 0.002;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const floor = new T.Mesh(
  new T.PlaneGeometry(60, 60),
  new T.ShadowMaterial({ opacity: 0.15 }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(key, floor, new T.HemisphereLight(0xfffaff, 0xe6ddd1, 1.78));
function resize() {
  cam.aspect = canvas.clientWidth / canvas.clientHeight;
  cam.position.set(0, 1.11, Math.max(3.85, 3.22 / cam.aspect));
  cam.updateProjectionMatrix();
  controls.update();
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
}
resize();
window.addEventListener("resize", resize);
const profiles = [angler, tall],
  actors: (Character | undefined)[] = [],
  pending: AbortController[] = [];
let stopped = false;
async function mount(i: number) {
  pending[i]?.abort();
  const req = (pending[i] = new AbortController());
  actors[i]?.dispose();
  actors[i] = undefined;
  try {
    const c = await createInstance(profiles[i], req.signal);
    if (stopped || req.signal.aborted) {
      c.dispose();
      return;
    }
    actors[i] = c;
    c.root.position.x = i ? 0.48 : -0.48;
    scene.add(c.root);
    return c;
  } catch (e) {
    if (!req.signal.aborted) throw e;
  }
}
const labels = {
  idle: "自然站立",
  reach: "双臂前伸",
  extend: "单臂前伸",
  wrist: "抬腕",
  abduct: "外展",
  flex: "深屈肘",
  rotate: "旋臂",
  transition: "坐下起身",
  sit: "坐姿",
};
async function setup(i: number) {
  const section = document.createElement("section");
  document.querySelector("footer")!.append(section);
  section.innerHTML =
    "<b>" +
    (i ? "02　修长体型 · 185 cm" : "01　基准体型 · 180 cm") +
    "</b><select aria-label='动作'></select><select aria-label='服装'><option value='clothed'>亚麻衬衣</option><option value='training'>训练服</option><option value='clay'>白模</option></select><br><button>看镜头</button><button>右手抓握</button><button>隐藏</button><button>销毁</button>";
  const [clip, outfit] = section.querySelectorAll("select");
  for (const [id, name] of Object.entries(labels))
    clip.add(new Option(name, id));
  clip.value = profiles[i].preferred;
  clip.onchange = () => actors[i]?.blendTo(clip.value as Clip);
  outfit.onchange = () => actors[i]?.setOutfit(outfit.value as Outfit);
  const [look, fist, hide, reset] = section.querySelectorAll("button");
  look.onclick = () =>
    actors[i]?.setGaze(
      look.classList.toggle("active") ? cam.position : undefined,
    );
  fist.onclick = () =>
    actors[i]?.setHandPose(
      "R",
      fist.classList.toggle("active") ? "grasp" : undefined,
    );
  hide.onclick = () => {
    const c = actors[i];
    if (c) {
      c.setVisibility(!c.root.visible);
      hide.textContent = c.root.visible ? "隐藏" : "显示";
    }
  };
  reset.onclick = async () => {
    if (actors[i]) {
      actors[i]!.dispose();
      actors[i] = undefined;
      reset.textContent = "重建";
      for (const el of [look, fist, hide, clip, outfit]) el.disabled = true;
    } else {
      reset.disabled = true;
      const c = await mount(i);
      c?.playAnimation(clip.value as Clip);
      c?.setOutfit(outfit.value as Outfit);
      for (const el of [look, fist, hide, clip, outfit, reset]) {
        el.disabled = false;
        el.classList.remove("active");
      }
      reset.textContent = "销毁";
      hide.textContent = "隐藏";
    }
  };
  await mount(i);
}
let prev = 0;
function frame(t: number) {
  const dt = (t - prev) / 1000;
  prev = t;
  actors.forEach((c) => c?.update(dt));
  renderer.render(scene, cam);
}
function dispose() {
  stopped = true;
  window.removeEventListener("resize", resize);
  renderer.setAnimationLoop(null);
  pending.forEach((c) => c.abort());
  actors.forEach((c) => c?.dispose());
  floor.geometry.dispose();
  floor.material.dispose();
  key.shadow.dispose();
  controls.dispose();
  renderer.dispose();
}
window.addEventListener("pagehide", (e) => {
  if (!e.persisted) dispose();
});
Promise.all(profiles.map((_, i) => setup(i))).then(() => {
  if (stopped) return;
  renderer.setAnimationLoop(frame);
  Object.assign(window, {
    preview: {
      actors,
      scene,
      cam,
      renderer,
      mount,
      cacheStats,
      frame,
      dispose,
    },
  });
});
