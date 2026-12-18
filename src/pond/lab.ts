import { species, waters } from "../fish/registry";
import { actions } from "../fish/motion";
import type { underwater } from "./system";
import type { Environment } from "../environment";
import type { Climate } from "../environment/weather";
import type { PerspectiveCamera } from "three";
import type { controller } from "../player";
import { level } from "./basin";
type API = {
  pond: () => ReturnType<typeof underwater> | undefined;
  inspect: () => { cam: PerspectiveCamera };
  view: (i: number) => void;
  env: Environment;
  command: (k: string) => void;
  control: ReturnType<typeof controller>;
  metrics: () => { fps: number; quality: boolean };
};
const id = (name: string) => document.getElementById(name)!;
function select(key: string, items: string[], change: (n: number) => void) {
  const node = id(key) as HTMLSelectElement;
  items.forEach((label) => node.add(new Option(label)));
  node.onchange = () => change(node.selectedIndex);
  return node;
}
function button(row: string, label: string, run: () => void) {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = run;
  id(row).append(b);
  return b;
}
const pressed = (b: HTMLElement, on: boolean) =>
  b.setAttribute("aria-pressed", String(on));
id("weather").onkeydown = (e) => e.stopPropagation();
id("fold").onclick = () => {
  id("weather").hidden = !id("weather").hidden;
  id("fold").setAttribute("aria-expanded", String(!id("weather").hidden));
};
const views = [
  [2, 1.48, 0.22, 2, -0.82, -4.38, 57],
  [2.02, 1.17, -1.87, 2, -0.43, -7.3, 57],
  [1.6, -0.19, -3.53, 3, -0.62, -6, 59],
  [2.08, 1.17, -2.4, 2, -0.76, -3.86, 58],
  [3.77, 1.12, -2.33, 4.9, -0.65, -5.58, 52],
  [4.22, 0.92, -4.02, 5, -1, -5.83, 55],
  [1.65, 2.2, -4.85, 1.87, -1, -7.9, 58],
  [1.83, -0.83, -3.95, 2.7, -1.15, -6.8, 67],
  [2, 29.5, -18.5, 2, -1, -18.51, 59],
];
function init(c: API, pond: ReturnType<typeof underwater>) {
  const { cam } = c.inspect(),
    { config, basin } = pond,
    wild = pond.wild!,
    fish = pond.fish!;
  let current = wild.fish[0],
    follow = false;
  const point = cam.position.clone(),
    vec = point.clone(),
    trail: (typeof point)[] = [];
  const overlay = id("paths") as HTMLCanvasElement,
    ctx = overlay.getContext("2d")!;
  const flags = new Set<string>();
  function move(n: number) {
    c.control.preset(0);
    follow = n === 10;
    pressed(id("follow"), follow);
    if (!n) return;
    c.control.preset(1);
    const [x, y, z, a, b, d, f] = views[follow ? 7 : n - 1];
    cam.position.set(x, y, z);
    cam.lookAt(a, b, d);
    cam.fov = f;
    cam.updateProjectionMatrix();
  }
  const camera = select(
    "view",
    "窗前坐姿 窗前俯视 近岸站立 贴近水面 岸边俯视 睡莲上方 水草区域 深浅交界 水下观察 全池俯视 个体跟随".split(
      " ",
    ),
    move,
  );
  c.env.preview(10, "clear");
  const time = [5.8, 12, 18.3, 22];
  ["清晨", "正午", "黄昏", "夜晚"].forEach((v, i) =>
    button("hours", v, () => c.env.preview(time[i])),
  );
  const climates: Climate[] = [
    "clear",
    "cloudy",
    "overcast",
    "light",
    "heavy",
    "storm",
    "after",
  ];
  select(
    "climate",
    ["晴天", "多云", "阴天", "小雨", "大雨", "暴雨", "雨后"],
    (i) => c.env.preview(c.env.clock.hour, climates[i]),
  );
  id("live").onclick = () => c.env.clock.live();
  id("quality").onclick = () => c.command("KeyP");
  (["reflection", "transmission", "refraction", "caustic"] as const).forEach(
    (k, i) => {
      const b = button("optics", ["倒影", "透射", "折射", "焦散"][i], () =>
        pressed(b, (config[k] = !config[k])),
      );
      pressed(b, config[k]);
    },
  );
  select(
    "debug",
    ["自然水色", "水深与池底", "栖息地", "硬障碍", "透射目标"],
    (i) => {
      config.debug = i === 4 ? 0 : i;
      config.preview = !!i;
    },
  );
  id("mud").oninput = (e) =>
    (config.turbidity = Number((e.target as HTMLInputElement).value) / 100);
  for (const k of waters.pond) {
    const b = button("species", species[k].name, () => {
      if (fish.hidden.has(k)) fish.hidden.delete(k);
      else fish.hidden.add(k);
      pressed(b, !fish.hidden.has(k));
    });
    pressed(b, true);
  }
  select(
    "actor",
    wild.fish.map((f) => species[f.kind].name + " · " + f.body.fish.seed),
    (i) => {
      wild.release(current.id);
      current = wild.fish[i];
      trail.length = 0;
    },
  );
  id("follow").onclick = () => {
    camera.selectedIndex = follow ? 4 : 10;
    move(camera.selectedIndex);
  };
  id("take").onclick = () => {
    if (current.controlled) wild.release(current.id);
    else wild.take(current.id);
  };
  id("pause").onclick = () => (config.paused = !config.paused);
  id("step").onclick = () => (config.paused = config.step = true);
  id("path").onclick = () => {
    overlay.hidden = !overlay.hidden;
    pressed(id("path"), !overlay.hidden);
  };
  const disturb = (type: number) => {
    const p = current.body.pos;
    if (type === 0) pond.disturb(p.x, p.z, 2.2, 1.25);
    else if (type === 1) pond.disturb(p.x + 0.16, p.z, 0.64, 0.48);
    else wild.stimulate(p.x, p.z, 1.22, 1);
  };
  ["shock", "impact", "stim"].forEach(
    (n, i) => (id(n).onclick = () => disturb(i)),
  );
  const seed = id("seed") as HTMLInputElement,
    total = id("total") as HTMLSelectElement;
  const args = new URLSearchParams(location.search);
  seed.value = args.get("seed") ?? "731";
  total.value = String(wild.fish.length);
  id("reset").onclick = () => {
    args.set("seed", seed.value);
    args.set("count", total.value);
    location.search = args.toString();
  };
  window.addEventListener("keydown", (e) => flags.add(e.code));
  window.addEventListener("keyup", (e) => flags.delete(e.code));
  window.addEventListener("blur", () => flags.clear());
  const canvas = document.querySelector("#root canvas")!;
  let down = [0, 0];
  canvas.addEventListener("pointerdown", (e) => {
    const p = e as PointerEvent;
    down = [p.clientX, p.clientY];
  });
  canvas.addEventListener("click", (e) => {
    const p = e as MouseEvent;
    if (
      Math.hypot(down[0] - p.clientX, down[1] - p.clientY) > 4 ||
      cam.position.y <= level
    )
      return;
    point
      .set(
        (p.clientX / innerWidth) * 2 - 1,
        1 - (p.clientY / innerHeight) * 2,
        0.4,
      )
      .unproject(cam)
      .sub(cam.position);
    if (point.y >= 0) return;
    point.multiplyScalar((level - cam.position.y) / point.y).add(cam.position);
    pond.disturb(point.x, point.z);
  });
  function paths() {
    if (overlay.hidden) return;
    if (overlay.width !== innerWidth || overlay.height !== innerHeight) {
      overlay.width = innerWidth;
      overlay.height = innerHeight;
    }
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.strokeStyle = "#ffeea8";
    ctx.lineWidth = 1.3;
    const project = (p: typeof point) => {
      const v = vec.copy(p).project(cam);
      return [
        (1 + v.x) * innerWidth * 0.5,
        (1 - v.y) * innerHeight * 0.5,
      ] as const;
    };
    if (!config.paused) {
      trail.push(current.body.pos.clone());
      if (trail.length > 180) trail.shift();
    }
    ctx.beginPath();
    for (const p of trail) ctx.lineTo(...project(p));
    ctx.stroke();
    const p = current.body.pos,
      yaw = current.body.state.yaw;
    ctx.strokeStyle = "#9dd8d4";
    ctx.beginPath();
    ctx.moveTo(...project(p));
    ctx.lineTo(
      ...project(
        point
          .copy(p)
          .addScaledVector(
            vec.set(Math.cos(yaw), 0, -Math.sin(yaw)),
            current.L * 0.87,
          ),
      ),
    );
    ctx.stroke();
    ctx.strokeStyle = "#ffeea8";
    for (const ball of fish.anchors(current.id)?.capsules ?? []) {
      ctx.beginPath();
      ctx.arc(
        ...project(ball.center),
        (ball.radius * cam.projectionMatrix.elements[5] * innerHeight * 0.5) /
          Math.max(0.04, cam.position.distanceTo(ball.center)),
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }
  }
  let prev = performance.now(),
    last = 0;
  function tick(t: number) {
    const b = current.body,
      p = b.pos,
      dt = Math.min(0.1, (t - prev) / 1000);
    prev = t;
    if (current.controlled && !config.paused) {
      const previousYaw = b.state.yaw;
      b.state.yaw +=
        (+flags.has("ArrowLeft") - +flags.has("ArrowRight")) * dt * 1.3;
      const d =
        (+flags.has("ArrowUp") - +flags.has("ArrowDown")) * dt * current.L;
      vec.copy(p);
      p.x += Math.cos(b.state.yaw) * d;
      p.z -= Math.sin(b.state.yaw) * d;
      b.pose();
      if (!wild.limit(current)) {
        p.copy(vec);
        b.state.yaw = previousYaw;
        b.pose();
      }
    }
    if (follow) {
      let scale = Math.max(0.22, current.L * 2.05);
      const yaw = b.state.yaw;
      // 岸边侧跟机位逐步靠近，避免相机被石块顶到水面外。
      for (let i = 0; i < 8; i++) {
        cam.position.set(
          p.x + Math.sin(yaw) * scale,
          Math.min(level - 0.028, p.y + scale * 0.19),
          p.z + Math.cos(yaw) * scale,
        );
        const floor = basin.floor(cam.position.x, cam.position.z);
        if (floor < level - 0.052) {
          cam.position.y = Math.max(floor + 0.024, cam.position.y);
          break;
        }
        scale *= 0.75;
      }
      cam.lookAt(p);
    }
    paths();
    if (t - last > 230) {
      last = t;
      const stats = fish.stats(),
        sample = basin.sample(p.x, p.z);
      id("phase").textContent =
        c.env.clock.hour.toFixed(1) +
        " 时 · " +
        Math.round(c.metrics().fps) +
        " FPS";
      id("quality").textContent = c.metrics().quality ? "高画质" : "轻量";
      id("pause").textContent = config.paused ? "继续" : "暂停";
      pressed(id("take"), current.controlled);
      id("state").textContent = [
        current.id +
          "　" +
          actions[b.state.action] +
          "　" +
          Math.round(current.L * 100) +
          " cm",
        "水下 " +
          (level - p.y).toFixed(2) +
          " m　" +
          sample.habitat +
          " · " +
          sample.substrate,
        "游速 " +
          b.state.speed.toFixed(2) +
          " m/s　受惊 " +
          Math.round(current.fear * 100) +
          "%",
        "朝向 " +
          Math.round((360 + (((-b.state.yaw * 180) / Math.PI) % 360)) % 360) +
          "°　目标 " +
          current.goal.x.toFixed(1) +
          " / " +
          current.goal.z.toFixed(1) +
          "　邻鱼 " +
          (wild.near(p.x, p.z, 0.85).length - 1),
        "种群 " +
          stats.logical +
          "　活跃 " +
          wild.active +
          "　可见 " +
          stats.visible +
          "　绘制 " +
          stats.drawn,
        "近 / 中 / 远　" + stats.counts.join(" / "),
      ].join("\n");
    }
    requestAnimationFrame(tick);
  }
  camera.selectedIndex = 4;
  move(4);
  requestAnimationFrame(tick);
}
function boot() {
  const c = (window as Window & { cabin?: API }).cabin,
    p = c?.pond();
  if (c && p?.fish) init(c, p);
  else requestAnimationFrame(boot);
}
boot();
