import * as T from "three";
import type { fishingAction } from "./action";
import { bench, fishing, rack, level } from "../walk/site";
import type { controller } from "../player";
import type { Environment } from "../environment";
import { duration } from "./motion";
import { settings } from "./physics";

type Game = {
  rod: () => ReturnType<typeof fishingAction>;
  inspect: () => { cam: T.PerspectiveCamera; scene: T.Scene };
  control: ReturnType<typeof controller>;
  env: Environment;
  command: (code: string) => void;
  watch: { active: () => boolean; cancel: (immediate: true) => void };
  lens: {
    before?: (dt: number) => number;
    after?: () => void;
    restore?: () => void;
  };
  pond: () => unknown;
  metrics: () => { full: boolean; quality: boolean };
};
const id = (s: string) => document.getElementById(s)!;
function choices(key: string, items: string[]) {
  const node = id(key) as HTMLSelectElement;
  items.forEach((name) => node.add(new Option(name)));
  return node;
}
const clips = [
  "竿架拿取",
  "携竿待机",
  "行走过门",
  "空手落座起身",
  "携竿落座起身",
  "坐姿展竿理线",
  "站姿展开",
  "自由悬垂",
  "垂放与入水",
  "等待浮漂",
  "调整方向",
  "提起线组",
  "收竿",
  "归还竿架",
  "弯曲回弹",
  "玩家操作",
];
const durations = [
  2.55,
  5,
  4,
  4,
  4,
  duration + 0.12,
  duration + 0.12,
  8,
  8,
  16,
  6,
  6,
  duration + 0.12,
  2.6,
  7,
  1,
];
const views = [
  "第一人称",
  "完整鱼竿",
  "竿柄",
  "节口",
  "梢绳",
  "鱼线",
  "漂脚与漂尾",
  "铅坠",
  "钩尖",
  "俯视",
  "左侧",
  "右侧",
  "掌心",
  "手背",
  "指腹",
  "袖口",
  "全臂与坐姿",
  "木凳",
  "外部随行",
  "左手夹持",
  "左肘与袖管",
];
function boot(c: Game) {
  const r = c.rod(),
    t = r.t,
    { cam, scene } = c.inspect(),
    w = c.control.walk;
  const clip = choices("clip", clips),
    view = choices("view", views),
    speed = id("speed") as HTMLSelectElement,
    slider = id("time") as HTMLInputElement;
  const mode = choices("mode", [
      "零外力",
      "持续拉力",
      "突然加载与卸载",
      "周期受力",
      "短促冲击",
    ]),
    direction = choices("dir", ["向下", "向左", "向右", "斜向前方"]);
  const canvas = document.querySelector("canvas")!,
    guide = id("guide") as HTMLCanvasElement,
    ctx = guide.getContext("2d")!;
  const path: T.Vector3[] = [],
    target = new T.Vector3(),
    offset = new T.Vector3(),
    a = new T.Vector3(),
    save = new T.Vector3(),
    q = new T.Quaternion();
  let time = 0,
    index = 0,
    eye = 0,
    playing = false,
    pending = 0,
    zoom = 1,
    yaw = 0,
    pitch = 0,
    force = 0.51,
    wire = false,
    override = false,
    dirty = true,
    frame = 0;
  const setPlay = (v: boolean) => {
    playing = v;
    id("play").textContent = v ? "暂停" : "播放";
  };
  const stage = (sit: boolean) => {
    w.stage(...(sit ? ([bench.x, bench.z - 0.045] as const) : fishing), sit);
    cam.rotation.set(-0.235, 0, 0, "YXZ");
  };
  function simulate(n: number) {
    for (let j = 0; j < Math.round(n * 30); j++) {
      w.tick(1 / 30, 0, 0, false);
      r.tick(1 / 30);
    }
  }
  function begin(n: number) {
    c.watch.cancel(true);
    r.reset();
    c.control.preset(0);
    index = clip.selectedIndex = n;
    time = 0;
    path.length = 0;
    slider.max = String(durations[n]);
    slider.value = "0";
    document.body.classList.toggle("live", n === 15);
    w.use.openings(0, 0, 0);
    if (n === 15) {
      select(0);
      return;
    }
    w.stage(0.94, 2.42);
    cam.lookAt(rack.x, 1.24, rack.z);
    if (n !== 3) r.act(w.use.rod);
    if (n === 0) return;
    if (n !== 3) simulate(2.55);
    if (n === 13) {
      r.act(w.use.rod);
      return;
    }
    if (n === 1 || n === 2) {
      w.stage(1.18, 3.51);
      cam.lookAt(1.32, 1.16, 5);
      simulate(0.5);
      if (n === 2) w.use.run(w.use.targets.find((x) => x.id === "door")!);
      return;
    }
    stage(n !== 6 && n !== 3 && n !== 4);
    if (n === 3 || n === 4) {
      cam.lookAt(bench.x, bench.y + 0.44, bench.z);
      simulate(0.3);
      w.act();
      return;
    }
    simulate(0.5);
    r.act(w.use.spot);
    if (n === 5 || n === 6) return;
    simulate(duration + 1.3);
    if (n === 7 || n === 14) return;
    if (n === 12) {
      r.cancel();
      return;
    }
    r.act(w.use.spot);
    if (n === 8) return;
    simulate(6);
    if (n === 11) r.act(w.use.spot);
  }
  function load(s: number) {
    const p = [
      0,
      1,
      +(s > 1 && s < 3),
      0.5 + 0.5 * Math.sin(5 * s),
      +(s > 1 && s < 1.16),
    ][mode.selectedIndex];
    const d = direction.selectedIndex;
    t.force
      .set([0, -1, 1, 0.3][d], [-1, -0.25, -0.25, -0.45][d], d === 3 ? -1 : 0)
      .normalize()
      .multiplyScalar(p * force);
  }
  function advance(h: number) {
    if (index === 15) return;
    const prev = time;
    time = Math.min(durations[index], time + h);
    if (time === durations[index]) setPlay(false);
    if ((index === 3 || index === 4) && prev < 2.25 && time >= 2.25)
      w.act(undefined, true);
    if (index === 2) c.control.axes(0, time >= 0.84 && time < 3.4 ? -1 : 0);
    if (index === 10)
      r.adjust(
        -h * 145 * Math.cos(time * 1.13),
        h * 90 * Math.cos(time * 1.13),
      );
    load(time);
    slider.value = String(time);
  }
  function seek(n: number, s: number) {
    setPlay(false);
    pending = 0;
    c.control.axes(0, 0);
    t.force.setScalar(0);
    begin(n);
    if (n !== 15) {
      for (let j = 0; j < Math.round(s * 60); j++) {
        advance(1 / 60);
        w.tick(
          1 / 60,
          0,
          index === 2 && time > 0.84 && time < 3.4 ? -1 : 0,
          false,
        );
        r.tick(1 / 60);
      }
      c.control.axes(0, 0);
    }
    dirty = true;
  }
  function select(n: number) {
    eye = view.selectedIndex = n;
    zoom = 1;
    yaw = pitch = 0;
  }
  // 观察细长梢节时可只保留原装备和光源。切回玩家视角立即恢复原背景、图层与镜头。
  const background = scene.background,
    paper = new T.Color(0xcbd4c7),
    mask = cam.layers.mask;
  let isolated = false;
  for (const g of [r.model.root, r.model.rigging.air])
    g.traverse((o) => o.layers.enable(5));
  scene.traverse((o) => {
    if (o instanceof T.Light) o.layers.enable(5);
  });
  function isolate(v: boolean) {
    isolated = v;
    id("isolate").classList.toggle("lit", v);
  }
  id("isolate").onclick = () => isolate(!isolated);
  function observe() {
    save.copy(cam.position);
    q.copy(cam.quaternion);
    const p = r.pivot,
      h = r.hands?.right;
    target.copy(p);
    if (eye === 1) {
      t.at(t.length / 2, target);
      offset.copy(t.side).addScaledVector(t.axis, 0.14);
      if (t.length < 1.1) offset.set(1, 0.1, 0.12);
      offset.y += 0.11;
      offset
        .normalize()
        .multiplyScalar(t.length * (t.axis.y > 0.64 ? 1.28 : 0.88));
    }
    if (eye === 2) {
      target.copy(p);
      offset.set(-0.26, 0.026, 0.3);
    }
    if (eye === 3) {
      t.at(0.987, target);
      offset.set(-0.066, 0.012, 0.058);
    }
    if (eye === 4) {
      target.copy(t.tip).addScaledVector(t.axis, -0.019);
      offset.set(0.034, 0.017, 0.043);
    }
    if (eye === 5) {
      target.lerpVectors(t.tip, t.float, 0.5);
      offset.set(2.8, 0.2, 2);
    }
    if (eye === 6) {
      target.copy(t.float).addScaledVector(t.floatAxis, 0.156);
      // 从水面上方向下看，保留水线两侧的漂尾与漂身。
      offset.set(0.24, 0.2, 0.3);
    }
    if (eye === 7) {
      target.copy(t.lead);
      offset.set(0.03, 0.017, 0.031);
    }
    if (eye === 8) {
      target.copy(t.hook).add(a.set(0.004, -0.007, 0));
      offset.set(0.011, 0.013, 0.026);
    }
    if (eye === 9) offset.set(0, 0.46, 0.001);
    if (eye === 10) offset.set(-0.42, 0.045, 0);
    if (eye === 11) offset.set(0.42, 0.025, 0);
    if (eye === 12) offset.set(-0.2, -0.136, 0.078);
    if (eye === 13) offset.set(0.246, 0.087, -0.11);
    if (eye === 14) offset.set(-0.118, 0.043, -0.056);
    if (eye === 15) {
      if (h) target.copy(h.wrist);
      offset.set(0.26, 0.068, 0.06);
    }
    if (eye === 16) {
      target.lerp(cam.position, 0.52);
      target.y -= 0.167;
      offset.set(1.11, 0.23, -0.3);
    }
    if (eye === 17) {
      target.set(bench.x, bench.y + 0.23, bench.z);
      offset.set(-0.94, 0.32, 0.76);
    }
    if (eye === 18) {
      target.lerp(cam.position, 0.33);
      offset.set(1.29, 0.43, -0.63);
    }
    if (eye === 19 || eye === 20) {
      const left = r.hands?.left;
      if (left?.arm.root.visible) {
        if (eye === 19) target.copy(left.actual);
        else left.arm.fore.getWorldPosition(target);
      } else t.at(Math.min(1.025, t.length), target);
      if (eye === 19) offset.set(0.072, 0.026, 0.106);
      else offset.set(-0.45, 0.235, -0.21);
    }
    const spherical = new T.Spherical().setFromVector3(offset);
    spherical.theta += yaw;
    spherical.phi += pitch;
    spherical.radius *= zoom;
    cam.position
      .copy(target)
      .add(offset.setFromSpherical(spherical.makeSafe()));
    cam.lookAt(target);
    cam.updateMatrixWorld();
  }
  function plot() {
    guide.width = innerWidth;
    guide.height = innerHeight;
    function line(nodes: T.Vector3[], color: string, dots = true) {
      ctx.strokeStyle = ctx.fillStyle = color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (const v of nodes) {
        a.copy(v).project(cam);
        if (a.z > 1 || a.z < -1) continue;
        const x = innerWidth * (a.x + 1) * 0.5,
          y = innerHeight * (1 - a.y) * 0.5;
        ctx.lineTo(x, y);
        if (dots) ctx.fillRect(x - 2, y - 2, 4, 4);
      }
      ctx.stroke();
    }
    cam.updateMatrixWorld();
    // 用坐板约束髋部，画出躯干和两侧大腿的近似包络，仅供外部机位检查。
    if (eye === 16 && w.seat === "FishingBench") {
      const ring = (
        x: number,
        y: number,
        z: number,
        rx: number,
        ry: number,
        rz: number,
      ) => {
        for (const plane of [0, 1, 2]) {
          const points = Array.from({ length: 49 }, (_, i) => {
            const angle = (i * Math.PI) / 24,
              u = Math.cos(angle),
              v = Math.sin(angle);
            return new T.Vector3(
              bench.x + x + (plane === 0 ? 0 : u * rx),
              bench.y +
                bench.height +
                y +
                (plane === 1 ? 0 : (plane === 0 ? u : v) * ry),
              bench.z + z + (plane === 2 ? 0 : v * rz),
            );
          });
          line(points, "#c3f1ff", false);
        }
      };
      ctx.setLineDash([5, 3]);
      ring(0, 0.316, 0.035, 0.18, 0.322, 0.125);
      for (const side of [-1, 1]) {
        ring(side * 0.104, 0.087, -0.19, 0.085, 0.086, 0.267);
        ring(side * 0.104, 0.061, -0.41, 0.074, 0.085, 0.086);
      }
      ctx.setLineDash([]);
    }
    line(t.spine, "#f9c76f");
    line(t.nodes.slice(0, t.end + 1), "#63ffe7");
    line(path, "#eb8299", false);
    line([t.tip, t.tip.clone().add(t.force)], "#ff523c");
    if (r.hands)
      for (const g of [r.hands.right, r.hands.left]) {
        if (!g.arm.root.visible) continue;
        const v = (o: T.Object3D) => o.getWorldPosition(new T.Vector3());
        line([g.shoulder, v(g.arm.fore), v(g.arm.wrist), g.actual], "#ef7a58");
        if (r.hands.left === g && r.grip.grip > 0.99 && r.grip.guide === 0) {
          const marker = t.at(
            t.offset(r.grip.section) + r.grip.local,
            new T.Vector3(),
          );
          line([marker, g.actual], "#ff348b");
        }
        for (let i = 9; i < 24; i += 3)
          line(g.arm.bones.slice(i, i + 3).map(v), "#ebf5a0");
      }
  }
  const shape = () => {
    for (const o of [r.model.root, r.model.rigging.air, r.model.rigging.below])
      o.traverse((x) => {
        if (x instanceof T.Mesh) x.material.wireframe = wire;
      });
  };
  c.lens.before = (dt) => {
    if (index === 15) return dt;
    const h = playing ? dt * Number(speed.value) : pending;
    pending = 0;
    if (h) advance(h);
    else c.control.axes(0, 0);
    return h;
  };
  c.lens.after = () => {
    if (index === 15) return;
    if (eye) {
      override = true;
      observe();
      if (isolated && cam.position.y > level) {
        cam.layers.set(5);
        scene.background = paper;
      }
    }
    if (!guide.hidden) {
      if (playing) {
        path.push(t.tip.clone());
        if (path.length > 180) path.shift();
      }
      plot();
    }
    if (++frame % 5 === 0 || dirty) {
      dirty = false;
      const s = r.state(),
        e = t.errors();
      id("phase").textContent = s.phase;
      id("state").textContent = [
        time.toFixed(2) +
          " s　" +
          (c.metrics().quality ? "高画质" : "轻量") +
          "　" +
          w.seat,
        ...(r.hands?.left.arm.root.visible && r.grip.guide === 0
          ? [
              "第 " +
                (r.grip.section + 1) +
                " 节　行程 " +
                (1 + (r.grip.index % 4)) +
                "/4　" +
                (r.grip.grip > 0.99 ? "夹持" : "换握"),
            ]
          : []),
        "竿长 " + e.rod.toFixed(3) + " m　张力 " + e.tension.toFixed(3) + " N",
        t.release === 1
          ? "最大段误差 " + (e.max * 1000).toFixed(2) + " mm"
          : "线组整理中",
        "浸没 " +
          (1000 * Math.max(0, e.immersion)).toFixed(0) +
          " mm　倾角 " +
          e.angle.toFixed(1) +
          "°",
        "物理 " +
          s.cpu.toFixed(2) +
          " ms　含动作 " +
          s.frameCost.toFixed(2) +
          " ms",
      ].join("\n");
    }
  };
  c.lens.restore = () => {
    if (override) {
      scene.background = background;
      cam.layers.mask = mask;
      cam.position.copy(save);
      cam.quaternion.copy(q);
      cam.updateMatrixWorld();
      override = false;
    }
  };
  clip.onchange = () => {
    const n = clip.selectedIndex;
    mode.selectedIndex = n === 14 ? 2 : 0;
    select(n === 14 ? 1 : 0);
    isolate(n === 14);
    seek(n, 0);
    setPlay(n !== 15);
  };
  view.onchange = () => select(view.selectedIndex);
  slider.oninput = () => seek(index, +slider.value);
  id("step").onclick = () => {
    setPlay(false);
    pending = 1 / 60;
  };
  id("play").onclick = () => {
    if (time >= durations[index]) seek(index, 0);
    setPlay(!playing);
  };
  id("restart").onclick = () => {
    select(eye);
    seek(index, 0);
  };
  id("wire").onclick = () => {
    wire = !wire;
    shape();
    id("wire").classList.toggle("lit", wire);
  };
  id("points").onclick = () => {
    guide.hidden = !guide.hidden;
    id("points").classList.toggle("lit", !guide.hidden);
  };
  id("fold").onclick = () => {
    id("weather").hidden = !id("weather").hidden;
  };
  id("quality").onclick = () => c.command("KeyP");
  document.addEventListener("keydown", (e) => {
    if (e.code === "KeyH") {
      e.stopPropagation();
      id("fold").click();
    }
  });
  for (const [i, label] of ["晴", "阴", "暮", "雨", "夜"].entries()) {
    const b = document.createElement("button");
    b.textContent = label;
    id("sun").append(b);
    b.onclick = () =>
      c.env.preview(
        [10, 11, 18.5, 9, 22][i],
        i === 3 ? "heavy" : i === 1 ? "cloudy" : "clear",
      );
  }
  for (const [key, name, min, max, step] of [
    ["length", "竿长 m", 3.1, 3.65, 0.01],
    ["stiffness", "刚度", 0.45, 2.5, 0.05],
    ["taper", "刚度分布", 0.8, 3, 0.1],
    ["damping", "阻尼", 0.15, 0.9, 0.01],
    ["main", "主线 m", 2.9, 4, 0.01],
    ["leader", "子线 m", 0.08, 0.29, 0.01],
    ["segments", "主线分段", 10, 48, 1],
    ["steps", "子步", 1, 4, 1],
    ["buoyancy", "排水 g", 1.5, 4, 0.01],
    ["lead", "配铅 g", 0.5, 3, 0.01],
    ["drag", "水阻", 0.35, 3, 0.05],
    ["wind", "风力倍率", 0, 5, 0.1],
    ["depth", "水深 m", 0, 3, 0.05],
    ["force", "外力 N", 0, 1.4, 0.01],
  ] as const) {
    const row = document.createElement("label"),
      input = document.createElement("input"),
      out = document.createElement("output");
    row.textContent = name;
    row.append(input, out);
    id("sliders").append(row);
    Object.assign(input, {
      type: "range",
      min,
      max,
      step,
      value: key === "force" ? force : settings[key],
    });
    function update() {
      out.value = key === "depth" && +input.value === 0 ? "池底" : input.value;
    }
    update();
    input.oninput = () => {
      update();
      if (key === "force") force = +input.value;
      else t.cfg[key] = +input.value;
      if (key === "segments" || key === "length") seek(index, time);
      if (!playing) pending = 1 / 60;
    };
  }
  let drag = false;
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (eye && index !== 15) {
        e.stopImmediatePropagation();
        drag = true;
        canvas.setPointerCapture(e.pointerId);
      }
    },
    true,
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!drag) return;
      e.stopImmediatePropagation();
      yaw -= e.movementX * 0.009;
      pitch -= e.movementY * 0.009;
    },
    true,
  );
  canvas.addEventListener("lostpointercapture", () => (drag = false));
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (eye) {
        e.preventDefault();
        zoom = T.MathUtils.clamp(zoom * Math.exp(e.deltaY * 0.001), 0.044, 14);
      }
    },
    { passive: false },
  );
  c.env.preview(10, "clear");
  select(0);
  seek(9, 0);
  Object.assign(window, {
    rodLab: {
      seek,
      select,
      play: setPlay,
      mode,
      direction,
      isolate,
      step: (s: number) => (pending = s),
      focus: (x: number, y: number, z: number) => {
        yaw = x;
        pitch = y;
        zoom = z;
      },
    },
  });
}
function wait() {
  const c = (window as Window & { cabin?: Game }).cabin;
  if (!c?.metrics().full || !c.rod?.() || !c.pond())
    return requestAnimationFrame(wait);
  boot(c);
}
wait();
