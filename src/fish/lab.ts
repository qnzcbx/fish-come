import * as T from "three";
import {
  ids,
  species,
  individual,
  detailFor,
  type Species,
  type Detail,
} from "./registry";
import { actions, Swimmer, type Action } from "./motion";
import { FishResources } from "./resources";
import { FishBatch, illumination } from "./render";

const by = (key: string) => document.getElementById(key) as HTMLInputElement;
function menu(k: string, names: string[]) {
  const el = by(k) as unknown as HTMLSelectElement;
  names.forEach((n, i) => el.add(new Option(n, String(i))));
  return el;
}
function buttons(
  k: string,
  names: string[],
  select: (i: number) => void,
  initial = 0,
) {
  const group = by(k);
  const show = (i: number) =>
    Array.from(group.children).forEach((b, j) =>
      b.classList.toggle("on", j === i),
    );
  for (const [i, name] of names.entries()) {
    const b = document.createElement("button");
    b.textContent = name;
    b.onclick = () => {
      show(i);
      select(i);
    };
    group.append(b);
  }
  show(initial);
  return show;
}
const model = menu("model", ["精修", "原资产"]),
  lod = menu("lod", ["自动", "LOD 0", "LOD 1", "LOD 2"]);
const lights = [
  ["中性摄影棚", "#fffef9", "#e3e5dc", 0xfff3da, 0xc3d6de, 1.08, 0.61, 0, 0],
  ["浅水", "#dbf2de", "#86b6ab", 0xfff0bd, 0xa8dfd9, 1.32, 0.56, 0.067, 0],
  ["柔和水下", "#4a9592", "#123940", 0xb3ece3, 0x72c5c6, 0.91, 0.81, 0.16, 0],
  ["晴日", "#fff9df", "#dfd3ae", 0xffe9ba, 0xcbddff, 1.6, 0.44, 0, 0],
  ["阴天", "#e0e4e3", "#b5c4c5", 0xe2efff, 0xd4e3e8, 0.54, 0.76, 0, 0],
  ["黄昏", "#edb68d", "#785b5d", 0xffad6c, 0xb398ac, 1.26, 0.52, 0.044, 0],
  ["夜晚", "#244059", "#0d1c2c", 0x97bbf4, 0x789bd3, 0.52, 0.36, 0.065, 0],
  ["离水 · 湿润", "#f9f5ec", "#b2bcb4", 0xfff8de, 0xd1ecff, 1.05, 0.52, 0, 1],
] as const;
const light = menu(
    "light",
    lights.map((l) => l[0]),
  ),
  count = menu("count", ["1", "10", "30", "50", "100", "200"]),
  mix = menu("mix", ["同一鱼种", "混合鱼种"]),
  engine = menu("engine", ["GPU 实例批次", "逐尾 GPU", "静态基准"]);
count.selectedIndex = 2;
const stage = by("stage"),
  canvas = document.querySelector("canvas")!;
const r = new T.WebGLRenderer({
  canvas,
  alpha: true,
  antialias: true,
  preserveDrawingBuffer: true,
});
r.toneMapping = T.ACESFilmicToneMapping;
const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.001, 100),
  lightRig = illumination(),
  pool = new FishResources();
const guideGeo = new T.BufferGeometry(),
  guidePoints = new T.BufferAttribute(new Float32Array(33 * 3), 3);
guideGeo.setAttribute("position", guidePoints);
const guide = new T.Line(
    guideGeo,
    new T.LineBasicMaterial({
      color: 0xff9142,
      depthTest: false,
      transparent: true,
    }),
  ),
  axes = new T.AxesHelper(0.26);
guide.renderOrder = 9;
guide.frustumCulled = false;
axes.renderOrder = 10;
scene.add(axes, guide);
const coords = [
  [0, 0],
  [0.65, 0.25],
  [Math.PI / 2, 0],
  [-Math.PI / 2, 0],
  [0, Math.PI / 2 - 0.001],
  [0, -Math.PI / 2 + 0.001],
];
let id: Species = "ginbuna",
  length = 0.18,
  mode = 0,
  action: Action = "cruise",
  speed = 1,
  paused = false,
  high = true,
  seed = 731;
