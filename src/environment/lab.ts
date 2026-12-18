import { climates, type Climate } from "./weather";
import type { Environment } from "./index";
import type { controller } from "../player";
import type { living } from "../life/action";
import type { PerspectiveCamera } from "three";

type Scene = {
  env: Environment;
  control: ReturnType<typeof controller>;
  command: (s: string) => void;
  watch: { life: ReturnType<typeof living>; cancel: (now: boolean) => void };
  metrics: () => {
    quality: boolean;
    on: boolean;
    fps: number;
    calls: number;
    triangles: number;
    textures: number;
    shadows: number;
    reflections: number;
    probes: number;
  };
  inspect: () => {
    cam: PerspectiveCamera;
    exterior: { invalidate: () => void };
  };
};
const id = (key: string) => document.getElementById(key) as HTMLInputElement;
const menu = (key: string) => document.getElementById(key) as HTMLSelectElement;
const panel = id("weather");
id("fold").onclick = () => (panel.hidden = !panel.hidden);
panel.addEventListener("keydown", (e) => e.stopPropagation());
const presets = [
  [2.02, 1.16, -1.87, 1.4, -0.32, -6, 51],
  [0.83, 1.66, 0.082, 0.77, 1.67, -0.2, 62],
  [3.89, 0.13, -4.34, 4.71, -0.56, -5.72, 43],
  [2.54, 0.35, 7.36, 0.94, -0.13, 5.68, 50],
  [2.04, 0.32, 7.52, 0.85, -0.41, 6.81, 42],
  [3.3, 1.77, 7.31, 1.55, 2.91, 5.51, 49],
  [2.3, 0.16, -2.56, 1.85, -0.61, -4.12, 40],
  [2.01, 1.38, -1.84, 3.7, 2.6, -15, 63],
];
function init(c: Scene) {
  const { env, control } = c,
    { weather: w, clock } = env,
    u = control.walk.use;
  const audio = c.watch.life.sound;
  const click = (k: string, f: () => void) => (id(k).onclick = f);
  const change = (k: string, f: (v: number) => void) =>
    (id(k).oninput = () => f(+id(k).value));
  const add = (k: string, names: string[]) =>
    names.forEach((name) => menu(k).add(new Option(name)));
  add(
    "camera",
    "窗前 室内 桌面 青瓷 临水外观 屋内入口 台灯 屋后 鱼缸 池岸 窗扇 睡莲 台阶 积水 屋檐 涟漪 天空".split(
      " ",
    ),
  );
  add(
    "climate",
    "晴天 多云 阴天 晨雾 毛毛雨 小雨 中雨 大雨 雷雨 雨后初晴".split(" "),
  );
  add("solo", "风叶 水岸 鸟虫 屋内 降雨 雷声 电台 动作".split(" "));
  const kinds = Object.keys(climates) as Climate[];
  menu("camera").onchange = () => {
    const i = menu("camera").selectedIndex;
    c.watch.cancel(true);
    control.preset(i > 8 ? 4 : i);
    const { cam, exterior } = c.inspect();
    if (i > 8) {
      const [x, y, z, a, b, d, f] = presets[i - 9];
      cam.position.set(x, y, z);
      cam.lookAt(a, b, d);
      cam.fov = f;
      cam.updateProjectionMatrix();
    }
    exterior.invalidate();
  };
  menu("climate").onchange = () =>
    w.set(kinds[menu("climate").selectedIndex], true);
  menu("solo").onchange = () =>
    audio.mix?.ambient.isolate(menu("solo").selectedIndex - 1);
  menu("speed").onchange = () => clock.speed(+menu("speed").value);
  change("day", (v) => clock.at(v / 60));
  id("date").onchange = () => clock.set(new Date(id("date").value).getTime());
  for (const [i, name] of ["晨曦", "正午", "夕阳", "暮色", "深夜"].entries()) {
    const b = document.createElement("button");
    b.textContent = name;
    b.onclick = () => env.preview([5.5, 12.5, 17.5, 19.25, 0][i]);
    id("hours").append(b);
  }
  click("pause", () => clock.speed(clock.paused ? clock.rate : 0));
  click("live", () => clock.live());
  click("cycle", () => {
    clock.at(0);
    clock.speed(1440);
  });
  click("rain", () => w.play());
  click("auto", () => w.resume());
  click("reset", () => w.reseed(+id("seed").value));
  click("lamp", () => c.command("KeyL"));
  click("quality", () => c.command("KeyP"));
  id("flash").checked = w.allowFlash;
  click("flash", () => (w.allowFlash = id("flash").checked));
  for (const key of ["left", "right", "door"]) {
    click(key, () => {
      const { window: l, door: d } = u.values;
      u.openings(
        key === "left" ? 1 - l : l,
        key === "right" ? 1 - u.right : u.right,
        key === "door" ? 1 - d : d,
      );
    });
  }
  click("mute", () =>
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyV" })),
  );
  const knobs = [
    "cloud",
    "rain",
    "wind",
    "direction",
    "fog",
    "wet",
    "pool",
    "ripples",
  ] as const;
  knobs.forEach((key, i) => {
    const label = document.createElement("label"),
      name = ["云量", "降雨", "风速", "风向", "雾气", "湿润", "积水", "涟漪"][
        i
      ];
    label.innerHTML =
      name +
      '<input type="range" id="k' +
      i +
      '" min="0" step="' +
      (i === 3 ? 1 : 0.01) +
      '" max="' +
      [1, 1, 3, 360, 1, 1, 1, 2][i] +
      '"><output id="o' +
      i +
      '"></output>';
    id("sliders").append(label);
    change("k" + i, (v) => {
      w.manual();
      w[key] = v;
    });
  });
  function draw() {
    const m = c.metrics(),
      d = new Date(clock.now()),
      text = d.toTimeString();
    id("now").textContent = text.slice(0, 8);
    id("sun").textContent =
      "太阳高度 " + ((env.sky.elevation * 180) / Math.PI).toFixed(1) + "°";
    id("status").textContent = clock.realtime
      ? "本地时间"
      : clock.paused
        ? "时间暂停"
        : clock.rate + " ×";
    id("pause").textContent = clock.paused ? "继续" : "暂停";
    id("quality").textContent = m.quality ? "高画质" : "轻量";
    id("auto").textContent = w.replay
      ? "天气演示"
      : w.automatic
        ? "自动中"
        : "恢复自动";
    id("mute").textContent = audio.stats().muted ? "恢复声音" : "静音";
    if (document.activeElement !== menu("climate"))
      menu("climate").selectedIndex = kinds.indexOf(w.mode);
    if (document.activeElement !== menu("speed"))
      menu("speed").value = String(clock.rate);
    if (document.activeElement !== id("date"))
      id("date").value = new Date(+d - d.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
    if (document.activeElement !== id("day") || !clock.paused)
      id("day").value = String(Math.floor(clock.hour * 60));
    for (const [key, b] of Object.entries({
      left: u.values.window,
      right: u.right,
      door: u.values.door,
      lamp: m.on,
      auto: w.automatic,
      rain: w.replay,
    }))
      id(key).classList.toggle("lit", !!b);
    knobs.forEach((key, i) => {
      const val = i === 3 ? ((w.direction % 360) + 360) % 360 : w[key];
      if (document.activeElement !== id("k" + i))
        id("k" + i).value = String(val);
      id("o" + i).textContent =
        i === 3 ? Math.round(val) + "°" : val.toFixed(2);
    });
    id("stats").innerText =
      m.fps +
      " FPS　" +
      m.calls +
      " 次绘制　" +
      (m.triangles / 1e4).toFixed(1) +
      " 万面\n纹理 " +
      m.textures +
      "　阴影 " +
      m.shadows +
      "　探针 " +
      m.probes +
      "　倒影 " +
      m.reflections;
  }
  draw();
  let timer = setInterval(draw, 180);
  window.addEventListener("pagehide", () => clearInterval(timer));
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) timer = setInterval(draw, 180);
  });
}
function boot() {
  const c = (window as Window & { cabin?: Scene }).cabin;
  if (c?.watch.life) init(c);
  else requestAnimationFrame(boot);
}
boot();
