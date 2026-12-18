import "../../main";
import { firstPersonCulling } from "../../character-core/frustum";
import * as T from "three";
import { createInstance, type Character } from "../../character-core";
import { disposeTree } from "../../character-core/assets";
import { angler, balanced } from "../../characters/angler/profile";
import { equipment } from "../../characters/angler/props";
import { sampleAction } from "../../characters/angler/actions";
import { bench, floor } from "../../walk/site";
import type { Environment } from "../../environment";
import type { watchAction } from "../../hands/action";
import type { fishingAction } from "../../rod/action";
import type { walker } from "../../walk/walker";

type Cabin = {
  metrics: () => {
    full: boolean;
    fps: number;
    calls: number;
    triangles: number;
  };
  view: (v: number) => void;
  env: Environment;
  watch: ReturnType<typeof watchAction>;
  walk: ReturnType<typeof walker>;
  rod: () => ReturnType<typeof fishingAction>;
  pond: () => { fish?: { ready: boolean } };
  inspect: () => {
    scene: T.Scene;
    cam: T.PerspectiveCamera;
    r: T.WebGLRenderer;
  };
  lens: {
    before?: (dt: number) => number;
    after?: () => void;
    restore?: () => void;
  };
};
const options = new URLSearchParams(location.search);
const version = document.querySelector<HTMLSelectElement>("#version")!,
  shot = document.querySelector<HTMLSelectElement>("#shot")!,
  meter = document.querySelector("#meter")!;
const shots = {
  down: "持竿低头",
  window: "窗前坐姿",
  room: "室内站立",
  carry: "室外携竿",
  seat: "岸边坐姿",
  wait: "坐姿持竿",
  left: "向左观察",
  right: "向右观察",
  watch: "查看腕表",
  rain: "岸边大雨",
  night: "夜间持竿",
  outside: "岸边侧视",
};
type Shot = keyof typeof shots;
for (const [key, label] of Object.entries(shots))
  shot.add(new Option(label, key));