let zoom = 1,
  az = 0,
  el = 0,
  panX = 0,
  panY = 0,
  span = 1,
  width = 1,
  height = 1,
  elapsed = 0,
  revision = 0,
  ready = false,
  version = 0,
  failed = "",
  key = "",
  timer = 0;
type Row = { batch: FishBatch; actors: Swimmer[] };
const far = new Set<Swimmer>();
let groups: Row[] = [],
  actors: Swimmer[] = [];
function lighting() {
  const [, a, b, s, f, intensity, ambient, haze, wet] =
    lights[light.selectedIndex];
  stage.style.background =
    "radial-gradient(ellipse at 48% 35%," + a + "," + b + ")";
  stage.classList.toggle("dark", [2, 5, 6].includes(light.selectedIndex));
  lightRig.sun.value.set(s).multiplyScalar(intensity);
  lightRig.fill.value.set(f).multiplyScalar(ambient);
  lightRig.key.value
    .set(
      light.selectedIndex === 5 ? -0.84 : -0.4,
      light.selectedIndex === 5 ? 0.28 : 0.77,
      0.57,
    )
    .normalize();
  lightRig.water.value.set(b);
  lightRig.veil.value = haze;
  lightRig.dampness.value = wet;
}
function framing() {
  const aspect = width / height;
  const n =
    mode === 2 ? 5 : mode === 3 ? Number(count.selectedOptions[0].text) : 1;
  let cols = 1,
    rows = 1;
  if (mode >= 2) {
    cols =
      mode === 2
        ? 1
        : Math.max(1, Math.min(n, Math.ceil(Math.sqrt(n * aspect * 0.52))));
    rows = Math.ceil(n / cols);
  }
  const size =
    mode === 2 && !mix.selectedIndex
      ? length * 1.72
      : (mode === 2 || mode === 3) && mix.selectedIndex
        ? Math.max(length, 0.52)
        : length;
  const vertical =
    mode === 1
      ? 1.66
      : mode === 2
        ? 2.32
        : mode === 3
          ? rows * 0.83 + 0.22
          : 0.89;
  span =
    (size *
      Math.max(mode === 3 ? cols * 1.41 + 0.16 : 1.36, vertical * aspect)) /
    zoom;
  return { size, cols, rows, n };
}
function frame() {
  const v = (span * height) / width;
  camera.left = -span / 2;
  camera.right = span / 2;
  camera.top = v / 2;
  camera.bottom = -v / 2;
  camera.updateProjectionMatrix();
  const center = new T.Vector3(
    panX,
    panY,
    mode === 0 && !by("fixed").checked ? (actors[0]?.pos.z ?? 0) : 0,
  );
  camera.position
    .set(
      Math.sin(az) * Math.cos(el),
      Math.sin(el),
      -Math.cos(az) * Math.cos(el),
    )
    .multiplyScalar(15)
    .add(center);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  const cm = (span * 100 * 92) / width,
    unit = Math.pow(10, Math.floor(Math.log10(cm))),
    len = [1, 2, 5, 10].map((x) => x * unit).find((x) => x >= cm * 0.72)!;
  by("scale").textContent = +len.toPrecision(3) + " cm";
  by("scale").style.width = (len / 100 / span) * width + "px";
  by("zoom").textContent = Math.round(zoom * 100) + "%";
}
function reset() {
  az = el = panX = panY = 0;
  zoom = 1;
  showView(0);
}
function resize() {
  width = Math.max(1, stage.clientWidth);
  height = Math.max(1, stage.clientHeight);
  r.setPixelRatio(
    Math.min(high ? 1.5 : 1, devicePixelRatio, (high ? 1920 : 960) / width),
  );
  r.setSize(width, height, false);
  framing();
  frame();
  later();
}
function later() {
  clearTimeout(timer);
  timer = window.setTimeout(() => void build(false), 115);
}
const showMode = buttons(
  "modes",
  ["单鱼观察", "同步对照", "个体差异", "群游测试"],
  (i) => {
    mode = i;
    reset();
    if (i === 1 || model.selectedIndex === 2) model.selectedIndex = 0;
    void build();
  },
);
model.add(new Option("精度对照", "2"));
const showView = buttons(
  "views",
  ["侧面", "斜侧", "正面", "尾视", "俯视", "腹面"],
  (i) => {
    [az, el] = coords[i];
    panX = panY = 0;
    frame();
  },
);
const showFish = buttons(
  "strip",
  ids.map((k) => species[k].name),
  (i) => {
    id = ids[i];
    length = species[id].size;
    reset();
    elapsed = 0;
    void build();
  },
);
for (const [i, k] of ids.entries()) {
  const img = new Image();
  img.alt = "";
  img.src = "/assets/fish/plates/" + k + ".webp";
  by("strip").children[i].prepend(img);
}
const showAction = buttons(
  "motions",
  Object.values(actions),
  (i) => {
    action = (Object.keys(actions) as Action[])[i];
    elapsed = 0;
    for (const f of actors) f.setAction(action);
    by("playing").textContent = actions[action];
  },
  1,
);
buttons(
  "speeds",
  ["0.25×", "0.5×", "1×", "2×"],
  (i) => (speed = [0.25, 0.5, 1, 2][i]),
  2,
);
const knobs = { frequency: 1, amplitude: 1, curve: 1 };
for (const [k, label] of [
  ["frequency", "摆尾频率"],
  ["amplitude", "摆尾幅度"],
  ["curve", "转向曲率"],
] as const) {
  const l = document.createElement("label");
  l.innerHTML =
    label +
    '<input id="' +
    k +
    '" type="range" min="0" max="2" step=".05" value="1"><output>1.00×</output>';
  by("sliders").append(l);
  by(k).oninput = () => {
    knobs[k] = +by(k).value;
    l.querySelector("output")!.textContent = knobs[k].toFixed(2) + "×";
    for (const f of actors) f.control[k] = knobs[k];
  };
}
by("defaults").onclick = () => {
  for (const k in knobs) {
    by(k).value = "1";
    by(k).dispatchEvent(new Event("input"));
  }
};
function toggle(value: boolean) {
  paused = value;
  by("pause").textContent = paused ? "▶" : "Ⅱ";
  by("pause").ariaLabel = paused ? "播放" : "暂停";
}
by("pause").onclick = () => toggle(!paused);
by("step").onclick = () => {
  toggle(true);
  simulate(1 / 60);
};
by("reset").onclick = () => {
  reset();
  resize();
};
function magnify(factor: number) {
  zoom = T.MathUtils.clamp(factor, 0.11, 7);
  framing();
  frame();
  later();
}
by("plus").onclick = () => magnify(zoom * 1.2);
by("minus").onclick = () => magnify(zoom / 1.2);
by("zoom").onclick = () => {
  panX = panY = 0;
  magnify(1);
};
canvas.onwheel = (e) => {
  e.preventDefault();
  magnify(zoom * Math.exp(-0.0011 * e.deltaY));
};
canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId);
canvas.onpointermove = (e) => {
  if (!canvas.hasPointerCapture(e.pointerId)) return;
  if (e.shiftKey || e.buttons === 2) {
    panX += (e.movementX * span) / width;
    panY += (e.movementY * span) / width;
  } else {
    az += e.movementX * 0.009;
    el = T.MathUtils.clamp(el + e.movementY * 0.009, -1.569, 1.569);
    showView(-1);
  }
  frame();
};
canvas.oncontextmenu = (e) => e.preventDefault();
by("seed").onchange = () => {
  seed = Number(by("seed").value) >>> 0;
  elapsed = 0;
  void build();
};
by("shuffle").onclick = () => {
  by("seed").value = String((seed + 1) >>> 0);
  by("seed").dispatchEvent(new Event("change"));
};
by("length").onchange = () => {
  length = T.MathUtils.clamp(
    +by("length").value / 100,
    species[id].range[0],
    species[id].range[1],
  );
  void build();
};
by("quality").onclick = () => {
  high = !high;
  by("quality").textContent = high ? "高画质" : "轻量";
  resize();
};
light.onchange = lighting;
for (const m of [model, lod, count, mix, engine])
  m.onchange = () => {
    if (model.selectedIndex === 2 && mode !== 1) {
      mode = 1;
      showMode(1);
    }
    void build();
  };
