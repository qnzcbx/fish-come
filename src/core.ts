import * as T from "three";
import { weathering } from "./environment/wetness";
import { precipitation } from "./environment/precipitation";
import { dust } from "./environment/dust";
import { environment } from "./environment";
import { watchAction } from "./hands/action";
import { props } from "./life/motion";
import { lamp } from "./objects/lamp";

import { tackle, bouquet, frame } from "./objects/keepsakes";
import { curtains, room } from "./world/room";
import { white } from "./world/white";
import { cabin, desk } from "./world/cabin";
import { loadPlants } from "./world/marsh";
import { nursery } from "./world/grove/forest";
import { soil } from "./world/yard";
import { pond } from "./world/pond";
import { palette } from "./rendering/palette";
import { lighting } from "./rendering/light";
import { finish } from "./rendering/finish";
import { fixed } from "./walk/collision";
import * as site from "./walk/site";
import { wires } from "./walk/debug";
import { controller } from "./player";
import { reset } from "./model";
import { footprints } from "./plan";

export function start(
  canvas: HTMLCanvasElement,
  panel: HTMLElement,
  stats: HTMLElement,
  hint: HTMLButtonElement,
  watchButton: HTMLButtonElement,
  phoneButton: HTMLButtonElement,
  notice: HTMLElement,
  fail: (msg: string) => void,
) {
  const r = new T.WebGLRenderer({ canvas, antialias: true });
  r.shadowMap.enabled = true;
  r.shadowMap.type = T.PCFShadowMap;
  r.shadowMap.autoUpdate = false;
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(49, 1, 0.012, 300);
  const opt = new URLSearchParams(location.search),
    dev = import.meta.env.DEV;
  const block = dev && opt.has("white");
  r.info.autoReset = false;
  let exterior: ReturnType<typeof pond> | undefined,
    rig: ReturnType<typeof lighting> | undefined;
  let switchLamp: ReturnType<typeof lamp> | undefined;
  let furniture: ReturnType<typeof room>, cloth: T.MeshStandardMaterial;
  const env = environment(),
    warm = new T.Color(0x836642),
    cold = new T.Color(0x131b28);
  let wet: (() => void) | undefined;
  const rain = block ? null : precipitation(scene, env);
  const draft = new T.Vector4();
  const particles = block ? null : dust(scene, env);
  const lab = location.pathname.endsWith("/environment-lab.html");
  if (dev && opt.has("hour")) env.preview(Number(opt.get("hour")));
  if (dev && opt.has("weather"))
    env.weather.set(
      opt.get("weather") as import("./environment/weather").Climate,
      true,
    );
  if (opt.has("no-flash")) env.weather.allowFlash = false;
  let revision = -1;
  let night = false,
    on = true,
    quality = opt.get("q") !== "low",
    ready = false,
    disposed = false,
    open = false;
  const post = finish(r, cam, env),
    control = controller(cam, canvas, command, apply, hint, block);
  let overlay: ReturnType<typeof wires> | undefined,
    cpu = 0,
    ticks = 0,
    shadows = 0;
  const walk = control.walk;
  const watch = watchAction(
    cam,
    control,
    watchButton,
    phoneButton,
    canvas,
    notice,
    () => ready && !block,
    env,
  );
  // 监听点跟随相机，声音仅由用户手势解锁。
  cam.add(Object.assign(new T.Object3D(), { name: "listener-anchor" }));
  scene.add(cam);
  function size() {
    const scale = quality
      ? Math.min(1.5, devicePixelRatio, 1920 / innerWidth)
      : Math.min(1, devicePixelRatio, 960 / innerWidth);
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
    r.setPixelRatio(scale);
    r.setSize(innerWidth, innerHeight, false);
    exterior?.invalidate();
  }
  function lightingState() {
    const forced = revision !== env.revision;
    revision = env.revision;
    const d = env.sky.dark;
    night = d > 0.61;
    furniture?.(d);
    cloth?.emissive
      .copy(warm)
      .lerp(cold, d)
      .multiplyScalar(1 - env.sky.cloud * 0.38);
    switchLamp?.(on, d);
    exterior?.setNight(d);
    if (forced) exterior?.invalidate();
    for (const o of roof) o.visible = true;
    rig?.mode(env, forced);
  }
  function part(name: string) {
    const o = scene.getObjectByName(name);
    if (!o) throw Error(name);
    return o;
  }
  function pose(value: boolean, amount = Number(value)) {
    open = value;
    walk.use.pose(amount);
  }
  function apply(kind: string, amount: number, done: boolean) {
    if (kind === "lamp") {
      on = !!amount;
      walk.use.syncLamp(on);
      switchLamp?.(on, env.sky.dark);
    }
    if (kind === "door") {
      part("door").rotation.y = (amount * Math.PI) / 2;
      open = amount > 0;
    }
    if (kind === "window") {
      part("sash-1").rotation.y = walk.use.values.window * 1.44;
      part("sash1").rotation.y = -walk.use.right * 1.44;
    }
    if (kind === "drawer") part("drawer").position.z = 0.825 + amount * 0.315;
    if (kind === "tackle") part("tackle-lid").rotation.x = -amount * 1.62;
    if (done) {
      exterior?.invalidate();
      r.shadowMap.needsUpdate = true;
    }
  }
  function command(code: string) {
    if (!ready) return;
    if (code === "KeyB") return watch.toggle("phone");
    if (code === "KeyT") return watch.toggle();
    if (code === "Escape") return watch.cancel();
    if (watch.life?.active() && code === "KeyE") return watch.life.sip();
    if (watch.active()) {
      if (
        code === "KeyR" ||
        (dev && (code === "KeyF" || /^Digit[1-9]$/.test(code)))
      )
        watch.cancel(true);
      else if (code === "KeyO" || (code === "KeyL" && watch.life?.active()))
        return;
    }
    if (code === "KeyR" && (dev || walk.seated)) control.preset(0);
    if (code === "KeyG" && exterior) exterior.fall.toggle();
    if (code === "KeyC" && dev && !block) {
      if (!overlay) overlay = wires(scene, walk);
      overlay.toggle();
    }
    if (!dev && !lab) return;
    if (code === "KeyH") panel.hidden = !panel.hidden;
    if (code === "KeyF") control.toggle();
    if (code === "KeyN") {
      env.preview(night ? 10 : 21);
      lightingState();
    }
    if (code === "KeyU") env.clock.live();
    if (code === "KeyL") {
      walk.use.run(walk.use.lamp);
    }
    if (code === "KeyO" && !block && walk.seated) pose(!open);
    if (code === "KeyP") {
      quality = !quality;
      exterior?.setQuality(quality);
      rig?.shadows(quality);
      size();
    }
    if (/^Digit[1-9]$/.test(code)) control.preset(Number(code.slice(-1)) - 1);
  }
  function click(e: MouseEvent) {
    if (e.target instanceof HTMLButtonElement) command(e.target.value);
  }
  panel.addEventListener("click", click);
  window.addEventListener("resize", size);
  let last = performance.now(),
    begin = last,
    count = 0,
    fps = 0,
    frames = 0;
  function metrics() {
    return {
      width: canvas.width,
      height: canvas.height,
      fps,
      frames,
      completed,
      calls: r.info.render.calls,
      triangles: r.info.render.triangles,
      textures: r.info.memory.textures,
      geometries: r.info.memory.geometries,
      night,
      on,
      quality,
      free: control.free,
      cpu,
      ticks,
      shadows,
      probes: rig?.probes(),
      hour: env.clock.hour,
      reflections: exterior?.updates(),
      leaves: exterior?.fall.stats(),
      open,
    };
  }
  const gl = r.getContext() as WebGL2RenderingContext;
  const pending: WebGLSync[] = [];
  let completed = 0;
  function tick(t: number) {
    while (pending.length) {
      const result = gl.clientWaitSync(pending[0], 0, 0);
      if (result === gl.TIMEOUT_EXPIRED) break;
      gl.deleteSync(pending.shift()!);
      completed++;
      if (completed === 1) canvas.dataset.ready = "true";
      count++;
    }
    if (pending.length >= 2) return;
    const dt = Math.max(0, Math.min(0.1, (t - last) / 1000)),
      start = performance.now();
    control.tick(dt);
    cpu += performance.now() - start;
    ticks++;
    env.update(dt);
    draft.set(
      env.time,
      walk.use.values.window,
      walk.use.right,
      env.weather.vector.length(),
    );
    wet?.();
    rain?.update(quality);
    particles?.update((walk.use.values.window + walk.use.right) * 0.5);
    lightingState();
    watch.tick(dt, night);
    overlay?.update();
    if (r.shadowMap.needsUpdate) shadows++;
    last = t;
    if (exterior) {
      exterior.time.value = env.time;
      exterior.rain.value = env.weather.rain;
      exterior.fall.update(
        dt,
        exterior.time.value,
        env.weather.vector,
        exterior.leaf,
      );
      exterior.wind.value = exterior.plantTime.value = exterior.time.value;
    }
    r.info.reset();
    const { x, y, z } = cam.position;
    const inside = x > 0 && x < 6 && z > 0 && z < 5 && y > 0 && y < 3;
    // 离开有灯的室内后逐渐适应月光，坐姿仍用原曝光。
    const outside = Math.max(-x, x - 6, -z, z - 5);
    r.toneMappingExposure =
      1 + env.sky.dark * 1.28 * T.MathUtils.smoothstep(outside, 0, 1.48);
    for (const o of roof) o.visible = !inside || r.shadowMap.needsUpdate;
    if (
      (quality ||
        (env.weather.glass > 0.003 &&
          Math.abs(z) < 5 &&
          Math.abs(x - 1.9) < 5)) &&
      !block
    )
      post.draw(scene, quality);
    else r.render(scene, cam);
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (fence) pending.push(fence);
    gl.flush();
    frames++;
    if (t - begin >= 650) {
      fps = Math.round((10000 * count) / (t - begin)) / 10;
      begin = t;
      count = 0;
      if (!panel.hidden)
        stats.textContent = [
          control.free
            ? "自由"
            : walk.seated
              ? "坐姿"
              : walk.state().posture === "walking"
                ? "行走"
                : "站立",
          night ? "夜间" : "白天",
          on ? "灯开" : "灯关",
          quality ? "高" : "轻量",
          canvas.width + "×" + canvas.height,
          fps + " FPS",
          r.info.render.calls + " calls",
          r.info.render.triangles + " tris",
        ].join(" · ");
    }
  }
  const roof: T.Object3D[] = [];
  const debug = {
    env,
    command,
    watch,
    walk,
    site,
    fixed,
    control,
    inspect: dev || lab ? () => ({ scene, cam, r, T, exterior }) : undefined,
    view(i: number, n = false, l = true, opened = false) {
      watch.cancel(true);
      control.preset(i);
      env.preview(n ? 21 : 10);
      walk.use.syncLamp(l);
      on = l;
      lightingState();
      if (!block) pose(opened);
    },
    metrics,
    footprints,
    sweep() {
      const samples = [];
      for (let i = 0; i <= 36; i++) {
        pose(i > 0, i / 36);
        samples.push(
          ["door", "sash-1", "sash1", "drawer", "tackle-lid"].map((name) =>
            debug.bounds(name),
          ),
        );
      }
      pose(false);
      return samples;
    },
    camera: () => [...cam.position.toArray(), ...cam.quaternion.toArray()],
    bounds(name: string) {
      const a = new T.Box3(),
        pt = new T.Vector3();
      scene.updateMatrixWorld(true);
      // 未翻起的动态页不占据空间，只测量当前参与显示的实体。
      part(name).traverseVisible((o) => {
        if (!(o instanceof T.Mesh) || o.material.transparent) return;
        const attr = o.geometry.attributes.position;
        for (let i = 0; i < attr.count; i++)
          a.expandByPoint(
            pt.fromBufferAttribute(attr, i).applyMatrix4(o.matrixWorld),
          );
      });
      return [a.min.toArray(), a.max.toArray()];
    },
  };
  async function load() {
    if (block) white(scene);
    else {
      r.toneMapping = T.ACESFilmicToneMapping;
      r.toneMappingExposure = 1;
      const [k, stock, plants, dirt] = await Promise.all([
        palette(),
        nursery(),
        loadPlants(),
        soil(),
      ]);
      if (disposed) {
        for (const m of [stock.skin.bark, stock.skin.leaves]) {
          for (const t of Object.values(m))
            if (t instanceof T.Texture) t.dispose();
          m.dispose();
        }
        stock.atlas.dispose();
        plants.dispose();
        dirt.dispose();
        for (const o of Object.values(k))
          if (o instanceof T.Material || o instanceof T.Texture) o.dispose();
        return;
      }
      cabin(scene, k);
      post.bind(scene, k.glass);
      desk(scene, k);
      furniture = room(scene, k, plants);
      cloth = curtains(scene, k, draft);
      watch.bind(props(scene, k, part("radio")), () => {
        r.shadowMap.needsUpdate = true;
        exterior?.invalidate();
      });
      switchLamp = lamp(scene, k);
      tackle(scene, k);
      frame(scene, k);
      bouquet(scene, k);
      walk.use.bind(scene);
      exterior = pond(scene, env, k, stock, plants, dirt);
      exterior.water.name = "pond";
      wet = weathering(scene, env);
      rig = lighting(scene, r);
      exterior.setQuality(quality);
      rig.shadows(quality);
    }
    size();
    control.preset(0);
    lightingState();
    scene.children.forEach((o) => {
      if (o.name === "pitch") roof.push(o);
    });
    ready = true;
    if (!block) watch.prepare();
    if (dev || lab) Object.assign(window, { cabin: debug });

    r.setAnimationLoop(tick);
  }
  load().catch((e) => {
    console.error(e);
    fail(String(e));
  });
  return () => {
    disposed = true;
    ready = false;
    r.setAnimationLoop(null);
    overlay?.dispose();
    watch.dispose();
    control.dispose();
    if (dev || lab) Reflect.deleteProperty(window, "cabin");
    panel.removeEventListener("click", click);
    window.removeEventListener("resize", size);
    pending.forEach((f) => gl.deleteSync(f));
    rain?.dispose();
    particles?.dispose();
    post.dispose();
    rig?.dispose();
    exterior?.water.dispose();
    exterior?.release();
    const resources = new Set<T.BufferGeometry | T.Material | T.Texture>();
    scene.traverse((o) => {
      if (o instanceof T.Mesh) {
        resources.add(o.geometry);
        for (const m of [o.material].flat()) {
          resources.add(m);
          // 物理材质编译时注入的共享查找表不在材质贴图列表中。
          if (m instanceof T.MeshStandardMaterial && r.properties.has(m)) {
            const { uniforms } = r.properties.get(m) as {
              uniforms?: Record<string, T.IUniform>;
            };
            const lut = uniforms?.dfgLUT?.value;
            if (lut instanceof T.Texture) resources.add(lut);
          }
          for (const v of Object.values(m))
            if (v instanceof T.Texture) resources.add(v);
          if (m instanceof T.ShaderMaterial)
            for (const u of Object.values(m.uniforms))
              if (u.value instanceof T.Texture) resources.add(u.value);
        }
      }
      if (o instanceof T.InstancedMesh || o instanceof T.Light) o.dispose();
    });
    resources.forEach((o) => o.dispose());
    scene.clear();
    reset();
    // 同一画布重新挂载时，三维占位纹理要求关闭上次二维上传留下的翻转和预乘。
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    r.dispose();
  };
}
