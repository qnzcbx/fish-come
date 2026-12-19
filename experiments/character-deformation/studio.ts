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
import { angle, pose, sync, defaults, type State } from "./pose";
type Run = Awaited<ReturnType<typeof rehearsal>>;
const V = T.Vector3;
// Blender 对整张皮肤导出同一组键，按材质拆出的许多子网格实际上完全不动。
function compact(m: T.SkinnedMesh) {
  const attrs = m.geometry.morphAttributes;
  const keys = m.morphTargetDictionary;
  if (!keys || !attrs.position) return;
  const keep = attrs.position
    .map((p, i) => (p.array.some((x) => Math.abs(x) > 1e-7) ? i : -1))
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
const prepare = () => {
  const finish = angler.prepare!();
  return (m: T.SkinnedMesh) => {
    finish(m);
    compact(m);
  };
};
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
  function clear() {
    if (run?.A.phone) run.a.bones.HandR.add(run.A.phone.socket);
    for (const [id, a] of models) if (id !== "A") a.dispose();
    models.clear();
    run?.dispose();
    run = undefined;
    mode = "";
    r.renderLists.dispose();
  }
  function sample() {
    const { a, A } = run!;
    if (A.phone) a.bones.HandR.add(A.phone.socket);
    a.setVisibility(true, false);
    run!.sample(o.mode === "rod" ? 0 : o.t);
    if (o.mode === "lap") a.sample({ clip: "seated" }, o.t);
    A.band.visible = !["cycle", "joint"].includes(o.mode);
    if (o.mode === "lap") A.outfit();
    a.setVisibility(true, false);
    for (const [id, b] of models) if (id !== "A") sync(a, b);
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
    const focus = layout === "normal" ? o.focus : "seat";
    if (focus === "seat" && !sit) span = 2.03;
    if (focus === "torso") {
      span = 1.06;
      target.y = sit ? 1 : 1.401;
      target.z -= 0.095;
    }
    if (focus === "legs") {
      span = 1.12;
      target.y = 0.503;
    }
    if (["Upper", "Fore", "Hand", "Shin", "Foot"].includes(focus)) {
      target = a.bones[focus + o.side].getWorldPosition(new V());
      span = focus === "Upper" ? 0.51 : focus === "Shin" ? 0.43 : 0.344;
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
    const dirs: Record<string, number[]> = {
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
    const W = host.clientWidth,
      H = host.clientHeight;
    if (!W || !H) return;
    if (r.domElement.width !== W || r.domElement.height !== H)
      r.setSize(W, H, false);
    const layout = o.layout,
      grid = layout === "26",
      top = layout === "25",
      normal = !top && !grid;
    const ids = normal ? o.scheme.split("") : [o.scheme.at(-1)!];
    const columns = normal ? ids.length : 2,
      rows = grid ? 2 : 1;
    const w = Math.floor(W / columns),
      h = Math.floor(H / rows);
    control.enabled = o.view === "free" && normal;
    floor.visible =
      (grid || (!top && ["left", "right", "front", "back"].includes(o.view))) &&
      !["joint", "cycle"].includes(o.mode);
    r.info.reset();
    r.setScissorTest(true);
    sample();
    floor.position.set(run.A.group.position.x, -0.301, run.A.group.position.z);
    for (let j = 0; j < rows * columns; j++) {
      const id = ids[j % ids.length],
        a = models.get(id)!;
      if (!normal && j) sample();
      for (const b of models.values()) b.root.visible = b === a;
      if (run.A.phone) a.bones.HandR.add(run.A.phone.socket);
      const style = normal
        ? o.style
        : (grid ? j < 2 : j === 0)
          ? "cloth"
          : "clay";
      const clay = style !== "cloth";
      a.setOutfit(clay ? "clay" : "clothed");
      pose(a, id, o, clay, run.walk.seated);
      const view = top ? "top" : grid ? (j % 2 ? "right" : "left") : o.view;
      frame(a, w, h, view, layout);
      let sk: T.SkeletonHelper | undefined;
      if (style === "bones") {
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
        if (style === "wire") m.material = wire;
        if (style === "heat") m.material = heat;
        if (style === "bones") m.material = ghost;
      }
      const x = (j % columns) * w,
        y = H - h * (1 + Math.floor(j / columns));
      r.setViewport(x, y, w, h);
      r.setScissor(x, y, w, h);
      r.render(scene, cam);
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
      const action: Action =
        next.mode === "lap"
          ? "relax"
          : next.mode === "rod"
            ? "rodWatch"
            : next.mode === "joint" || next.mode === "cycle"
              ? "idle"
              : next.mode;
      const key = next.height + action;
      if (mode !== key) {
        clear();
        run = await rehearsal(
          scene,
          r,
          next.height === 185 ? "tall" : "balanced",
          action,
          false,
          new Assets(),
        );
        models.set("A", run.a);
        mode = key;
      }
      const ids =
        next.layout === "normal" ? next.scheme : next.scheme.slice(-1);
      if (run!.A.phone) run!.a.bones.HandR.add(run!.A.phone.socket);
      for (const [id, a] of models)
        if (id !== "A" && !ids.includes(id)) {
          a.dispose();
          models.delete(id);
        }
      for (const id of ids)
        if (!models.has(id)) {
          const a = await createInstance({
            ...(next.height === 185 ? tall : angler),
            prepare: id === "C" ? prepare : angler.prepare,
            url: new URL("./models/" + id + next.height + ".glb", location.href)
              .href,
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
    for (const m of [heat, ghost, wire, floor.material, floor.geometry])
      m.dispose();
    r.dispose();
    r.domElement.remove();
  }
  return {
    r,
    models,
    scene,
    cam,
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