function layout() {
  const { cols, rows, n, size } = framing();
  const plan: {
    id: Species;
    level: Detail;
    raw: boolean;
    fish: Swimmer;
    index: number;
  }[] = [];
  const notes: { text: string; y: number }[] = [];
  for (let i = 0; i < (mode === 1 ? 2 : n); i++) {
    const k =
      mode === 3 && mix.selectedIndex
        ? ids[i % 5]
        : mode === 2 && mix.selectedIndex
          ? ids[i]
          : id;
    const base = k === id ? length : species[k].size;
    const f = individual(k, mode < 2 ? seed : seed + i * 197, base);
    const last = groups.find((g) => g.actors.includes(actors[i]))?.batch.lease
      .asset;
    const auto = detailFor(
      (base / span) * width,
      high,
      last?.id === k ? last.level : undefined,
    );
    const compare = mode === 1 && model.selectedIndex === 2;
    const level = (
      compare ? (i ? 2 : 0) : lod.selectedIndex ? lod.selectedIndex - 1 : auto
    ) as Detail;
    const raw = mode === 1 ? !compare && !i : model.selectedIndex === 1;
    const actor = new Swimmer(f).setAction(action);
    Object.assign(actor.control, knobs);
    const y =
      mode === 1
        ? (i ? -0.375 : 0.375) * size
        : mode === 2
          ? (2 - i) * size * 0.37
          : mode === 3
            ? ((rows - 1) / 2 - Math.floor(i / cols)) * size * 0.75
            : 0;
    const x = mode === 3 ? ((cols - 1) / 2 - (i % cols)) * size * 1.34 : 0;
    actor.place(x, y, 0);
    if (mode === 1)
      notes.push({
        text: compare ? "LOD " + level : raw ? "原资产" : "精修",
        y,
      });
    if (mode === 2)
      notes.push({
        text: mix.selectedIndex
          ? species[k].name + "　" + (base * 100).toFixed(1) + " cm"
          : "种子 " + f.seed,
        y,
      });
    plan.push({ id: k, level, raw, fish: actor, index: i });
  }
  const stamp = [
    mode,
    engine.selectedIndex,
    seed,
    length,
    ...plan.map((p) => p.id + p.level + p.raw),
  ].join(":");
  return { plan, notes, stamp };
}
function label() {
  const s = species[id];
  by("length").min = String(s.range[0] * 100);
  by("length").max = String(s.range[1] * 100);
  by("length").value = (length * 100).toFixed(1);
  by("seed").value = String(seed);
  by("name").textContent =
    mode === 1
      ? "同步对照"
      : mode === 3
        ? "群游测试"
        : mode === 2
          ? mix.selectedIndex
            ? "体长对照"
            : "个体差异"
          : s.name;
  by("latin").textContent = mode === 0 ? s.latin : "";
  by("no").textContent =
    "PLATE　0" +
    (ids.indexOf(id) + 1) +
    "　 /　" +
    (length * 100).toFixed(1) +
    " cm";
  by("school").hidden = mode < 2;
  count.parentElement!.hidden = mode !== 3;
  by("engineLabel").hidden = mode !== 3;
  for (const [i, name] of (mode === 1
    ? ["原版与精修", "原版与精修", "精度对照"]
    : ["精修", "原资产", "精度对照"]
  ).entries())
    model.options[i].textContent = name;
  model.options[1].hidden = mode === 1;
  if (mode === 1 && model.selectedIndex === 1) model.selectedIndex = 0;
  by("fixed").parentElement!.hidden = mode !== 0;
  stage.classList.toggle("many", mode > 0);
  mix.options[1].textContent = mode === 2 ? "实际体长" : "混合鱼种";
}
async function build(force = true) {
  label();
  const { plan, notes, stamp } = layout();
  frame();
  by("notes").replaceChildren();
  for (const a of notes) {
    const node = document.createElement("span");
    node.textContent = a.text;
    node.style.top = (0.5 - ((a.y / span) * width) / height) * 100 + "%";
    node.style.left = mode === 1 ? "24%" : "16%";
    by("notes").append(node);
  }
  if (!force && stamp === key && ready) return;
  const rev = ++revision;
  ready = false;
  failed = "";
  const map = new Map<string, typeof plan>();
  for (const p of plan) {
    const k =
      p.id +
      p.level +
      p.raw +
      (mode === 3 && engine.selectedIndex === 1 ? p.index : "");
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(p);
  }
  const start = performance.now();
  const results = await Promise.allSettled(
    [...map.values()].map(async (members) => {
      const p = members[0],
        lease = await pool.acquire(p.id, p.level, p.raw);
      return {
        batch: new FishBatch(lease, members.length, lightRig),
        actors: members.map((m) => m.fish),
      };
    }),
  );
  const rows = results.flatMap((res) =>
    res.status === "fulfilled" ? [res.value] : [],
  );
  const err = results.find((res) => res.status === "rejected");
  if (rev !== revision || err) {
    for (const row of rows) row.batch.dispose();
    if (rev === revision) {
      failed = String(err?.reason);
      by("status").textContent = failed + "　点击重试";
      by("status").style.pointerEvents = "auto";
    }
    return;
  }
  for (const g of groups) g.batch.dispose();
  groups = rows;
  far.clear();
  for (const row of groups)
    if (row.batch.lease.asset.level === 2)
      for (const fish of row.actors) far.add(fish);
  const sameLayout = key.split(":")[0] === String(mode);
  for (const p of plan) {
    const old = actors[p.index],
      next = p.fish;
    if (
      old &&
      old.fish.individualId === next.fish.individualId &&
      old.state.action === action
    ) {
      next.state = { ...old.state };
      if (!sameLayout || (mode === 0 && by("fixed").checked))
        next.state.yaw = 0;
      if (sameLayout && (mode === 3 || (mode === 0 && !by("fixed").checked)))
        next.pos.copy(old.pos);
      next.pose(p.level === 2);
    } else {
      for (let t = 0; t < 36; t++) next.advance(1 / 60, false);
      next.setAction(action);
      next.pose(p.level === 2);
    }
  }
  if (mode === 1) {
    // 对照沿用上排个体的瞬时状态，避免从单鱼模式切入时出现相位差。
    plan[1].fish.state = { ...plan[0].fish.state };
    plan[1].fish.pose(plan[1].level === 2);
  }
  actors = plan.map((p) => p.fish);
  const bounds = framing();
  lanes = bounds.cols;
  spacing = bounds.size;
  if (!sameLayout) drift = 0;
  for (const g of groups) scene.add(g.batch.mesh);
  by("status").textContent = "";
  by("status").style.pointerEvents = "none";
  const first = actors[0].fish;
  by("facts").textContent =
    species[first.id].habitat + "　·　估重 " + first.grams + " g";
  by("lodTag").textContent =
    "LOD " + [...new Set(plan.map((p) => p.level))].join(" / ");
  key = stamp;
  ready = true;
  version++;
  loadTime = performance.now() - start;
}
by("status").onclick = () => void build();
let loadTime = 0,
  lanes = 1,
  spacing = 1,
  drift = 0;
