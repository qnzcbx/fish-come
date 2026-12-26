import { createRenderer } from "./renderer.js";

const $ = (q) => document.querySelector(q),
  all = (q) => [...document.querySelectorAll(q)];
const limit = (x, low, high) => Math.max(low, Math.min(high, x));

const stage = $("#stage"),
  canvas = $("canvas");
const query = new URLSearchParams(location.search);
const views = [
  [0, "正面"],
  [30, "左 30°"],
  [45, "左 45°"],
  [90, "左侧"],
  [135, "左后"],
  [180, "正背"],
  [-135, "右后"],
  [-90, "右侧"],
  [-45, "右 45°"],
  [-30, "右 30°"],
];
const bodies = ["K0", "K2"],
  heads = ["A", "C"];
const state = {
  tab: "grid",
  body: "all",
  head: "all",
  mode: "pair",
  focus: "body",
  lens: 0,
  yaw: 0,
  skin: true,
  hair: true,
  side: 1,
  pitch: 0,
  x: 0,
  y: 0,
  zoom: 1,
  wire: false,
  band: false,
};
let generation = 0,
  renderer,
  timer = 0,
  settle = 0;
let priorAssembly = null;
let prior = { body: "all", head: "all" };
const grid = () => state.tab !== "source";
const photo = () => state.tab === "photo";
let previousPick = null;
const photoPath = (key) => "renders/" + key + "-" + state.focus + ".jpg";
const single = () => state.head !== "all" && state.body !== "all";
const framing = {
  body: [[0, 0.944, 0.025], 2.02, 0.675],
  bust: [[0, 1.391, 0.03], 1.086, 0.648],
  face: [[0, 1.723, 0.041], 0.372, 0.29],
  neck: [[0, 1.593, 0.018], 0.243, 0.333],
  hands: [[0.247, 0.848, 0.041], 0.302, 0.237],
  feet: [[0.142, 0.101, 0.071], 0.301, 0.375],
};
const shots = ["body", "bust", "face", "hands", "feet"];
const limb = () => ["hands", "feet"].includes(state.focus);
function selected() {
  if (grid()) {
    const result = [];
    for (const b of bodies)
      for (const h of heads)
        if ((b === state.body || state.body === "all") && (h === state.head || state.head === "all"))
          result.push(b + "-" + h);
    return result;
  }
  const key = state.body + "-" + state.head;
  return [key + "-original", key].filter(
    (_, i) => state.mode === "pair" || (state.mode === "original" ? i === 0 : i === 1),
  );
}
function press(key, value) {
  for (const b of all("[data-" + key + "]"))
    b.setAttribute("aria-pressed", String(b.dataset[key] === String(value)));
}
function notice(text = "") {
  $("#message").hidden = !text;
  $("#message").textContent = text;
}
function sync() {
  for (const k of ["tab", "body", "head", "focus", "lens", "mode", "skin", "side"]) press(k, state[k]);
  for (const el of all("[data-body=all],[data-head=all]")) el.hidden = !grid();
  $("#match").hidden = grid();
  $("#hair").hidden = $("#surface").hidden = !grid() || photo();
  for (const node of all(".shot,#wire,#views,#angle,#cameraOptions,#gestures,#gestures+p"))
    node.hidden = photo();
  for (const node of all("#photoShots,#photoLabel,#photoBar")) node.hidden = !photo();
  for (const b of all("[data-photo-shot]"))
    b.setAttribute("aria-pressed", String(state.focus === b.dataset.photoShot));
  canvas.hidden = photo();
  stage.classList.toggle("photos", photo());
  $("#side").hidden = !limb();
  for (const b of all("[data-side]"))
    b.textContent = (b.dataset.side === "1" ? "左" : "右") + (state.focus === "feet" ? "脚" : "手");
  if (!grid()) {
    const n = window.abcProtected[state.body + "-" + state.head];
    $("#verified").textContent =
      n.toLocaleString("zh-CN") + " 个保形顶点与原头逐点重合。原头文件保留存档坐标。";
  } else $("#verified").textContent = "A 和 C 共用发型与灯光。原头对照可检查无发白模。";
  $("#projection").textContent = state.lens ? "透视" : "等比例";
  for (const k of ["wire", "hair", "band"]) $("#" + k).setAttribute("aria-pressed", String(state[k]));
  $("#bandNote").textContent = state.band
    ? "琥珀色标出装配后的颈部过渡带。"
    : "开启后用琥珀色标出颈部过渡范围。";
  $("#hint").textContent = photo()
    ? "点击编号放大单组　拖动平移　滚轮缩放"
    : grid()
      ? "实时 3D　拖动旋转　滚轮缩放　右键平移"
      : "空格切换原头与装配";
  if (photo())
    $("#verified").textContent =
      "此页显示 Blender Cycles 渲染的静帧。点编号切换单组，滚轮或双指同步放大，拖动平移。点原图可查看完整文件。可旋转模型见「人物对照」。";
}
function frame(key) {
  const section = document.createElement("article"),
    source = key.endsWith("-original"),
    short = key.slice(0, 4);
  section.dataset[photo() ? "photo" : "model"] = key;
  section.className = "frame";
  const title = document.createElement(grid() ? "button" : "div");
  title.className = "key";
  const label = document.createElement("strong");
  label.textContent = short;
  title.append(label);
  if (grid()) {
    title.innerHTML +=
      '<svg aria-hidden="true"><use href="#' + (single() ? "undo" : "expand") + '"/></svg>';
    title.title = single() ? "回到对照" : "放大 " + key;
    title.onclick = () => {
      if (photo()) resetZoom();
      if (single()) Object.assign(state, prior);
      else {
        prior = { body: state.body, head: state.head };
        [state.body, state.head] = short.split("-");
      }
      switchLayout();
    };
  } else title.append(source ? "07 原头" : "装配");
  section.append(title);
  const link = document.createElement("a");
  if (photo()) {
    const img = new Image();
    img.alt = short + (state.focus === "face" ? " 面部" : " 全身") + "精渲";
    img.draggable = false;
    img.onload = () => {
      if (img.isConnected) paint();
    };
    img.onerror = () => {
      if (img.isConnected) {
        section.classList.add("missing");
        section.append("未找到 " + photoPath(key));
      }
    };
    img.src = photoPath(key);
    link.href = photoPath(key);
    link.target = "_blank";
    link.rel = "noopener";
    link.title = "查看 " + short + " 原始大图";
    link.textContent = "原图 ↗";
    section.append(img, link);
    $("#frames").append(section);
    return;
  }
  const file = (source ? "07-" + state.head : short) + ".glb";
  link.href = (source ? "originals/" : "webdata/") + file;
  link.download = file;
  link.innerHTML = '<svg aria-hidden="true"><use href="#download"/></svg>GLB';
  link.title = source ? "下载原始坐标下的独立头 " + state.head : "下载 " + short + " 的全身模型";
  section.append(link);
  $("#frames").append(section);
}
async function switchLayout() {
  const id = ++generation;
  $("#frames").replaceChildren();
  const keys = selected();
  keys.forEach(frame);
  sync();
  if (photo()) {
    notice();
    canvas.dataset.current = "";
    paint();
    return;
  }
  try {
    renderer ??= createRenderer(canvas);
    notice("读取本地网格…");
    await Promise.all(keys.map((k) => renderer.load(k)));
    if (id !== generation) return;
    notice();
    canvas.dataset.current = keys.join();
    paint();
  } catch (e) {
    if (id !== generation) return;
    console.error(e);
    notice("三维预览未能加载，请检查 WebGL 2 与本地文件，仍可打开图板。");
  }
}
function layout() {
  const { width: w, height: h } = stage.getBoundingClientRect();
  const n = selected().length;
  const portrait = w / h < 0.9;
  let cols =
    n === 4
      ? state.focus === "body" && (w / h >= 1.2 || innerWidth >= 940)
        ? 4
        : 2
      : n === 2 && portrait && state.focus !== "body"
        ? 1
        : n;
  const rows = n / cols;
  const frames = $("#frames");
  frames.style.gridTemplateColumns = "repeat(" + cols + ",1fr)";
  frames.style.gridTemplateRows = "repeat(" + rows + ",1fr)";
  const [point, viewH, viewW] = framing[state.focus];
  const center = limb() ? [point[0] * state.side, point[1], point[2]] : point;
  const aspect = (w * rows) / Math.max(1, h * cols);
  const ratio = state.lens === 50 ? 1.09 : state.lens === 85 ? 1.04 : 1;
  let span = Math.max(viewH, viewW / Math.max(0.05, aspect)) * ratio;
  if (!grid() && n === 1) {
    const pairCols = portrait ? 1 : 2,
      pairRows = 2 / pairCols;
    span = Math.max(viewH, viewW / Math.max(0.05, (w * pairRows) / (h * pairCols))) * ratio * pairRows;
  }
  const yaw = (state.yaw * Math.PI) / 180,
    pitch = (state.pitch * Math.PI) / 180,
    cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch);
  const rotation = [
    [cy, 0, -sy],
    [-sp * sy, cp, -sp * cy],
    [cp * sy, sp, cp * cy],
  ];
  return { cols, rows, rotation, center, span };
}
function imageScale(img) {
  if (!img || !img.naturalWidth) return 1;
  const pane = img.parentElement;
  return Math.min(pane.clientWidth / img.naturalWidth, pane.clientHeight / img.naturalHeight);
}
function drawPhotos() {
  const images = all("[data-photo] img");
  const first = images.find((i) => i.naturalWidth);
  if (!first) return;
  const h = first.parentElement.clientHeight;
  const fit = imageScale(first),
    scale = fit * state.zoom;
  const w = first.parentElement.clientWidth;
  const cropX = Math.max(0, (first.naturalWidth * scale - w) * 0.5);
  const cropY = Math.max(0, (first.naturalHeight * scale - h) * 0.5);
  state.x = limit(state.x, -cropX / h, cropX / h);
  state.y = limit(state.y, -cropY / h, cropY / h);
  for (const img of images) {
    if (!img.naturalWidth) continue;
    const s = imageScale(img) * state.zoom;
    img.style.width = img.naturalWidth * s + "px";
    img.style.height = img.naturalHeight * s + "px";
    img.style.transform = "translate(-50%,-50%) translate(" + state.x * h + "px," + state.y * h + "px)";
  }
  $("#size").textContent = first.naturalWidth + " × " + first.naturalHeight;
  $("#actual").setAttribute("aria-pressed", String(Math.abs(scale - 1) < 0.001));
}
function paint() {
  if (!timer) timer = requestAnimationFrame(draw);
}
function draw(_time, still = false) {
  timer = 0;
  clearTimeout(settle);
  if (!stage.clientHeight) return;
  const view = layout();
  $("#angle").textContent = Math.round(state.yaw) + "° / " + Math.round(state.pitch) + "°";
  $("#scale").textContent = Math.round(state.zoom * 100) + "%";
  if (photo()) {
    drawPhotos();
    return;
  }
  press("angle", angleIndex());
  if (renderer) {
    renderer.render(state, view, all("[data-model]"), still);
    if (!still) settle = setTimeout(() => draw(0, true), 90);
  }
}
function angleIndex() {
  if (Math.abs(state.pitch) > 0.5) return -1;
  return views.findIndex(([a]) => Math.abs(a - state.yaw) < 0.51);
}
function turn(yaw, pitch) {
  state.yaw = ((yaw + 540) % 360) - 180;
  if (state.yaw === -180) state.yaw = 180;
  state.pitch = limit(pitch, -89, 89);
  paint();
}
function resetZoom() {
  Object.assign(state, { x: 0, y: 0, zoom: 1 });
}
function reset() {
  resetZoom();
  turn(0, 0);
}
function changeTab(tab, shot = "face") {
  if (tab === state.tab) return;
  if (photo() && previousPick) prior = previousPick;
  if (state.tab !== "grid" && priorAssembly) Object.assign(state, priorAssembly);
  if (tab !== "grid") priorAssembly = { ...state };
  if (tab === "photo") {
    previousPick = prior;
    prior = { body: "all", head: "all" };
    state.head = "all";
    state.body = "all";
    state.focus = shot;
    resetZoom();
  } else if (tab === "source") {
    if (state.body === "all") state.body = "K0";
    if (state.head === "all") state.head = "A";
    state.focus = "face";
    state.mode = "pair";
    state.skin = state.hair = false;
    state.band = state.wire = false;
    state.lens = 0;
    resetZoom();
  }
  state.tab = tab;
  switchLayout();
}
function focusOn(focus) {
  if (photo()) {
    if (["face", "body"].includes(focus)) {
      state.focus = focus;
      resetZoom();
      switchLayout();
    }
    return;
  }
  if (!grid() && !["neck", "face", "bust"].includes(focus)) changeTab("grid");
  state.focus = focus;
  resetZoom();
  state.pitch = 0;
  if (limb()) state.yaw = 0;
  if ($("#tools").open) $("#tools").close();
  sync();
  paint();
}
function step(d) {
  const i = angleIndex();
  const index = i < 0 ? (d > 0 ? 0 : views.length - 1) : (i + d + views.length) % views.length;
  turn(views[index][0], 0);
}
function zoom(factor, e) {
  const rect = e?.target.closest(".frame")?.getBoundingClientRect();
  const x = rect ? (e.clientX - rect.left - rect.width / 2) / rect.height : 0;
  const y = rect ? (e.clientY - rect.top - rect.height / 2) / rect.height : 0;
  const ratio = limit(state.zoom * factor, photo() ? 1 : 0.35, 18) / state.zoom;
  state.x = x + (state.x - x) * ratio;
  state.y = y + (state.y - y) * ratio;
  state.zoom *= ratio;
  paint();
}
const pointers = new Map();
let pan = false;
function touchFrame() {
  const [a, b] = [...pointers.values()];
  return {
    x: (a.x + b.x) * 0.5,
    y: (a.y + b.y) * 0.5,
    distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
  };
}
stage.oncontextmenu = (e) => {
  if (!e.target.closest("a")) e.preventDefault();
};
stage.onpointerdown = (e) => {
  if (e.target.closest("a,button") || pointers.size >= 2) return;
  if (!pointers.size) pan = photo() || e.button !== 0 || e.shiftKey;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  stage.setPointerCapture(e.pointerId);
};
stage.onpointermove = (e) => {
  const point = pointers.get(e.pointerId);
  if (!point) return;
  const pair = pointers.size === 2;
  const old = pair ? touchFrame() : { ...point };
  point.x = e.clientX;
  point.y = e.clientY;
  const now = pair ? touchFrame() : point;
  const dx = now.x - old.x,
    dy = now.y - old.y;
  if (pair || pan) {
    if (pair) {
      const frame = all(".frame").find((el) => {
        const r = el.getBoundingClientRect();
        return old.x >= r.left && old.x <= r.right && old.y >= r.top && old.y <= r.bottom;
      });
      zoom(now.distance / old.distance, frame ? { target: frame, clientX: old.x, clientY: old.y } : null);
    }
    state.x += dx / $(".frame").clientHeight;
    state.y += dy / $(".frame").clientHeight;
    paint();
  } else turn(state.yaw - dx * 0.34, state.pitch + dy * 0.29);
};
stage.onpointerup =
  stage.onpointercancel =
  stage.onlostpointercapture =
    (e) => pointers.delete(e.pointerId);
