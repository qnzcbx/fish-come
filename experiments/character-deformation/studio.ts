import { teaTrial } from "./tea";
import { comparison } from "./native";
import { sitClock } from "./support";
import { sampleTime, panelClearance } from "./motion";
import { palm } from "../../src/character-core/rig";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  createInstance,
  cacheStats,
  type Character,
} from "../../src/character-core";
import { angler, tall } from "../../src/characters/angler/profile";
import { Assets } from "../../src/startup/resources";
import { rehearsal, type Action } from "../../src/lab/figure/session";
import { angle, pose, sync, tests, defaults, type State } from "./pose";
type Run = Awaited<ReturnType<typeof rehearsal>>;
const V = T.Vector3;
// Blender 对整张皮肤导出同一组键，按材质拆出的许多子网格实际上完全不动。
function compact(m: T.SkinnedMesh, split: boolean) {
  const attrs = m.geometry.morphAttributes;
  const keys = m.morphTargetDictionary;
  if (!keys || !attrs.position) return;
  if (split) {
    // 只拆三组双侧样本。沿胸骨中线交叠，两侧同时抬起时两份之和等于原键。
    for (const key of ["Raise45", "Raise", "Raise120"]) {
      const i = keys[key];
      if (i == null) continue;
      keys[key + "L"] = i;
      keys[key + "R"] = attrs.position.length;
      delete keys[key];
      m.morphTargetInfluences!.push(0);
      for (const arr of [attrs.position, attrs.normal]) {
        if (!arr) continue;
        const l = arr[i] as T.BufferAttribute,
          r = l.clone();
        for (let j = 0; j < l.count; j++) {
          const t = T.MathUtils.smoothstep(
            m.geometry.attributes.position.getX(j),
            -0.048,
            0.048,
          );
          for (let k = j * 3; k < j * 3 + 3; k++) {
            r.array[k] *= 1 - t;
            l.array[k] *= t;
          }
        }
        arr.push(r);
      }
    }
  }
  const keep = attrs.position
    .map((p, i) =>
      p.array.some((x) => Math.abs(x) > 1e-7) ||
      (split && attrs.normal?.[i].array.some((x) => Math.abs(x) > 1e-6))
        ? i
        : -1,
    )
    .filter((i) => i >= 0);
  const entries = Object.entries(keys).filter(([, i]) => keep.includes(i));
  m.morphTargetDictionary = Object.fromEntries(
    entries.map(([k, i]) => [k, keep.indexOf(i)]),
  );
  m.morphTargetInfluences = keep.map((i) => m.morphTargetInfluences![i]);
  for (const k of ["position", "normal", "color"] as const) {
    const arr = attrs[k];
    if (!arr) continue;
    if (keep.length) attrs[k] = keep.map((i) => arr[i]);
    else delete attrs[k];
  }
}
const prepare = (split: boolean) => () => {
  const finish = angler.prepare!();
  return (m: T.SkinnedMesh) => {
    finish(m);
    compact(m, split);
  };
};
// 同一张皮肤会带上两侧的形态。只在存在有效位置或法线差的顶点读取纹理。
// 保持标准 GLB 和 CPU 权重不变，调试线框、碰撞与蒙皮点查询沿用原路径。
const patched = new WeakSet<T.Material>();
function skipEmpty(m: T.SkinnedMesh) {
  const material = m.material as T.Material,
    g = m.geometry,
    attrs = g.morphAttributes;
  if (!attrs.position?.length) return;
  if (!g.hasAttribute("shapeMask")) {
    if (attrs.position.length > 24) throw Error("形态掩码超出单精度整数范围");
    const mask = new Float32Array(g.attributes.position.count);
    for (const list of [attrs.position, attrs.normal]) {
      if (!list) continue;
      list.forEach((attr, index) => {
        const v = attr.array;
        for (let i = 0; i < mask.length; i++) {
          const j = 3 * i;
          if (
            Math.max(Math.abs(v[j]), Math.abs(v[j + 1]), Math.abs(v[j + 2])) >
            (list === attrs.position ? 1e-7 : 1e-6)
          )
            mask[i] |= 1 << index;
        }
      });
    }
    g.setAttribute("shapeMask", new T.BufferAttribute(mask, 1));
  }
  if (patched.has(material)) return;
  patched.add(material);
  const prior = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + "-shapeMask";
  material.onBeforeCompile = function (shader, r) {
    prior.call(this, shader, r);
    shader.vertexShader = "attribute float shapeMask;\n" + shader.vertexShader;
    for (const name of ["morphtarget_vertex", "morphnormal_vertex"] as const) {
      const chunk = T.ShaderChunk[name].replace(
        "morphTargetInfluences[ i ] != 0.0",
        "morphTargetInfluences[ i ] != 0.0 && (int(shapeMask) & (1 << i)) != 0",
      );
      shader.vertexShader = shader.vertexShader.replace(
        "#include <" + name + ">",
        chunk,
      );
    }
  };
  material.needsUpdate = true;
}
const splitPrepare = prepare(true),
  plainPrepare = prepare(false);
