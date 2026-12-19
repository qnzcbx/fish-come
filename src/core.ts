import { Assets, Work } from "./startup/resources";
import { begin as startPhase, measure, trace, mark } from "./startup/trace";
import * as T from "three";
import { weathering } from "./environment/wetness";
import { precipitation } from "./environment/precipitation";
import { dust } from "./environment/dust";
import { environment } from "./environment";
import { watchAction } from "./hands/action";
import { props } from "./life/motion";
import { lamp } from "./objects/lamp";

import { tackle, bouquet, frame } from "./objects/keepsakes";
import { curtains, room, stool } from "./world/room";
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
import { footprints, deskLayout, deskEyeZ, tallEyeOffset } from "./plan";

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
  const pool = new Assets(),
    background = new Work();
  const r = measure(
    "renderer",
    () => new T.WebGLRenderer({ canvas, antialias: true }),
  );
  const statsTrace = trace(r);
  const endBase = startPhase("world");
  r.shadowMap.enabled = true;
  r.shadowMap.type = T.PCFShadowMap;
  r.shadowMap.autoUpdate = false;
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(49, 1, 0.012, 300);
  const opt = new URLSearchParams(location.search),
    dev = import.meta.env.DEV;
  delete canvas.dataset.ready;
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
  let rain: ReturnType<typeof precipitation> | undefined;
  const draft = new T.Vector4();
  const particles = block ? null : dust(scene, env);
  const pondLab = location.pathname.endsWith("/pond-lab.html");
  const rodLab = location.pathname.endsWith("/rod-lab.html");
  let rod: ReturnType<typeof import("./rod/action").fishingAction> | undefined;
  const lens: {
    before?: (dt: number) => number;
    after?: () => void;
    restore?: () => void;
  } = {};
  const lab =
    rodLab || pondLab || location.pathname.endsWith("/environment-lab.html");
  let aquatic:
    ReturnType<typeof import("./pond/system").underwater> | undefined;
  let requested = false;
  function preparePond() {
    if (requested || !exterior || disposed) return;
    requested = true;
    const lake = exterior;
    void pool
      .request("water-world", () => import("./pond/system"))
      .then(async ({ underwater, prepareBasin }) => {
        if (disposed) return;
        const basin = await prepareBasin(pool);
        if (disposed) return;
        aquatic = underwater(
          basin,
          r,
          cam,
          lake,
          env,
          pool,
          (x, z, size) => watch.life?.sound.mix?.ambient.fish(x, z, size),
          lab || opt.has("profile") || dev ? opt : new URLSearchParams(),
        );
        mark("basin");
      })
      .catch((error) => {
        if (!disposed) console.warn("水域暂不可用", error);
      });
  }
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
  const selection =
    lab ||
    location.pathname.endsWith("/character-load.html") ||
    opt.get("character") === "r3"
      ? "r3"
      : opt.get("character") === "tall"
        ? "tall"
        : "balanced";
  const watch = watchAction(
    cam,
    control,
    watchButton,
    phoneButton,
    canvas,
    notice,
    () => ready && !block,
    env,
    scene,
    r,
    selection,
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
  function progress(text: string) {
    const message = canvas.parentElement?.querySelector(".loading span");
    if (message) message.textContent = text;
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
    if (kind === "drawer") part("drawer").position.z = deskLayout.drawerZ + amount * deskLayout.drawerTravel;
    if (kind === "tackle") part("tackle-lid").rotation.x = -amount * 1.62;
    if (done) {
      exterior?.invalidate();
      r.shadowMap.needsUpdate = true;
    }
  }
  function command(code: string) {
    if (!ready && (disposed || code !== "KeyP" || !(dev || lab))) return;
    if (code === "KeyB") return watch.toggle("phone");
    if (code === "KeyT") return watch.toggle();
    if (code === "Escape") {
      if (!watch.active()) walk.cancel();
      return watch.cancel();
    }
    if (dev && (code === "KeyF" || /^Digit[1-9]$/.test(code))) rod?.reset();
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
    if (code === "KeyR" && (dev || walk.seat === "DeskSeat")) {
      control.preset(0);
      // 复位按键与下一次渲染之间也保持同一眼点，避免一次输入出现两个视角。
      if (watch.avatar) watch.avatar.update(0);
      else if (!watch.legacy() && selection !== "r3") {
        cam.position.z = deskEyeZ;
        if (selection === "tall") cam.position.y += tallEyeOffset;
      }
    }
    if (code === "KeyG" && exterior) exterior.fall.toggle();
    if (code === "KeyC" && dev && !block) {
      if (!overlay) overlay = wires(scene, walk);
      overlay.toggle();
    }
    if (!dev && !lab) return;
    if (/^Digit[2-9]$/.test(code)) completeRoom();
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
    if (code === "KeyO" && !block && walk.seat === "DeskSeat") pose(!open);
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
      full,
      remaining: background.size,
      programs: r.info.programs?.length,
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
  let completed = 0,
    stable = false,
    settled = false,
    full = false;
  function completeRoom() {
    if (settled || !ready) return;
    background.flush();
    settled = true;
    if (!block) {
      walk.use.bind(scene);
      r.shadowMap.needsUpdate = true;
    }
    mark("details");
  }
  const previous = new T.Quaternion(),
    look = new T.Vector3();
  function buildDetails(dt: number) {
    if (settled || completed < 2) return;
    cam.getWorldDirection(look);
    const moving = previous.angleTo(cam.quaternion) > 0.03;
    previous.copy(cam.quaternion);
    // 高速转身只需补齐装饰。机位直切在切换前同步完成，几何主体从不延后。
    const focus = look.z > 0.3 ? "south" : look.x > 0 ? "east" : "west";
    if (look.z > -0.28 || control.free) return completeRoom();
    background.step(
      dt,
      moving || watch.active() || env.weather.rain > 0.4,
      focus,
      !walk.seated || Math.abs(look.x) > 0.35,
    );
    if (!background.size) completeRoom();
  }
  const playerEye = new T.Vector3();
  function tick(t: number) {
    while (pending.length) {
      const result = gl.clientWaitSync(pending[0], 0, 0);
      if (result === gl.TIMEOUT_EXPIRED) break;
      gl.deleteSync(pending.shift()!);
      completed++;
      if (completed === 1) {
        mark("gpu");
        canvas.dataset.ready = "true";
        if (!block) {
          watch.prepare(pool);
          pool
            .request("rod", () => import("./rod/action"))
            .then((m) => {
              if (disposed || !exterior) return;
              rod = m.fishingAction(
                scene,
                cam,
                canvas,
                control,
                watch,
                env,
                exterior,
                () => aquatic,
              );
            })
            .catch(() => {
              if (!disposed) watch.tell("钓具未能载入");
            });
        }
      }
      count++;
    }
    if (pending.length >= 2) return;
    const dt = Math.max(0, Math.min(0.1, (t - last) / 1000)),
      start = performance.now();
    const actionDt = lens.before?.(dt) ?? dt;
    control.tick(actionDt);
    cpu += performance.now() - start;
    ticks++;
    env.update(dt);
    buildDetails(dt);
    if (completed >= 2 && !stable) {
      stable = true;
      mark("stable");
    }
    if (!full && settled && (block || watch.inspect())) {
      mark("all");
      full = true;
    }
    draft.set(
      env.time,
      walk.use.values.window,
      walk.use.right,
      env.weather.vector.length(),
    );
    wet?.();
    // 晴天不分配 5.4 万条雨线。首次有降水或檐滴时一次建好，随后随小屋复用。
    if (
      !block &&
      !rain &&
      (env.weather.rain > 0.003 ||
        env.weather.wet > 0.045 ||
        env.weather.drain > 0.005)
    )
      rain = precipitation(scene, env);
    rain?.update(quality);
    particles?.update((walk.use.values.window + walk.use.right) * 0.5);
    lightingState();
    watch.tick(actionDt, night);
    rod?.tick(actionDt);
    playerEye.copy(cam.position);
    watch.dress(scene, rod?.bodyYaw, playerEye, actionDt);
    lens.after?.();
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
    if (!block && stable && (full || z < 0 || pondLab)) preparePond();
    const inside = x > 0 && x < 6 && z > 0 && z < 5 && y > 0 && y < 3;
    // 离开有灯的室内后逐渐适应月光，坐姿仍用原曝光。
    const outside = Math.max(-x, x - 6, -z, z - 5);
    r.toneMappingExposure =
      1 + env.sky.dark * 1.28 * T.MathUtils.smoothstep(outside, 0, 1.48);
    for (const o of roof) o.visible = !inside || r.shadowMap.needsUpdate;
    const direct = aquatic?.update(
      dt,
      quality,
      !control.free && !walk.seated ? walk.state().speed : 0,
    );
    if (direct) r.render(direct, cam);
    else if (
      (quality ||
        (env.weather.glass > 0.003 &&
          Math.abs(z) < 5 &&
          Math.abs(x - 1.9) < 5)) &&
      !block
    )
      post.draw(scene, quality);
    else r.render(scene, cam);
    lens.restore?.();
    if (rod?.bodyYaw !== undefined && !cam.position.equals(playerEye)) {
      cam.position.copy(playerEye);
      cam.updateMatrixWorld();
    }
    statsTrace.frame();
    if (!frames) mark("submit");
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
    pond: () => aquatic,
    rod: () => rod,
    lens,
    env,
    command,
    watch,
    walk,
    site,
    fixed,
    control,
    inspect:
      dev || lab || opt.has("profile")
        ? () => ({ scene, cam, r, T, exterior })
        : undefined,
    view(i: number, n = false, l = true, opened = false) {
      if (i) completeRoom();
      watch.cancel(true);
      rod?.reset();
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
  endBase();
  async function load() {
    if (block) white(scene);
    else {
      r.toneMapping = T.ACESFilmicToneMapping;
      r.toneMappingExposure = 1;
      const endAssets = startPhase("assets");
      const [k, stock, plants, dirt] = await Promise.all([
        palette(pool),
        nursery(pool, quality),
        loadPlants(pool),
        soil(pool),
      ]);
      endAssets();
      if (disposed) return;
      await pool.pause();
      progress("布置窗前书桌");
      measure("cabin", () => cabin(scene, k));
      post.bind(scene, k.glass);
      await pool.pause();
      measure("desk", () => desk(scene, k));
      furniture = measure("room", () => room(scene, k, plants, background));
      await pool.pause();
      cloth = measure("curtains", () => curtains(scene, k, draft));
      await pool.pause();
      watch.bind(
        measure("props", () => props(scene, k, part("radio"))),
        () => {
          r.shadowMap.needsUpdate = true;
          exterior?.invalidate();
        },
      );
      await pool.pause();
      switchLamp = measure("lamp", () => lamp(scene, k));
      measure("tackle", () => tackle(scene, k));
      measure("frame", () => frame(scene, k));
      measure("bouquet", () => bouquet(scene, k));
      stool(scene, k, true);
      const slot = new T.Mesh(
        new T.CylinderGeometry(0.048, 0.048, 1.036, 12),
        new T.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          depthWrite: false,
          colorWrite: false,
        }),
      );
      slot.name = "rodSlot";
      slot.position.set(site.rack.x, site.rack.y + 0.518, site.rack.z);
      scene.add(slot);
      measure("picking", () => walk.use.bind(scene));
      await pool.pause();
      progress("准备池岸与林木");
      exterior = measure("pond", () =>
        pond(scene, env, k, stock, plants, dirt),
      );
      exterior.water.name = "pond";
      await pool.pause();
      wet = measure("weathering", () => weathering(scene, env));
      rig = measure("lights", () => lighting(scene, r));
      exterior.setQuality(quality);
      rig.shadows(quality);
    }
    size();
    control.preset(0);
    progress("点亮临水小屋");
    await rig?.warm(cam, pool.signal, quality);
    if (disposed) return;
    lightingState();
    scene.children.forEach((o) => {
      if (o.name === "pitch") roof.push(o);
    });
    ready = true;
    mark("input");

    if (dev || lab || opt.has("profile"))
      Object.assign(window, { cabin: debug });

    r.setAnimationLoop(tick);
  }
  load().catch((e) => {
    if (disposed) return;
    dispose();
    console.error(e);
    fail(String(e));
  });
  return dispose;
  function dispose() {
    if (disposed) return;
    disposed = true;
    pool.cancel();
    background.dispose();
    delete canvas.dataset.ready;
    ready = false;
    r.setAnimationLoop(null);
    overlay?.dispose();
    const paper = watch.paperMaps;
    rod?.dispose();
    watch.dispose();
    control.dispose();
    if (Reflect.get(window, "cabin") === debug)
      Reflect.deleteProperty(window, "cabin");
    panel.removeEventListener("click", click);
    window.removeEventListener("resize", size);
    pending.forEach((f) => gl.deleteSync(f));
    rain?.dispose();
    particles?.dispose();
    aquatic?.dispose();
    post.dispose();
    rig?.dispose();
    exterior?.water.dispose();
    if (exterior) {
      exterior.water.removeFromParent();
      exterior.water.geometry.dispose();
    }

    const resources = new Set<T.BufferGeometry | T.Material | T.Texture>();
    scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Line) {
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
    for (const tex of paper) resources.delete(tex);
    resources.forEach((o) => o.dispose());
    pool.dispose(resources);
    scene.clear();
    reset();
    // 同一画布重新挂载时，三维占位纹理要求关闭上次二维上传留下的翻转和预乘。
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    statsTrace.dispose();
    r.dispose();
    // 当前渲染器独占上下文。Three 的内部深度材质可能仍留有程序，重挂同一画布前释放底层句柄。
    gl.useProgram(null);
    for (const program of r.info.programs ?? [])
      if (program.program) program.destroy();
  }
}