stage.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    zoom(Math.exp(-limit(e.deltaY, -350, 350) * 0.0015), e);
  },
  { passive: false },
);
stage.ondblclick = (e) => {
  if (!e.target.closest("a,button")) reset();
};
$("#actual").onclick = () => {
  const first = $("[data-photo] img");
  if (!first?.naturalWidth) return;
  const actual = 1 / imageScale(first);
  const toggle = Math.abs(state.zoom - actual) < 0.001;
  resetZoom();
  if (!toggle) state.zoom = actual;
  paint();
};
$("#plus").onclick = () => zoom(1.25);
$("#minus").onclick = () => zoom(0.8);
$("#reset").onclick = reset;
$("#wire").onclick = () => {
  state.wire = !state.wire;
  sync();
  paint();
};
$("#full").onclick = () =>
  document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
$("#openTools").onclick = () => $("#tools").showModal();
$("#closeTools").onclick = () => $("#tools").close();
$("#tools").onclick = (e) => {
  const r = e.target.getBoundingClientRect();
  if (
    e.target === $("#tools") &&
    (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
  )
    $("#tools").close();
};
$("#hair").onclick = () => {
  if (grid()) {
    state.hair = !state.hair;
    sync();
    paint();
  }
};
$("#band").onclick = () => {
  state.band = !state.band;
  sync();
  paint();
};
function bind(key, fn) {
  for (const b of all("[data-" + key + "]")) b.onclick = () => fn(b.dataset[key]);
}
bind("tab", changeTab);
for (const b of all("[data-photo-shot]")) b.onclick = () => focusOn(b.dataset.photoShot);
for (const key of ["body", "head", "mode"])
  bind(key, (value) => {
    if (grid() && !single()) prior = { body: state.body, head: state.head };
    if (photo()) resetZoom();
    state[key] = value;
    switchLayout();
  });
bind("focus", focusOn);
bind("skin", (value) => {
  if (grid()) {
    state.skin = value === "true";
    sync();
    paint();
  }
});
bind("side", (value) => {
  state.side = Number(value);
  resetZoom();
  sync();
  paint();
});
bind("lens", (n) => {
  state.lens = +n;
  sync();
  paint();
});
views.forEach((v, i) => {
  const button = document.createElement("button");
  button.dataset.angle = i;
  button.textContent = v[1];
  button.onclick = () => turn(v[0], 0);
  $("#views").append(button);
});
document.onkeydown = (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || $("#tools").open) return;
  const k = e.key.toLowerCase();
  if (photo() && ["w", "h", "t", "arrowleft", "arrowright"].includes(k)) return;
  if (k === "w") $("#wire").click();
  if (k === "t") $("#band").click();
  if (k === "f") $("#full").click();
  if (k === "r") reset();
  if (k === "h") $("#hair").click();
  if (/^[1-5]$/.test(k)) focusOn(shots[Number(k) - 1]);
  if (k === "arrowleft" || k === "arrowright") {
    e.preventDefault();
    const dx = k === "arrowleft" ? -1 : 1;
    if (e.shiftKey) turn(state.yaw + dx, state.pitch);
    else step(dx);
  }
  if (k === " " && !grid()) {
    e.preventDefault();
    if (!e.repeat) {
      state.mode = state.mode === "original" ? "assembled" : "original";
      switchLayout();
    }
  }
  if (grid() && k === "0") {
    state.body = state.head = "all";
    switchLayout();
  }
  if (heads.includes(k.toUpperCase())) {
    state.head = k.toUpperCase();
    switchLayout();
  }
};
const observer = new ResizeObserver(paint);
observer.observe(stage);
window.addEventListener("pagehide", (e) => {
  if (!e.persisted) {
    observer.disconnect();
    renderer?.dispose();
    cancelAnimationFrame(timer);
    clearTimeout(settle);
  }
});
if (bodies.includes(query.get("body"))) state.body = query.get("body");
if (heads.includes(query.get("head"))) state.head = query.get("head");
if (Object.hasOwn(framing, query.get("focus"))) state.focus = query.get("focus");
if (query.get("skin") === "0") state.skin = false;
if (query.get("hair") === "0") state.hair = false;
if (!query.size) changeTab("photo","body");
else if (["photo", "source"].includes(query.get("tab"))) changeTab(query.get("tab"));
else switchLayout();
