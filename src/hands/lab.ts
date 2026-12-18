import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { createArm, poses, limits, type Arm } from "./rig";
import { watch } from "./watch";
import type { ClothMode } from "./elbow";
import { sleeve } from "./sleeve";
import { phone } from "../phone/model";
import { hold, touch } from "../phone/hold";
import { screenInput } from "../phone/input";
import "./lab.css";
import { study, studies } from "../life/study";

const canvas = document.querySelector("canvas")!;
const el = (id: string) => document.getElementById(id)!;
const select = (id: string) => el(id) as HTMLSelectElement;
const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(32, 1, 0.001, 4);
const ctl = new OrbitControls(cam, canvas);
ctl.minDistance = 0.032;
ctl.maxDistance = 1.8;
const gen = new T.PMREMGenerator(renderer),
  room = new RoomEnvironment(),
  env = gen.fromScene(room);
scene.environment = env.texture;
scene.environmentIntensity = 0.34;
gen.dispose();
room.dispose();
const key = new T.DirectionalLight(),
  fill = new T.HemisphereLight(0xe9efff, 0xffdbc0, 0.68);
scene.add(key, fill);
const angles = [
  "手背",
  "掌心",
  "侧面",
  "前臂",
  "第一人称",
  "袖口",
  "表带",
  "表盘",
  "表背",
  "表冠",
  "手机正面",
  "机身背面",
  "机身侧面",
  "右手握持",
  "拇指点按",
  "左手辅助",
  "屏幕 UV",
  "取出收回",
  "手表换手机",
  "握持反面",
  ...studies,
];
let right = false,
  view = 0,
  playing = false,
  weight = false,
  debug = false,
  arm: Arm;