if (options.has("clean")) document.querySelector("nav")!.hidden = true;
const next = () => new Promise<void>((ok) => requestAnimationFrame(() => ok()));
async function boot() {
  const get = () => Reflect.get(window, "cabin") as Cabin;
  while (!get()?.metrics().full || !get().rod() || !get().pond()?.fish)
    await next();
  const c = get(),
    { scene, cam, r } = c.inspect(),
    rod = c.rod(),
    walk = c.walk;
  walk.stage(bench.x, bench.z - 0.045, true);
  while (!c.pond().fish?.ready) await next();
  let cull: ReturnType<typeof firstPersonCulling> | undefined;
  let actor: Character | undefined,
    props: ReturnType<typeof equipment> | undefined,
    local: T.Scene | undefined;
  let mode = "",
    pose = 0,
    started = 0,
    animation = 0,
    elapsed = 0,
    loading = 0;
  const eye = new T.Vector3(),
    look = new T.Quaternion();
  const probe = {
    start: 0,
    cpu: 0,
    animation: 0,
    submit: 0,
    hook: undefined as (() => void) | undefined,
    end: undefined as (() => void) | undefined,
  };
  const reset = () => {
    actor?.dispose();
    actor = undefined;
    props?.dispose();
    props = undefined;
    if (local) disposeTree(local);
    local = undefined;
  };
  const lock = () => {
    cam.position.copy(eye);
    cam.quaternion.copy(look);
    cam.updateMatrixWorld();
  };
  const outfit = new AbortController();
  async function select(id: string, key: Shot) {
    if (
      !Object.hasOwn(shots, key) ||
      !["r3", "off", "full", "balanced", "frustum"].includes(id)
    )
      throw Error("无此机位或版本");
    cull?.();
    cull = undefined;
    const serial = ++loading;
    version.disabled = shot.disabled = true;
    c.lens.before = c.lens.after = c.lens.restore = undefined;
    c.view(0);
    const start = performance.now();
    if (id !== mode) {
      reset();
      if (id === "full" || id === "balanced" || id === "frustum") {
        const instance = await createInstance(
          id === "full" ? angler : balanced,
          outfit.signal,
        );
        if (serial !== loading) {
          instance.dispose();
          return;
        }
        actor = instance;
        local = new T.Scene();
        props = equipment(local);
        local.add(actor.root);
        scene.add(local);
        local.rotation.y = Math.PI;
      }
      mode = id;
    }
    const bank = !["window", "room", "watch", "carry"].includes(key);
    const indoor = key === "room" || key === "watch";
    const carry = key === "carry";
    const held = bank && key !== "seat";
    const x = bank ? bench.x : carry ? 1.61 : indoor ? 2.54 : 1.9,
      z = bank ? bench.z : carry ? -1.81 : indoor ? 2.2 : 1.34;
    const y = bank ? bench.y : floor(x, z);
    c.env.preview(
      key === "night" ? 21 : 10,
      key === "rain" ? "heavy" : "clear",
    );
    const go = (seconds: number) => {
      for (let i = 0; i < Math.round(seconds * 20); i++) rod.tick(0.05);
    };
    if (mode === "r3" && (held || carry)) {
      walk.stage(0.9, 2.4);
      cam.lookAt(0.245, 1.24, 2.31);
      walk.act();
      go(2.6);
    }
    if (key !== "window") walk.stage(x, z - (bank ? 0.045 : 0), bank);
    cam.rotation.set(-0.235, 0, 0, "YXZ");
    if (mode === "r3" && held) {
      go(0.7);
      walk.act();
      go(14.8);
      walk.act();
      go(5);
    }
    if (mode === "r3" && key === "watch") {
      c.watch.toggle();
      for (let i = 0; i < 24; i++) c.watch.tick(0.05, false);
    }
    pose = held ? 9 : carry ? 7 : key === "watch" ? 16 : indoor ? 0 : 5;
    if (local && actor && props) {
      local.position.set(x, y, z);
      actor.setVisibility(true, key !== "outside");
      if (id === "frustum" && key !== "outside")
        cull = firstPersonCulling(actor.meshes);
      const state = actor.sample(sampleAction(pose, 0), 0);
      props.update(actor.rig, pose, 0, state, true, true);
      local.traverse((o) => {
        o.layers.set(2);
        o.castShadow = false;
      });
    }
    // 四个方案共用相同的世界相机。关闭原人物时同步收起原竿及水下线。
    const hideRod = mode !== "r3" && (held || carry);
    rod.model.root.visible = !hideRod;
    rod.model.rigging.air.visible = rod.model.rigging.below.visible =
      mode === "r3" && held;
    // 取实验室第零帧眼点，向下观察时采用同一绕颈轨迹。
    const watch = key === "watch";
    eye.set(
      x + (watch ? -0.021 : held ? 0.013 : 0),
      y + (held ? 1.158 : pose === 5 ? 1.137 : watch ? 1.602 : 1.622),
      z - (held ? 0.308 : pose === 5 ? 0.357 : watch ? 0.191 : 0.197),
    );
    const pitch =
      key === "down" || key === "seat"
        ? -1.29
        : key === "left" || key === "right" || carry
          ? -1.05
          : key === "watch"
            ? -1.338
            : key === "room"
              ? -1.39
              : key === "window"
                ? -0.241
                : -0.27;
    look.setFromEuler(
      new T.Euler(
        pitch,
        key === "left" ? 0.72 : key === "right" ? -0.72 : watch ? 0.32 : 0,
        0,
        "YXZ",
      ),
    );
    cam.fov = key === "window" ? 51 : key === "watch" ? 49 : 67;
    cam.updateProjectionMatrix();
    if (key === "outside") {
      eye.set(x + 1.6, y + 1.2, z - 1.45);
      cam.position.copy(eye);
      cam.lookAt(x, y + 0.82, z - 0.26);
      look.copy(cam.quaternion);
    }
    lock();
    elapsed = 0;
    c.lens.before = (dt) => {
      probe.start = performance.now();
      lock();
      elapsed += dt;
      return dt;
    };
    c.lens.after = () => {
      const start = performance.now();
      if (actor && props) {
        const t = pose === 16 ? 0 : elapsed % 6;
        const state = actor.sample(sampleAction(pose, t), t);
        props.update(actor.rig, pose, t, state, true, true);
      }
      lock();
      cull?.(cam);
      animation = performance.now() - start;
      probe.animation = animation;
      probe.cpu = performance.now() - probe.start;
      started = performance.now();
      probe.hook?.();
    };
    c.lens.restore = () => {
      probe.end?.();
      probe.submit = performance.now() - started;
    };
    version.value = id;
    shot.value = key;
    version.disabled = shot.disabled = false;
    return {
      load: performance.now() - start,
      timing: actor?.timing,
      phase: rod.state().phase,
      watch: c.watch.state().phase,
      eye: eye.toArray(),
      look: look.toArray(),
      fov: cam.fov,
      near: cam.near,
    };
  }
  // 此入口固定姿态采样，阻止正式快捷键同时借用 R3 双臂。
  const isolate = (event: KeyboardEvent) => {
    if (
      event.target instanceof HTMLSelectElement ||
      (!event.ctrlKey && !event.metaKey)
    )
      event.stopImmediatePropagation();
  };
  window.addEventListener("keydown", isolate, true);
  const initial = await select(
    options.get("model") ?? "balanced",
    (options.get("shot") ?? "down") as Shot,
  );
  version.onchange = shot.onchange = () =>
    void select(version.value, shot.value as Shot);
  const timer = setInterval(() => {
    const m = c.metrics();
    meter.textContent =
      m.fps +
      " FPS · " +
      m.calls +
      " 次绘制 · " +
      m.triangles.toLocaleString() +
      " 面";
  }, 750);
  Object.assign(window, {
    loadLab: {
      select,
      probe,
      initial,
      r,
      get actor() {
        return actor;
      },
    },
  });
  window.addEventListener("pagehide", (e) => {
    if (e.persisted) return;
    window.removeEventListener("keydown", isolate, true);
    outfit.abort();
    clearInterval(timer);
    reset();
  });
}
void boot();