function simulate(dt: number) {
  if (!ready) return;
  elapsed += dt;
  if (mode === 3 && engine.selectedIndex !== 2)
    drift += dt * actors[0].state.speed;
  for (let i = 0; i < actors.length; i++) {
    const f = actors[i];
    const actual = mode === 0 && !by("fixed").checked;
    if (mode === 3 && engine.selectedIndex === 2) continue;
    if (mode === 3 && lanes > 1) {
      // 同一泳道保持间隔，不同深度的泳道有独立速度和摆动。边缘在视野外衔接。
      const lane = Math.floor(i / lanes),
        gap = spacing * 1.37,
        period = gap * (lanes + 1.6);
      const base =
        (lanes / 2 - (i % lanes) - 0.5) * gap +
        0.28 * gap * Math.sin(lane * 4.5);
      f.pos.x =
        ((base + period * 0.5 + drift * (0.74 + 0.23 * Math.cos(lane * 7.8))) %
          period) -
        period * 0.5;
      f.pos.y =
        spacing *
        ((Math.ceil(actors.length / lanes) / 2 - lane - 0.5) * 0.75 +
          0.056 * Math.sin(f.state.t * 1.63 + f.fish.phase));
      f.pos.z = 0.14 * spacing * Math.sin(f.fish.phase);
      f.state.yaw = 0.11 * Math.sin(f.state.t * 0.63 + f.fish.phase);
    }
    f.advance(dt, actual, far.has(f));
    if (actual) {
      // 摄影机跟拍，前进由世界位置积分，保持鱼体在观察范围内。
      panX = f.pos.x;
      panY = f.pos.y;
      frame();
    }
  }
}
by("fixed").onchange = () => {
  reset();
  void build();
};
function draw() {
  if (!actors.length) return;
  for (const g of groups) {
    g.batch.update(g.actors);
    for (const m of g.batch.mesh.material) m.wireframe = by("wire").checked;
  }
  guide.visible = axes.visible = by("axes").checked;
  if (guide.visible) {
    const a = actors[0];
    for (let i = 0; i <= 32; i++) {
      const v = a.point(0.5 - i / 32, 0, 0);
      guidePoints.setXYZ(i, v.x, v.y, v.z);
    }
    guidePoints.needsUpdate = true;
    axes.position.copy(a.pos);
    axes.quaternion.copy(a.rotation);
    axes.scale.setScalar(a.fish.length);
  }
  r.render(scene, camera);
}
let last = performance.now(),
  begin = last,
  frames = 0,
  fps = 0,
  cpu = 0,
  manual = false;