export function studio(host: HTMLElement) {
  const r = new T.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true,
  });
  host.append(r.domElement);
  r.setPixelRatio(1);
  r.setClearColor(0xd4d6d2);
  r.info.autoReset = false;
  const scene = new T.Scene(),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 16);
  cam.layers.enable(2);
  cam.position.set(-3, 0, 0);
  const control = new OrbitControls(cam, r.domElement);
  control.enablePan = false;
  const key = new T.DirectionalLight(0xfff3e1, 2.08),
    rim = new T.DirectionalLight(0xe6f5ff, 1.65);
  key.position.set(-4, 5, -3);
  rim.position.set(1, 3, 4);
  scene.add(new T.HemisphereLight(0xfffcf5, 0xb4a99c, 1.36), key, rim);
  const floor = new T.Mesh(
    new T.BoxGeometry(5, 0.6, 5),
    new T.MeshBasicMaterial({ color: 0xb9bfba }),
  );
  floor.position.y = -0.301;
  scene.add(floor);
  const uniform = new T.MeshStandardMaterial({
      color: 0xd8d9d2,
      roughness: 0.86,
    }),
    normals = new T.MeshNormalMaterial(),
    solid = new T.MeshBasicMaterial({ color: 0x27312d });
  const depth = new T.MeshBasicMaterial({
    color: 0xe5e9e4,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const wire = new T.MeshBasicMaterial({ wireframe: true, color: 0x284744 });
  const ghost = new T.MeshStandardMaterial({
    color: 0xebece7,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const heat = new T.MeshBasicMaterial();
  const pick = { value: 0 };
  heat.onBeforeCompile = (shader) => {
    shader.uniforms.boneIndex = pick;
    shader.vertexShader =
      "uniform float boneIndex;varying float strength;\n" +
      shader.vertexShader.replace(
        "#include <skinning_vertex>",
        "#include <skinning_vertex>\n strength=dot(skinWeight,vec4(equal(skinIndex,vec4(boneIndex))));",
      );
    shader.fragmentShader =
      "varying float strength;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        "diffuseColor.rgb=mix(mix(vec3(.018,.04,.1),vec3(.05,.63,.49),smoothstep(0.,.51,strength)),vec3(1.,.29,.036),smoothstep(.49,1.,strength));",
      );
  };
  const models = new Map<string, Character>();
  let run: Run | undefined,
    mode = "",
    o = { ...defaults },
    active = false,
    orbiting = false,
    dead = false;
  let tea: Awaited<ReturnType<typeof teaTrial>> | undefined;
  let native: Awaited<ReturnType<typeof comparison>> | undefined;
  function clear() {
    tea?.dispose();
    tea = undefined;
    native?.dispose();
    native = undefined;
    if (run?.A.phone) run.a.bones.HandR.add(run.A.phone.socket);
    for (const [id, a] of models) if (id !== "A") a.dispose();
    models.clear();
    run?.dispose();
    run = undefined;
    mode = "";
    r.renderLists.dispose();
  }
  function sample(coordinated = o.motion) {
    const { a, A } = run!;
    run!.eye.aspect = 16 / 9;
    run!.eye.zoom = 1;
    run!.eye.updateProjectionMatrix();
    if (A.phone) a.bones.HandR.add(A.phone.socket);
    a.setVisibility(true, false);
    // 量角时固定呼吸基帧，避免把胸廓起伏误计为另一侧响应或掌根漂移。
    run!.sample(
      o.mode === "rod" || tests.includes(o.mode)
        ? 0
        : sampleTime(o, coordinated),
    );
    if (tea) tea.sample(o.t);
    if (o.mode === "settle") a.sample({ clip: "transition" }, sitClock(o.t));
    if (o.mode === "lap" || o.mode === "extend")
      a.sample({ clip: "seated" }, o.t);
    A.band.visible = !tests.includes(o.mode);
    if (["lap", "settle", "extend"].includes(o.mode)) A.outfit();
    a.setVisibility(true, false);
    for (const [id, b] of models) if (id !== "A") sync(a, b);
    // 原角色持有道具和指腹标记。重布线会改变顶点序号，所有对照列共享同一世界空间约束。
    const phone = A.phone,
      device = run!.device;
    if (coordinated && o.mode.endsWith("Tap") && phone && device) {
      a.root.updateMatrixWorld(true);
      const mesh = a.meshes.find((m) => m.name === "Arms")!;
      const world = mesh
        .getVertexPosition(phone.pad, new V())
        .applyMatrix4(mesh.matrixWorld);
      const pad = device.root.worldToLocal(world.clone());
      const shift = panelClearance(
        pad,
        phone.target.clone().multiplyScalar(1000),
        sampleTime(o, true),
      );
      if (shift > 0) {
        pad.z += shift;
        return a.root
          .worldToLocal(device.root.localToWorld(pad))
          .sub(a.root.worldToLocal(world));
      }
    }
  }
  function frame(
    a: Character,
    w: number,
    h: number,
    view: string,
    layout: string,
  ) {
    const { A, walk } = run!,
      sit = walk.seated;
    let target = A.group.position
        .clone()
        .add(new V(0, sit ? 0.745 : 0.935, sit ? -0.24 : -0.02)),
      span = sit ? 1.61 : 2.03;
    const focus = ["25", "26"].includes(layout) ? "seat" : o.focus;
    if (focus === "seat" && !sit) span = 2.03;
    if (focus === "torso") {
      span = 1.06;
      target.y = sit ? 1 : 1.401;
      target.z -= 0.095;
    }
    if (focus === "legs") {
      span = o.mode === "extend" ? 1.45 : 1.12;
      if (o.mode === "extend") target.z -= 0.2;
      target.y = 0.503;
    }
    if (["Upper", "Fore", "Hand", "Shin", "Foot"].includes(focus)) {
      target = a.bones[focus + o.side].getWorldPosition(new V());
      span = focus === "Upper" ? 0.51 : focus === "Shin" ? 0.43 : 0.344;
    }
    if (o.mode === "settle" && focus === "seat") {
      span = 2.08;
      target.y = 0.96;
    }
    if (view === "top") {
      if (run!.setup && (focus === "seat" || layout === "25")) {
        target.z = 0.96;
        span = Math.max(1.345, (1.11 * h) / w);
      } else if (focus === "seat" || focus === "torso") {
        span = 1.12;
        target.z = A.group.position.z - 0.31;
      }
    }
    if (focus === "seat" || focus === "torso")
      span = Math.max(
        span,
        ((sit ? (focus === "seat" ? 1.17 : 0.89) : 0.87) * h) / w,
      );
    if (view === "incident" && focus === "torso") {
      span = Math.max(sit ? 0.66 : 0.7, (0.639 * h) / w);
      target.y = sit ? 1.045 : 1.4;
      target.z += sit ? 0.012 : -0.014;
    }
    // 右后斜机位与腿部问题截图保持同一仰俯和方位，局部放大仍沿同一光轴。
    if (view === "kneeSide" && focus === "seat" && sit) {
      target.y = 1.029;
      span = Math.max(1.29, (0.978 * h) / w);
    }
    if ((o.mode === "pot" || o.mode === "cup") && focus === "torso") {
      target.x += 0.224;
      target.z -= 0.074;
      span = Math.max(1.12, (1.22 * h) / w);
    }
    const red = view === "rodFront" || view === "rodLow";
    if (red && focus === "torso")
      span =
        Math.max(1.06, (0.89 * h) / w) /
        (view === "rodFront" ? 1.43243 : 1.43363);
    // 自由视角的截图用同一个背部投影中心，固定相机方向和每米像素数。
    if (view === "axilla" && focus === "torso")
      span = Math.max(1.06, (0.89 * h) / w) / 2.53316;
    const dirs: Record<string, number[]> = {
      axilla: [-0.171949, -0.371696, 1],
      rodFront: [0.82703, 1.11893, -1],
      rodLow: [0.084906, -0.727549, 1],
      kneeSide: [1, 0.165, 0.49],
      incident: [0, 1, sit ? 0.61 : 0.29],
      left: [-1, 0, 0],
      right: [1, 0, 0],
      front: [0, 0, -1],
      back: [0, 0, 1],
      top: [0, 1, 0],
      rear: [-1, 1, 1],
      angle: [-0.9, 0.32, -1],
    };
    const dir =
      view === "free"
        ? cam.position.clone().sub(control.target).normalize()
        : new V(...dirs[view]).normalize();
    cam.up.set(0, view === "top" ? 0 : 1, view === "top" ? -1 : 0);
    if (view !== "free") cam.zoom = 1;
    control.target.copy(target);
    cam.position.copy(target).addScaledVector(dir, 4);
    cam.lookAt(target);
    cam.top = span / 2 / o.zoom;
    cam.bottom = -cam.top;
    cam.right = (cam.top * w) / h;
    cam.left = -cam.right;
    cam.updateProjectionMatrix();
  }
  function draw() {
    if (!run || !active) return;
    const soft = o.light === "soft",
      edge = o.light === "edge";
    key.position.set(
      soft ? -4 : edge ? 2 : 5,
      soft ? 5 : edge ? 1 : 0.35,
      soft ? -3 : edge ? 4 : -1,
    );
    key.intensity = soft ? 2.08 : edge ? 3 : 2.45;
    rim.position.set(edge ? -3 : 1, edge ? 0 : 3, edge ? -2 : 4);
    rim.intensity = soft ? 1.65 : edge ? 1.4 : 0.48;
    const W = host.clientWidth,
      H = host.clientHeight;
    if (!W || !H) return;
    if (r.domElement.width !== W || r.domElement.height !== H)
      r.setSize(W, H, false);
    const layout = o.layout,
      grid = layout === "26",
      top = layout === "25",
      normal = !top && !grid,
      matrix = layout === "matrix",
      pair = layout === "pair";
    const ids = matrix
      ? ["D", "E"]
      : pair
        ? [o.scheme.at(-1)!]
        : normal
          ? o.scheme.split("")
          : [o.scheme.at(-1)!];
    const columns = pair ? 2 : normal ? ids.length : 2,
      rows = grid || matrix ? 2 : 1;
    const w = Math.floor(W / columns),
      h = Math.floor(H / rows);
    control.enabled = o.view === "free" && normal;
    floor.visible =
      (grid || (!top && ["left", "right", "front", "back"].includes(o.view))) &&
      !tests.includes(o.mode);
    r.info.reset();
    r.setScissorTest(true);
    let clearance = sample(!matrix && o.motion);
    floor.position.set(run.A.group.position.x, -0.301, run.A.group.position.z);
    for (let j = 0; j < rows * columns; j++) {
      const id = ids[j % ids.length],
        a = models.get(id)!;
      if ((!normal && j) || (pair && j === 1) || (matrix && j === 2))
        clearance = sample(matrix || o.motion);
      for (const b of models.values()) b.root.visible = b === a;
      if (run.A.phone) a.bones.HandR.add(run.A.phone.socket);
      const style = pair
        ? j
          ? "cloth"
          : "clay"
        : normal
          ? o.style
          : (grid ? j < 2 : j === 0)
            ? "cloth"
            : "clay";
      const clay = style !== "cloth";
      const first = o.view === "eye" && normal;
      a.setVisibility(true, first);
      a.setOutfit(clay ? "clay" : "clothed");
      pose(
        a,
        id === "H" ? "D" : id,
        matrix ? { ...o, motion: j >= 2 } : o,
        clay,
        run.walk.seated,
        clearance,
      );
      const band = run.A.band;
      band.quaternion.copy(a.rig.delta.Roll3L).multiply(palm);
      band.position
        .set(-0.042, 0, -0.0025)
        .applyQuaternion(band.quaternion)
        .add(a.rig.pos("HandL"));
      const view = top ? "top" : grid ? (j % 2 ? "right" : "left") : o.view;
      const camera = first ? run.eye : cam;
      if (first) {
        run.eye.aspect = w / h;
        run.eye.zoom = o.zoom;
        run.eye.layers.enable(2);
        run.eye.updateProjectionMatrix();
      } else frame(a, w, h, view, layout);
      let sk: T.SkeletonHelper | undefined;
      if (style === "bones" && id !== "H") {
        sk = new T.SkeletonHelper(a.root);
        sk.renderOrder = 100;
        const mat = sk.material as T.LineBasicMaterial;
        mat.depthTest = false;
        mat.vertexColors = false;
        mat.color.set(0x006660);
        scene.add(sk);
      }
      if (style === "heat")
        pick.value = a.meshes[0].skeleton.bones.findIndex(
          (b) => b.name === o.bone + o.side,
        );
      for (const m of a.meshes) {
        if (
          (id === "D" || id === "E") &&
          m.visible &&
          (style === "clay" || style === "cloth")
        )
          skipEmpty(m);
        if (style === "uniform") m.material = uniform;
        if (style === "normals") m.material = normals;
        if (style === "solid") m.material = solid;
        if (style === "wire") m.material = wire;
        if (style === "heat") m.material = heat;
        if (style === "bones") m.material = ghost;
      }
      if (native) {
        native.model.visible = id === "H";
        if (id === "H") {
          for (const mesh of a.meshes) mesh.visible = false;
          run.A.group.add(native.model);
          native.solve(
            a,
            o,
            style === "normals"
              ? normals
              : style === "solid"
                ? solid
                : style === "wire"
                  ? wire
                  : style === "bones"
                    ? ghost
                    : uniform,
          );
        }
      }
      const x = (j % columns) * w,
        y = H - h * (1 + Math.floor(j / columns));
      r.setViewport(x, y, w, h);
      r.setScissor(x, y, w, h);
      if (style === "wire") {
        // 先写入闭合表面，避免背面的三角形和另一条手臂透过来干扰布线检查。
        scene.overrideMaterial = depth;
        r.render(scene, camera);
        scene.overrideMaterial = null;
        r.autoClear = false;
      }
      r.render(scene, camera);
      r.autoClear = true;
      if (sk) {
        scene.remove(sk);
        sk.dispose();
      }
    }
    r.setScissorTest(false);
    r.domElement.dataset.frame = JSON.stringify(o);
  }
  const observer = new ResizeObserver(draw);
  observer.observe(host);
  control.addEventListener("change", () => {
    if (control.enabled && !orbiting) {
      orbiting = true;
      draw();
      orbiting = false;
    }
  });
  let chain = Promise.resolve();
  function update(next: State) {
    const load = async () => {
      if (dead) return;
      active = false;
      const drink = next.mode === "pot" || next.mode === "cup";
      const action = (
        drink
          ? "relax"
          : next.mode === "lap" ||
              next.mode === "settle" ||
              next.mode === "extend"
            ? "relax"
            : next.mode === "rod"
              ? "rodWatch"
              : tests.includes(next.mode)
                ? "idle"
                : next.mode
      ) as Action;
      const key = next.height + (drink ? next.mode : action);
      if (mode !== key) {
        // 同体型换动作时延续网格、材质与形态纹理的所有权。新采样器取得母版后才释放旧引用。
        if (next.height !== o.height) clear();
        const previous = run;
        tea?.dispose();
        tea = undefined;
        if (previous?.A.phone)
          previous.a.bones.HandR.add(previous.A.phone.socket);
        run = await rehearsal(
          scene,
          r,
          next.height === 185 ? "tall" : "balanced",
          action,
          false,
          new Assets(),
        );
        for (const [id, b] of models) if (id !== "A") run.A.group.add(b.root);
        previous?.dispose();
        if (next.mode === "pot" || next.mode === "cup")
          tea = await teaTrial(run, next.mode);
        models.set("A", run.a);
        mode = key;
      }
      const ids =
        next.layout === "matrix"
          ? "DE"
          : next.layout === "normal"
            ? next.scheme
            : next.scheme.slice(-1);
      if (run!.A.phone) run!.a.bones.HandR.add(run!.A.phone.socket);
      for (const [id, a] of models)
        if (id !== "A" && !ids.includes(id)) {
          a.dispose();
          models.delete(id);
        }
      if (ids.includes("H")) {
        if (next.height !== 185) throw Error("H 对照仅有 185 cm");
        native ??= await comparison();
      } else {
        native?.dispose();
        native = undefined;
      }
      for (const id of ids)
        if (!models.has(id)) {
          const a = await createInstance({
            ...(next.height === 185 ? tall : angler),
            prepare: id === "C" ? plainPrepare : splitPrepare,
            url: new URL(
              "./models/" + (id === "H" ? "D" : id) + next.height + ".glb",
              location.href,
            ).href,
          });
          run!.A.group.add(a.root);
          models.set(id, a);
        }
      if (dead) {
        clear();
        return;
      }
      o = next;
      active = true;
      draw();
    };
    const pending = chain.then(load);
    chain = pending.catch(() => {});
    return pending;
  }
  function dispose() {
    dead = true;
    active = false;
    observer.disconnect();
    control.dispose();
    clear();
    for (const m of [
      heat,
      uniform,
      normals,
      solid,
      ghost,
      depth,
      wire,
      floor.material,
      floor.geometry,
    ])
      m.dispose();
    r.dispose();
    r.domElement.remove();
  }
  return {
    r,
    models,
    scene,
    cam,
    get tea() {
      return tea;
    },
    get native() {
      return native;
    },
    get run() {
      return run!;
    },
    get state() {
      return o;
    },
    sample,
    draw,
    update,
    clear,
    dispose,
    cacheStats,
    angle,
  };
}
export type Studio = ReturnType<typeof studio>;