const angle = el("angle") as HTMLInputElement;
const time = el("time") as HTMLInputElement;
const add = (id: string, s: string) => select(id).add(new Option(s));
poses.forEach((s) => add("pose", s));
async function init() {
  const arms = await Promise.all([createArm(), createArm(true)]);
  arms.forEach(sleeve);
  const display = watch();
  const watches = arms.map((a) => {
    const w = watch();
    a.socket.add(w.root);
    return w;
  });
  const mobile = phone(watches[0].clock.now, () => {});
  const grip = hold(arms[0], mobile);
  const life = await study(scene, grip);
  let lifeView: number[] | undefined;
  const stand = new T.Group();
  stand.scale.setScalar(0.001);
  scene.add(stand, grip.held);
  const input = screenInput(
    mobile,
    cam,
    canvas,
    () => view === 16,
    (_, key) => mobile.ui.app.run(key),
    true,
  );
  let savedView = -1;
  function phoneView(t: number) {
    const show = view >= 10,
      alone = (view >= 10 && view <= 12) || view === 16,
      swap = view === 18 && t < 0.5;
    if (savedView !== view) {
      input.clear();
      if (view >= 10 && view !== 16 && mobile.ui.app.state.page !== "home")
        mobile.ui.app.run("home");
      mobile.ui.mark(254, 481, view === 16);
      if (alone) {
        stand.add(mobile.root);
        mobile.root.scale.x = 1;
      } else {
        grip.socket.add(mobile.root);
        mobile.root.scale.x = -1;
      }
      ctl.enableRotate = ctl.enableZoom = view !== 16;
      savedView = view;
    }
    stand.visible = alone;
    grip.held.visible = show && !alone && !swap;
    if (!show) return;
    display.root.visible = false;
    const assist = view === 15 && t > 0 && t < 1;
    arms[0].root.visible = assist || swap;
    arms[0].root.scale.x = 0.001;
    watches[0].root.visible = true;
    if (swap) arms[0].pose(8, 1 - 2 * t);
    else if (!alone && view < 20)
      grip.pose(
        view === 17 ? 1 - Math.abs(t * 2 - 1) : view === 18 ? 2 * t - 1 : 1,
        view === 14 ? touch(254, 481) : assist ? touch(93, 481) : undefined,
        t,
      );
  }
  display.root.scale.setScalar(0.001);
  scene.add(display.root);
  const helpers = arms.map((a) => {
    scene.add(a.root);
    const sk = new T.SkeletonHelper(a.upper);
    (sk.material as T.Material).depthTest = false;
    sk.renderOrder = 5;
    scene.add(sk);
    const axes = new T.AxesHelper(36);
    axes.material.depthTest = false;
    axes.renderOrder = 6;
    a.socket.add(axes);
    return {
      sk,
      axes,
      colors: a.skin.geometry.getAttribute("color").array.slice(),
      mat: a.skin.material,
    };
  });
  const heat = new T.MeshBasicMaterial({ vertexColors: true });
  const labels = [
    "前臂",
    "旋转 Ⅰ",
    "旋转 Ⅱ",
    "旋转 Ⅲ",
    "腕",
    "第二掌骨",
    "第三掌骨",
    "第四掌骨",
    "第五掌骨",
    ...["拇指", "食指", "中指", "无名指", "小指"].flatMap((s) =>
      [1, 2, 3].map((n) => s + " " + n),
    ),
    "上臂",
  ];
  arms[0].bones.forEach((b, i) => add("joint", labels[i] + " · " + b.name));
  select("joint").selectedIndex = 12;
  function inspect() {
    for (const [i, a] of arms.entries()) {
      const h = helpers[i];
      h.sk.visible = h.axes.visible = debug && arm === a && view < 7;
      (a.skin as T.Mesh).material = weight ? heat : h.mat;
      const g = a.skin.geometry;
      const color = g.getAttribute("color") as T.BufferAttribute;
      if (!weight) {
        color.copyArray(h.colors);
        color.needsUpdate = true;
        continue;
      }
      const idx = g.getAttribute("skinIndex"),
        w = g.getAttribute("skinWeight");
      for (let j = 0; j < idx.count; j++) {
        let value = 0;
        for (let m = 0; m < 4; m++)
          if (idx.getComponent(j, m) === select("joint").selectedIndex)
            value += w.getComponent(j, m);
        color.setXYZ(j, value, 0.08 + value * 0.42, 0.22 * (1 - value));
      }
      color.needsUpdate = true;
    }
  }
  function sampleLife(version: number) {
    return life.frame(
      view - 20,
      +time.value / 1000,
      debug,
      version,
      !!select("seat").selectedIndex,
      select("cloth").value as ClothMode,
      +(el("axial") as HTMLInputElement).value,
    );
  }
  function update() {
    arm = arms[select("asset").selectedIndex];
    const pose = select("pose").selectedIndex;
    display.root.visible = view >= 7;
    for (const a of arms) {
      a.root.visible = a === arm && view < 7;
      a.root.scale.x = right ? -0.001 : 0.001;
    }
    for (const w of watches) w.root.visible = !right && view >= 3;
    arm.pose(pose, +time.value / 1000);
    const b = select("joint").selectedIndex;
    if (b < 4) arm.bones[b].rotateX((+angle.value * Math.PI) / 180);
    else arm.bones[b].rotateY((+angle.value * Math.PI) / 180);
    if (view < 20) life.frame(-1, 0, false);
    phoneView(+time.value / 1000);
    el("living").hidden = view < 20;
    if (view >= 20) {
      el("bend").hidden = view !== 29;
      const version = select("version").selectedIndex;
      lifeView = sampleLife(version === 3 ? 0 : version);
      if (view === 29)
        el("sleeveAngle").textContent =
          "屈肘 " +
          Math.round(0.135 * +time.value) +
          "°　轴向 " +
          (el("axial") as HTMLInputElement).value +
          "°";
      el("second").textContent =
        view === 29 ? select("cloth").selectedOptions[0].text : "R2　精修";
    }
    el("jointLabel").textContent = "关节微调　" + angle.value + "°";
  }
  function camera() {
    const mode = view < 20 ? 0 : select("camera").selectedIndex;
    ctl.enabled = mode === 0;
    if (mode === 0) {
      ctl.update();
      return;
    }
    if (mode === 1) {
      cam.position.copy(life.eye);
      cam.quaternion.copy(life.rotation);
    } else {
      if (view === 29) {
        ctl.target.set(2.28, 1, 0.76);
        cam.position
          .set(
            ...((mode === 2 ? [0.34, 0.12, 0.27] : [0, 0.4, 0.18]) as [
              number,
              number,
              number,
            ]),
          )
          .add(ctl.target);
        cam.lookAt(ctl.target);
        return;
      }
      const x = view === 25 || view === 26 || view === 28 ? 2 : 2.29;
      ctl.target.set(x, 1.02, 0.805);
      cam.position
        .set(
          ...((mode === 2 ? [1.39, 0.17, 0.12] : [0, 1.53, 0.001]) as [
            number,
            number,
            number,
          ]),
        )
        .add(ctl.target);
      cam.lookAt(ctl.target);
    }
  }
  function frame(i = view, keep = false) {
    if (view >= 10 && i < 10) right = false;
    view = i;
    time.step = view >= 20 ? "any" : "1";
    direction = 1;
    light();
    if (view >= 10) {
      right = true;
      select("asset").selectedIndex = 0;
      select("pose").selectedIndex = 0;
      if (!keep)
        time.value = i >= 20 || [14, 15, 17].includes(i) ? "500" : "1000";
    }
    if (i === 4) select("pose").selectedIndex = 8;
    else if (select("pose").selectedIndex === 8)
      select("pose").selectedIndex = 0;
    update();
    inspect();
    const s = right && view < 7 ? -1 : 1;
    const flex = select("pose").selectedIndex === 3;
    const distance = flex ? 450 : 322;
    const [x, y, z, dx, dy, dz] =
      view >= 20
        ? lifeView!.map((x) => 1000 * x)
        : [
            [72, 0, -20, 0, 0, 295],
            [72, 0, -20, 0, 0, -296],
            [65, 0, -20, 0, -distance, 0],
            [-60, 0, 0, 0, -290, 540],
            [0, 0, -300, 0, 0, 300],
            [-105, 0, -3, 38, -126, 234],
            [-42, 0, 0, 85, -94, 100],
            [0, 0, 10, 0, 0, 157],
            [0, 0, 0, 44, 14, -161],
            [0, 0, 0, 126, 22, 85],
            [0, 0, 0, 0, 0, 322],
            [0, 0, 0, 25, 0, -330],
            [0, 0, 0, 310, 0, 68],
            [14, 0, -223, 0, 0, 327],
            [14, 0, -223, 0, 0, 303],
            [14, 0, -223, 0, 0, 351],
            [0, 0, 0, 56, 0, 335],
            [0, 0, -250, 0, 0, 250],
            [0, 0, -250, 0, 0, 250],
            [14, 0, -223, -62, -55, -428],
          ][i];
    cam.fov =
      (i >= 20 && select("camera").selectedIndex !== 0) ||
      i === 4 ||
      i === 17 ||
      i === 18
        ? 51
        : 32;
    cam.updateProjectionMatrix();
    ctl.target.set(x * s, y, z).multiplyScalar(0.001);
    cam.position
      .set(dx * s, dy, dz)
      .multiplyScalar(0.001)
      .add(ctl.target);
    ctl.update();
    el("left").classList.toggle("on", !right);
    el("right").classList.toggle("on", right);
    el("weight").classList.toggle("on", weight);
    el("bones").classList.toggle("on", debug);
    Array.from(el("angles").children).forEach((b, j) =>
      b.classList.toggle("on", j === i),
    );
  }
  angles.forEach((s, i) => {
    const b = document.createElement("button");
    b.textContent = s;
    b.onclick = () => frame(i);
    el("angles").append(b);
  });
  function light() {
    const i = select("light").selectedIndex;
    key.position.set(
      -2,
      3,
      (i === 1 ? -5 : 5) * ([11, 19].includes(view) ? -1 : 1),
    );
    key.color.set(i === 2 ? 0xffbc7e : 0xfff6e9);
    key.intensity = i === 1 ? 5 : 2.25;
    fill.intensity = i === 2 ? 0.26 : 0.68;
    if (i === 3) {
      fill.intensity = 0.14;
      key.intensity = 0.36;
      key.color.set(0x7999d8);
    }
    scene.environmentIntensity = i === 3 ? 0.09 : 0.34;
    document.querySelector("main")!.style.background = i === 3 ? "#182333" : "";
  }
  select("light").onchange = light;
  light();
  el("left").onclick = () => {
    right = false;
    if (view >= 10) view = 0;
    frame();
  };
  el("right").onclick = () => {
    right = true;
    if (view >= 10) view = 0;
    frame();
  };
  el("asset").onchange = () => frame(view >= 10 ? 0 : view);
  el("pose").onchange = () =>
    frame(select("pose").selectedIndex === 8 ? 4 : view >= 4 ? 0 : view);
  angle.oninput = update;
  el("joint").onchange = () => {
    const [min, max] = limits(select("joint").selectedIndex);
    angle.min = String(min);
    angle.max = String(max);
    angle.value = "0";
    update();
    weight = true;
    inspect();
    el("weight").classList.add("on");
  };
  el("weight").onclick = () => {
    weight = !weight;
    inspect();
    el("weight").classList.toggle("on", weight);
  };
  el("bones").onclick = () => {
    debug = !debug;
    if (view >= 20) update();
    el("legend").hidden = !debug;
    el("guides").classList.toggle("on", debug);
    inspect();
    el("bones").classList.toggle("on", debug);
  };
  el("guides").onclick = () => el("bones").click();
  for (const id of ["seat", "cloth", "axial"]) el(id).oninput = update;
  select("version").onchange = () => frame(view, true);
  select("camera").onchange = () => frame(view, true);
  for (const id of ["prior", "later"])
    el(id).onclick = () => {
      play(false);
      time.value = String(
        +time.value +
          ((id === "prior" ? -1 : 1) * 1000) / (60 * life.duration[view - 20]),
      );
      update();
    };
  let direction = 1;
  function play(on: boolean) {
    playing = on;
    el("play").textContent = on ? "暂停" : "播放";
  }
  el("play").onclick = () => {
    if (+time.value === 1000) {
      direction = 1;
      time.value = "0";
    }
    play(!playing);
  };
  time.oninput = () => {
    play(false);
    update();
  };
  function resize() {
    cam.aspect = canvas.clientWidth / canvas.clientHeight;
    cam.updateProjectionMatrix();
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  }
  const obs = new ResizeObserver(resize);
  obs.observe(canvas);
  resize();
  frame();
  let last = 0,
    count = 0;
  function tick(t: number) {
    if (playing) {
      const rate =
        view >= 20 ? +select("speed").value / life.duration[view - 20] : 0.82;
      const x = +time.value + direction * Math.min(100, t - last) * rate;
      time.value = String(x);
      if (x >= 1000 || x <= 0) {
        if (view >= 20) play(false);
        else direction *= -1;
      }
      update();
    }
    last = t;
    camera();
    if (view >= 10 && view < 20) {
      mobile.update(select("light").selectedIndex === 3);
      watches[0].clock.sync();
    } else if (view >= 7) display.clock.sync();
    else if (view >= 3 && !right) watches[arms.indexOf(arm)].clock.sync();
    const split = view >= 20 && select("version").selectedIndex === 3;
    el("comparison").hidden = !split;
    if (split) {
      // 两个视口使用相同进度和同一套网格，先画基线，再恢复当前动作。
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      renderer.clear();
      renderer.setScissorTest(true);
      for (const side of [0, 1]) {
        const origin = sampleLife(1 - side)!;
        camera();
        const delta = new T.Vector3();
        if (!select("camera").selectedIndex) {
          delta.fromArray(origin).sub(new T.Vector3().fromArray(lifeView!));
          cam.position.add(delta);
        }
        renderer.setViewport((side * w) / 2, h / 4, w / 2, h / 2);
        renderer.setScissor((side * w) / 2, h / 4, w / 2, h / 2);
        renderer.render(scene, cam);
        cam.position.sub(delta);
      }
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, w, h);
    } else renderer.render(scene, cam);
    const r = renderer.info;
    const info =
      r.render.triangles.toLocaleString() +
      " 面　" +
      (view >= 10
        ? (grip.held.visible ? 25 : 0) + (arms[0].root.visible ? 25 : 0)
        : view >= 7
          ? 0
          : arm.bones.length) +
      " 骨　" +
      r.render.calls +
      " 次绘制　" +
      (view >= 20
        ? Math.round(life.p.drink.state.cup) + " ml"
        : view >= 10
          ? "680×1440"
          : view < 7 && (right || view < 3) && arm === arms[0]
            ? "128²"
            : "1024² + 128²") +
      (view >= 20 ? "" : " 纹理");
    if (el("info").textContent !== info) el("info").textContent = info;
    canvas.dataset.frame = String(++count);
  }
  renderer.setAnimationLoop(tick);
  if (import.meta.env.DEV)
    Object.assign(window, {
      lab: {
        arms,
        scene,
        cam,
        renderer,
        ctl,
        frame,
        display,
        mobile,
        life,
        grip,
        watches,
        get arm() {
          return arm;
        },
      },
    });
  window.addEventListener("pagehide", (e) => {
    if (e.persisted) return;
    renderer.setAnimationLoop(null);
    input.dispose();
    life.dispose();
    grip.clothFit?.dispose();
    grip.hand.skeleton.dispose();
    obs.disconnect();
    ctl.dispose();
    for (const h of helpers) {
      h.sk.dispose();
      h.axes.dispose();
      h.mat.map?.dispose();
      h.mat.bumpMap?.dispose();
      h.mat.dispose();
    }
    for (const a of arms) a.skeleton.dispose();
    scene.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        for (const m of [o.material].flat()) {
          for (const tex of Object.values(m))
            if (tex instanceof T.Texture) tex.dispose();
          m.dispose();
        }
      }
    });
    heat.dispose();
    env.dispose();
    renderer.dispose();
  });
}
init().catch((e) => {
  el("info").textContent = String(e);
  console.error(e);
});