function tick(t: number) {
  const dt = Math.max(0, Math.min(0.08, (t - last) / 1000));
  last = t;
  if (manual || document.hidden) return;
  const start = performance.now();
  if (!paused) simulate(dt * speed);
  draw();
  cpu += performance.now() - start;
  frames++;
  if (t - begin > 450) {
    fps = (frames * 1000) / (t - begin);
    by("fps").textContent = String(Math.round(fps));
    by("stats").innerText =
      actors.length +
      " 尾　" +
      r.info.render.calls +
      " 次绘制　" +
      r.info.render.triangles.toLocaleString() +
      " 面\nCPU " +
      (cpu / frames).toFixed(2) +
      " ms　纹理 " +
      r.info.memory.textures +
      "　网格 " +
      r.info.memory.geometries +
      "\n本次装配 " +
      loadTime.toFixed(1) +
      " ms";
    by("time").textContent = elapsed.toFixed(1) + " s";
    begin = t;
    frames = cpu = 0;
  }
}
const observer = new ResizeObserver(resize);
observer.observe(stage);
lighting();
resize();
void build();
r.setAnimationLoop(tick);
function dispose() {
  revision++;
  ready = false;
  clearTimeout(timer);
  observer.disconnect();
  r.setAnimationLoop(null);
  for (const g of groups) g.batch.dispose();
  far.clear();
  groups = [];
  actors = [];
  pool.dispose();
  guideGeo.dispose();
  guide.material.dispose();
  axes.dispose();
  r.dispose();
}
window.addEventListener("pagehide", (e) => {
  if (!e.persisted) dispose();
});
Object.assign(window, {
  lab: {
    r,
    scene,
    camera,
    simulate,
    draw,
    build,
    layout,
    pool,
    toggle,
    dispose,
    get state() {
      return {
        ready,
        version,
        failed,
        span,
        width,
        height,
        loadTime,
        fps,
        mode,
        action,
        level: groups.map((g) => g.batch.lease.asset.level),
        ...pool.counts,
      };
    },
    get groups() {
      return groups;
    },
    get actors() {
      return actors;
    },
    manual(value: boolean) {
      manual = value;
    },
    focus(x: number, y: number, ratio: number) {
      panX = x;
      panY = y;
      zoom = ratio;
      framing();
      frame();
    },
    view(a: number, b: number) {
      az = a;
      el = b;
      frame();
    },
  },
});
