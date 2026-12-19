import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { deskLayout } from "../../plan";
import { lights } from "./lights";
import { reference } from "./reference";
import { joints } from "./joints";
import { indicators } from "./inspect";
import { rehearsal, actions, type Action } from "./session";
import { Assets } from "../../startup/resources";
import { disposeTree } from "../../character-core/assets";

const $ = (id: string) => document.getElementById(id) as HTMLInputElement;
const sel = (id: string) => document.getElementById(id) as HTMLSelectElement;
const query = new URLSearchParams(location.search);
const requested = query.get("life") as Action;
const mode = Object.hasOwn(actions, requested) ? requested : "seatWatch";
const role = query.get("model") === "tall" ? "tall" : "balanced";
const clay = query.get("mode") === "clay";
const pair = mode === "standWatch" || mode === "seatWatch";
const views = {
  quarter: "四分之三",
  front: "正面",
  back: "背面",
  left: "人物左侧",
  right: "人物右侧",
  top: "垂直俯视 · 前方朝上",
  quad: "看表四格 · 站姿与坐姿",
  dorsal: "手背与腕部",
  inside: "掌侧与指尖",
  high: "斜上方",
  eye: "第一人称",
  arm: "肩肘局部",
  watch: "表盘与左手",
  phone: "机身与握掌",
  paper: "页角与指腹",
  material: "25 · 成衣与白模俯视",
  optics: "真实眼点与游戏补偿",
  reading: "24 · 眼点与垂直俯视",
  support: "掌根与桌面",
  upperLeft: "左侧 · 肩肘与卷袖",
  wrist: "右腕与纸面",
};
type View = keyof typeof views;
const panel = document.querySelector("aside")!;
const canvas = document.querySelector("canvas")!;
const ui = new AbortController();
const opt = { signal: ui.signal };
const params = (key: string, value: string) => {
  query.set(key, value);
  query.delete("t");
  location.search = query.toString();
};
function controls() {
  $("dailyLink").innerHTML =
    '<a href="body-lab.html">← 全部历史姿态</a><b>生活动作</b>';
  const values = (name: string, v: Record<string, string>, value: string) => {
    const menu = sel(name);
    menu.innerHTML = "";
    for (const [id, label] of Object.entries(v))
      menu.add(new Option(label, id));
    menu.value = value;
    if (!menu.value) menu.selectedIndex = 0;
  };
  values("model", { balanced: "180 cm · 匀称", tall: "185 cm · 修长" }, role);
  values(
    "mode",
    { cloth: "亚麻成衣", clay: "人体白模" },
    clay ? "clay" : "cloth",
  );
  const book = /^(next|prev|read|pinch|cross|drop)$/.test(mode);
  values("view", views, query.get("view") ?? (book ? "reading" : "quarter"));
  if (!book)
    for (const v of ["reading", "optics", "support", "wrist", "upperLeft"])
      sel("view")
        .querySelector('option[value="' + v + '"]')!
        .remove();
  if (!pair) sel("view").querySelector('option[value="quad"]')!.remove();
  if (sel("view").value === "quad")
    $("stats").textContent = "站姿与坐姿装配中…";
  const pose = sel("pose");
  for (const [group, ids] of Object.entries({
    基础: ["idle", "relax", "reach", "abduct"],
    腕表: ["standWatch", "seatWatch", "rodWatch"],
    手机: ["standPhone", "seatPhone", "standTap", "seatTap", "lower"],
    手记: ["read", "next", "prev", "pinch", "cross", "drop"],
  })) {
    const section = document.createElement("optgroup");
    section.label = group;
    for (const id of ids) section.append(new Option(actions[id as Action], id));
    pose.append(section);
  }
  pose.value = mode;
  for (const name of ["model", "pose"])
    sel(name).onchange = () =>
      params(name === "pose" ? "life" : name, sel(name).value);
  $("checks").innerHTML = Object.entries({
    split: "同步分屏",
    bones: "骨架",
    axes: "关节与轴",
    targets: "IK 目标",
    pads: "接触点",
    path: "腕肘轨迹",
    proxy: "碰撞体",
  })
    .map(
      ([id, text]) =>
        "<label>" + text + '<input id="' + id + '" type="checkbox"></label>',
    )
    .join("");
  $("split").checked =
    query.get("split") !== "0" && sel("view").value !== "eye";

  $("seek").insertAdjacentHTML(
    "beforebegin",
    '<nav><select aria-label="关键阶段" id="stage"></select><button id="again">重置</button></nav><label id="distances">阅读距离<select id="cm"></select></label>',
  );
  values(
    "cm",
    { 22: "22 厘米", 28: "28 厘米", 32: "32 厘米" },
    query.get("cm") ?? "28",
  );
  $("distances").style.display = /Phone|Tap|lower/.test(mode) ? "" : "none";
  $("stats").textContent = "装配角色与道具…";
  document.querySelector("header b")!.textContent = "鱼来　/　生活动作";
  $("stage").style.flex = "2";
  $("clock").style.flex = "1.4";
  $("stats").style.whiteSpace = "pre-line";
}
controls();
const r = new T.WebGLRenderer({
  canvas,
  antialias: true,
  preserveDrawingBuffer: true,
});
r.shadowMap.enabled = true;
r.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(32, 1, 0.009, 60);
const { lighting, sun } = lights(scene, (id) => sel(id).selectedIndex);
lighting();
cam.layers.enable(2);
sun.shadow.camera.layers.enable(2);
const controls3 = new OrbitControls(cam, canvas);
const assets = new Assets();
async function main() {
  const run = await rehearsal(scene, r, role, mode, clay, assets);
  const { a, A, device, eye, setup, keys, duration, walk } = run;
  // 四格只多装配另一种姿态。每行在同一场景上连续绘制眼点和垂直投影。
  const overhead = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 8);
  overhead.layers.enable(2);
  overhead.rotation.x = -Math.PI / 2;
  function vertical(subject: typeof run, aspect: number) {
    const h = subject.setup
      ? Math.max(1.345, 1.11 / aspect) / 2
      : Math.max(subject.walk.seated ? 0.91 : 0.85, 0.69 / aspect) / 2;
    overhead.top = h;
    overhead.bottom = -h;
    overhead.left = -h * aspect;
    overhead.right = h * aspect;
    overhead.position.copy(subject.A.group.position);
    overhead.position.y += 3;
    overhead.position.z -= subject.walk.seated ? 0.282 : 0.258;
    if (subject.setup) overhead.position.z = 0.96;
    overhead.updateProjectionMatrix();
    return overhead;
  }
  async function partner() {
    const room = new T.Scene();
    const lamps = lights(room, (id) => sel(id).selectedIndex);
    const other = await rehearsal(
      room,
      r,
      role,
      walk.seated ? "standWatch" : "seatWatch",
      clay,
      new Assets(),
    );
    lamps.sun.shadow.camera.layers.enable(2);
    lamps.sun.target.position.copy(other.A.group.position).y += 0.9;
    room.add(lamps.sun.target);
    const markers = new T.Group();
    other.A.group.add(markers);
    const points = indicators(markers);
    const skeleton = new T.SkeletonHelper(other.a.root);
    room.add(skeleton);
    return { room, other, lamps, markers, points, skeleton };
  }
  const peer =
    pair && sel("view").value === "quad" ? await partner() : undefined;
  const V = T.Vector3,
    at = (name: string) => a.bones[name].getWorldPosition(new V());
  const debug = new T.Group();
  A.group.add(debug);
  const show = indicators(debug);
  const bones = new T.SkeletonHelper(a.root);
  bones.material instanceof T.Material && (bones.material.depthTest = false);
  bones.renderOrder = 90;
  scene.add(bones);
  const dot = new T.Mesh(
    new T.SphereGeometry(0.005, 12, 8),
    new T.MeshBasicMaterial({ color: 0xff5346, depthTest: false }),
  );
  dot.renderOrder = 102;
  scene.add(dot);
  const trails = new T.Group();
  scene.add(trails);
  const left = mode.endsWith("Watch") || mode.endsWith("Tap");
  const side = left ? "L" : "R";
  const origin = A.group.position.clone();
  sun.target.position.copy(origin).y += 0.9;
  scene.add(sun.target);
  let time = query.has("t")
    ? Math.min(duration, Math.max(0, Number(query.get("t")) || 0))
    : run.start;
  let playing = false,
    dirty = true,
    tracking = true,
    previous = 0,
    width = innerWidth;
  const seek = $("seek");
  seek.max = String(duration);
  for (const [t, label] of keys) sel("stage").add(new Option(label, String(t)));
  const editor = joints(
    run,
    () => time,
    () => play(false),
    jump,
    () => go(time),
  );
  function sample(t: number) {
    const label = editor.locked
      ? keys.reduce((v, k) => (t >= k[0] ? k[1] : v), keys[0][1])
      : run.sample(t);
    a.setOutfit(sel("mode").value === "clay" ? "clay" : "clothed");
    editor.apply();
    if (peer && sel("view").value === "quad") {
      peer.other.sample(t);
      peer.other.a.setOutfit(a.outfit);
      peer.skeleton.visible = $("bones").checked;
      peer.points(
        peer.other.a.rig,
        peer.other.a.state,
        $("proxy").checked,
        $("targets").checked,
        $("pads").checked,
      );
    }
    $("clock").textContent = t.toFixed(2) + " s";
    $("stage").value = String(keys.find((k) => k[1] === label)![0]);
    seek.value = String(t);
    bones.visible = $("bones").checked;
    show(
      a.rig,
      a.state,
      $("proxy").checked,
      $("targets").checked,
      $("pads").checked,
    );
    const obj =
      setup?.paper.corner ??
      (device
        ? device.screen.getWorldPosition(new V())
        : A.band.localToWorld(new V(0, 0, 0.029)));
    dot.visible = $("pads").checked;
    dot.position.copy(obj);
    if (device && mode.endsWith("Tap") && label === "指腹接触")
      dot.position.copy(
        device.root.localToWorld(A.phone!.target.clone().multiplyScalar(1000)),
      );
    const diff = Object.values(a.state.limbs).map(
      (l) => l.hand.distanceTo(l.goal) * 1000,
    );
    $("stats").textContent =
      (peer ? "上排站姿 · 下排坐姿\n左侧眼点 · 右侧垂直俯视\n" : "") +
      label +
      " · " +
      Math.round((t / duration) * 100) +
      "%  /  " +
      duration.toFixed(2) +
      " 秒\n左右腕误差　" +
      diff.map((n) => n.toFixed(2)).join(" / ") +
      " mm" +
      (setup
        ? "\n肘屈曲　" +
          ["L", "R"]
            .map((side) => {
              const elbow = at("Fore" + side);
              return (
                Math.round(
                  T.MathUtils.radToDeg(
                    elbow
                      .clone()
                      .sub(at("Upper" + side))
                      .angleTo(at("Hand" + side).sub(elbow)),
                  ),
                ) + "°"
              );
            })
            .join(" / ") +
          (Number($("seat").value) > deskLayout.reading * 100
            ? "\n试验距离 · 注意膝盖和抽屉"
            : "")
        : "\n眼点至物件　" +
          (eye.position.distanceTo(obj) * 100).toFixed(1) +
          " cm");
  }
  function track() {
    for (const line of [...trails.children]) disposeTree(line);
    if (!$("path").checked) return;
    const paths = [[], [], []] as T.Vector3[][];
    for (let i = 0; i <= 90; i++) {
      run.sample((duration * i) / 90);
      ["Fore", "Hand", "D23"].forEach((n, j) => paths[j].push(at(n + side)));
    }
    paths.forEach((v, i) =>
      trails.add(
        new T.Line(
          new T.BufferGeometry().setFromPoints(v),
          new T.LineBasicMaterial({ color: [0x996728, 0x057585, 0xd84832][i] }),
        ),
      ),
    );
  }
  function camera(view: View) {
    const seated = walk.seated;
    let target = origin
      .clone()
      .add(new V(0, seated ? 0.86 : 1.17, seated ? -0.24 : -0.04));
    let dir = new V(1, 0.31, -1.25),
      span = seated ? 1.48 : 1.64;
    if (view === "front") dir.set(0, 0.025, -1);
    if (view === "back") dir.set(0, 0.025, 1);
    if (view === "left") dir.set(-1, 0.02, 0);
    if (view === "right") dir.set(1, 0.02, 0);
    if (view === "high") {
      dir.set(0, 1, 0.73);
      span = 1.27;
    }
    if (view === "arm") {
      target = at("Fore" + side).lerp(at("Upper" + side), 0.38);
      dir.set(left ? -1 : 1, 0.28, -0.43);
      span = 0.68;
    }
    if (view === "watch") {
      target = A.band.localToWorld(new V(0, 0, 0.029)).lerp(at("D21L"), 0.28);
      dir.set(-0.34, 1, 0.48);
      span = 0.256;
    }
    if (view === "dorsal" || view === "inside") {
      const hand = at("HandL"),
        mid = at("D31L");
      target = hand.clone().lerp(mid, 0.37);
      const normal = new V(0, 0, 1).applyQuaternion(
        A.band.getWorldQuaternion(new T.Quaternion()),
      );
      dir = normal
        .multiplyScalar(view === "inside" ? -1 : 1)
        .addScaledVector(mid.sub(hand).normalize(), 0.36);
      span = 0.27;
    }
    if (view === "phone") {
      target = at("HandR");
      if (device?.root.visible)
        target.lerp(device.screen.getWorldPosition(new V()), 0.86);
      dir.set(-0.94, 0.43, 1);
      span = 0.221;
    }
    if (setup && (view === "right" || view === "left")) {
      target.set(1.9, 0.695, 0.965);
      dir.set(view === "right" ? 1 : -1, 0, 0);
      span = 1.485;
    }
    if (view === "upperLeft") {
      target = at("UpperL").add(new V(0, -0.135, -0.157));
      span = 0.556;
      dir.set(-1, 0, 0);
    }
    if (view === "support") {
      target = at("HandL").lerp(at("D23L"), 0.43);
      dir.set(-1, 0.28, 0.14);
      span = 0.185;
    }
    if (view === "wrist") {
      target = at("HandR");
      dir.set(1, 0.65, 0.35);
      span = 0.34;
    }
    if (view === "paper") {
      target = at("D23R");
      if (setup && time < 2.13 && time > 0.98)
        target.lerp(setup.paper.corner, 0.45);
      dir.set(-0.95, 0.48, 0.89);
      span = 0.17;
    }
    controls3.target.copy(target);
    cam.position
      .copy(target)
      .addScaledVector(
        dir.normalize(),
        (span * 1.745) / Math.min(1, cam.aspect),
      );
    cam.lookAt(target);
    controls3.update();
  }
  function render(which?: View | "split") {
    const view =
      which && which !== "split" ? which : (sel("view").value as View);
    if (view === "quad" && peer) {
      peer.lamps.lighting();
      const w = Math.floor(width / 2),
        h = Math.floor(Math.min(innerHeight / 2, w / 1.94));
      r.setScissorTest(false);
      r.setClearColor(0x182826);
      r.clear();
      r.setScissorTest(true);
      const row = (subject: typeof run, space: T.Scene) => {
        const y = Math.floor(innerHeight / 2) + (subject.walk.seated ? -h : 1);
        subject.eye.aspect = w / h;
        subject.eye.updateProjectionMatrix();
        subject.a.setVisibility(true, true);
        r.setViewport(0, y, w, h);
        r.setScissor(0, y, w, h);
        r.render(space, subject.eye);
        subject.a.setVisibility(true, false);
        r.setViewport(w + 1, y, w, h);
        r.setScissor(w + 1, y, w, h);
        r.render(space, vertical(subject, w / h));
      };
      row(run, scene);
      row(peer.other, peer.room);
      r.setScissorTest(false);
      dirty = false;
      return;
    }
    const dual = view === "reading" || view === "material" || view === "optics";
    const split =
      dual ||
      (which ? which === "split" : $("split").checked && view !== "eye");

    $("split").disabled = dual;
    const w = dual
        ? Math.min(innerHeight, Math.floor(width / 2))
        : split
          ? Math.floor(width / 2)
          : width,
      h = dual ? w : innerHeight;
    const padX = dual ? Math.floor((width - 2 * w) / 2) : 0,
      padY = dual ? Math.floor((innerHeight - h) / 2) : 0;
    if (dual) {
      r.setScissorTest(false);
      r.setClearColor(0x182826);
      r.clear();
    }
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    if (tracking || which) camera(view);
    r.setScissorTest(true);
    const draw = (c: T.Camera, x: number, y: number, b: number, d: number) => {
      r.setViewport(x + padX, y + padY, b, d);
      r.setScissor(x + padX, y + padY, b, d);
      a.setVisibility(true, c === eye || view === "optics");
      r.render(scene, c);
    };
    if (view === "material") {
      const outfit = a.outfit;
      const camera = vertical(run, w / h);
      a.setOutfit("clothed");
      draw(camera, 0, 0, w, h);
      a.setOutfit("clay");
      draw(camera, w, 0, w, h);
      a.setOutfit(outfit);
    } else if (view === "optics") {
      eye.aspect = w / h;
      A.projection();
      eye.updateProjectionMatrix();
      // 保持方向、焦距与视口一致，单独量出眼点平移产生的视差。
      const physical = eye.clone();
      physical.position.copy(a.eye());
      draw(physical, 0, 0, w, h);
      draw(eye, w, 0, w, h);
    } else {
      if (split || view === "eye") {
        const hh =
          split && view !== "reading"
            ? Math.min(h, setup ? w : Math.floor((w * 9) / 16))
            : h;
        if (hh !== h) {
          r.setScissor(0, 0, w, h);
          r.setClearColor(0x182826);
          r.clear();
        }
        eye.aspect = w / hh;
        if (setup) A.projection();
        eye.updateProjectionMatrix();
        draw(eye, 0, Math.floor((h - hh) / 2), w, hh);
      }
      if (split || view !== "eye")
        draw(
          view === "top" || view === "reading" ? vertical(run, w / h) : cam,
          split ? w : 0,
          0,
          w,
          h,
        );
    }
    a.setVisibility(true, false);
    r.setScissorTest(false);
    dirty = false;
  }
  function go(t: number, view?: View | "split") {
    if (!editor.locked) time = T.MathUtils.clamp(t, 0, duration);
    sample(time);
    render(view);
  }
  function play(value: boolean) {
    playing = value;
    previous = performance.now();
    $("play").textContent = value ? "暂停" : "播放";
  }
  function jump(t: number) {
    play(false);
    tracking = true;
    go(t);
  }
  function frame(now: number) {
    if (playing && !document.hidden) {
      const t =
        time +
        Math.min(0.1, (now - previous) / 1000) * Number($("speed").value);
      if (t >= duration && !$("loop").checked) play(false);
      go(t >= duration && $("loop").checked ? t % duration : t);
    } else if (dirty) render();
    previous = now;
  }
  function resize(w: number) {
    const left = panel.hidden ? 0 : Math.min(287, w * 0.4);
    width = Math.max(1, w - left);
    canvas.style.marginLeft = left + "px";
    r.setSize(width, innerHeight);
    tracking = true;
    dirty = true;
  }
  const layout = reference(resize);
  const hide = (v: boolean) => {
    panel.hidden = v;
    $("open").hidden = !v;
    layout();
  };
  $("hide").onclick = () => hide(true);
  $("open").onclick = () => hide(false);
  $("again").onclick = () => jump(0);
  $("prev").onclick = () => jump(time - 1 / 60);
  $("next").onclick = () => jump(time + 1 / 60);
  $("play").onclick = () => {
    if (time >= duration) time = 0;
    play(!playing);
  };
  seek.oninput = () => jump(Number(seek.value));
  $("stage").onchange = () => jump(+$("stage").value);
  if (setup) {
    $("seek").insertAdjacentHTML(
      "beforebegin",
      '<label style="white-space:nowrap">椅子前移<input id="seat" type="range" min="0" step="1"><output id="seatValue" style="min-width:50px;text-align:right"></output></label><nav><button id="baseSeat">恢复基线</button><button id="gameSeat">正式座距</button></nav>',
    );
    const slider = $("seat");
    slider.max = String(deskLayout.limit * 100);
    function change(cm: number) {
      slider.value = String(cm);
      $("seatValue").textContent = slider.value + " 厘米";
      A.setSeat(+slider.value);
      track();
      jump(time);
    }
    slider.oninput = () => change(+slider.value);
    $("baseSeat").onclick = () => change(0);
    $("gameSeat").onclick = () => change(deskLayout.reading * 100);
    change(Number(query.get("seat") ?? deskLayout.reading * 100));
  }
  const distance = () => A.phone?.setDistance(+$("cm").value / 100);
  distance();
  for (const id of [
    "view",
    "light",
    "bones",
    "axes",
    "mode",
    "targets",
    "pads",
    "path",
    "proxy",
    "split",
    "cm",
  ])
    $(id).onchange = () => {
      if (id === "view" && (peer || sel("view").value === "quad")) {
        query.set("view", sel("view").value);
        query.set("t", time.toString());
        location.search = query.toString();
        return;
      }
      if (id === "cm") distance();
      if (!editor.locked && (id === "path" || id === "cm")) track();
      if (id === "view" && $("view").value === "eye")
        $("split").checked = false;
      if (id === "split" && $("split").checked && $("view").value === "eye")
        $("view").value = "quarter";
      lighting();
      tracking = true;
      go(time);
    };
  controls3.addEventListener("start", () => (tracking = false));
  controls3.addEventListener("change", () => (dirty = true));
  window.addEventListener("resize", layout, opt);
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.code === "KeyH") hide(!panel.hidden);
      if (
        !editor.locked &&
        e.code === "Space" &&
        !(e.target instanceof HTMLButtonElement)
      ) {
        e.preventDefault();
        $("play").click();
      }
    },
    opt,
  );
  hide(query.has("hide"));
  go(time);
  r.setAnimationLoop(frame);
  function dispose() {
    ui.abort();
    r.setAnimationLoop(null);
    controls3.dispose();
    if (peer) {
      disposeTree(peer.markers);
      peer.other.dispose();
      peer.lamps.sun.shadow.dispose();
      disposeTree(peer.room);
    }
    disposeTree(editor.axes);
    disposeTree(debug);
    run.dispose();
    sun.shadow.dispose();
    disposeTree(scene);
    r.dispose();
  }
  window.addEventListener(
    "pagehide",
    (e) => {
      if (!e.persisted) dispose();
    },
    opt,
  );
  Object.assign(window, {
    daily: { ...run, r, scene, go, render, hide, dispose, editor },
  });
}
main().catch((e) => {
  $("stats").textContent = "装配失败　" + e.message;
  console.error(e);
});
