import type { FileSource } from "./runtime";
import { deskLayout } from "../../src/plan";
import { targets } from "./targets";
import { angling, fishing } from "./angling";
import { writing } from "./writing";
import { atDesk, deskDuration, deskPhase, deskChairPull } from "./desk-cycle";
import { teaTrial } from "./tea";
import { painted } from "./body-paint";
import { comparison } from "./native";
import { sitClock } from "./support";
import { sampleTime, panelClearance } from "./motion";
import { palm, step, frame as handFrame } from "../../src/character-core/rig";
import * as T from "three";
import { watchFit } from "./watch-fit";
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
  const handLens = new T.PerspectiveCamera(40, 1, 0.018, 12);
  handLens.layers.enable(2);
  cam.position.set(-3, 0, 0);
  const markers = targets(scene);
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
  let watch: ReturnType<typeof watchFit> | undefined;
  let pen: ReturnType<typeof writing> | undefined;
  let tackle: ReturnType<typeof angling> | undefined;
  let tea: Awaited<ReturnType<typeof teaTrial>> | undefined;
  type RigView = Awaited<ReturnType<typeof comparison>>;
  const imported = new Map<string, RigView>();
  let native: RigView | undefined;
  function clear() {
    tackle?.dispose();
    tackle = undefined;
    tea?.dispose();
    tea = undefined;
    native?.dispose();
    native = undefined;
    for (const item of imported.values()) item.dispose();
    imported.clear();
    if (run?.A.phone) run.a.bones.HandR.add(run.A.phone.socket);
    for (const [id, a] of models) if (id !== "A") a.dispose();
    models.clear();
    watch = undefined;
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
    if (tea) tea.sample(o);
    else if (pen) pen.sample(o.t);
    else if (o.mode === "seatSwipe") {
      const slide = step(o.t, 1.39, 1.71);
      const t =
        o.t < 1.39
          ? o.t + (1.545 - 1.39) * step(o.t, 1.16, 1.39)
          : o.t > 1.71
            ? o.t - 0.155 * (1 - step(o.t, 1.71, 1.94))
            : 1.545 + slide * 0.01;
      run!.sample(t, 212, 500 - 178 * slide);
    } else
      run!.sample(
        o.mode === "rod" || tests.includes(o.mode)
          ? 0
          : sampleTime(o, coordinated),
      );

    tackle?.sample(o.t);
    if (o.mode === "across") {
      // 胸前越过中线，肘尖保持在胸廓前外侧。加入过渡，避免手从背面穿过躯干。
      const reach = step(o.t, 0.22, 2.62) * (1 - step(o.t, 3.12, 5.77));
      // 以站立时的双脚为支点。转动胸廓、右肩前送，让上臂绕过肋骨。
      const foot = (side: "L" | "R") => ({
        point: a.rig.pos("Foot" + side),
        pitch: 0,
        yaw: side === "L" ? 6 : -6,
        toe: 0,
      });
      a.sample(
        {
          clip: "idle",
          support: {
            sit: 0,
            height: 0,
            lean: 0,
            twist: 22 * reach,
            advance: 0.31 * reach,
            pelvis: 0,
            bank: 0,
            stride: 0,
            offset: new V(),
            feet: { L: foot("L"), R: foot("R") },
          },
          yaw: 10 * reach,
          pitch: 6 * reach,
          hands: {
            R: {
              at: new V(0.143, 1.285, 0.341),
              weight: reach,
              pole: new V(-0.34, -1, 0.72),
              q: handFrame(
                new V(1, 0.19, 0.22),
                new V(-0.2, -0.27, -1),
              ).multiply(palm.clone().invert()),
              arc: new V(-0.08, 0.045, 0.139),
            },
          },
        },
        o.t,
      );
      run!.eye.position.copy(a.eye());
    }
    if (o.mode === "settle") a.sample({ clip: "transition" }, sitClock(o.t));
    if (o.mode === "lap" || o.mode === "extend")
      a.sample({ clip: "seated" }, o.t);
    A.band.visible =
      !tests.includes(o.mode) || o.style === "cloth" || painted(o.style);
    if (["lap", "settle", "extend"].includes(o.mode)) A.outfit();
    a.setVisibility(true, false);
    for (const [id, b] of models)
      if (id !== "A" && (o.layout === "matrix" || o.scheme.includes(id)))
        sync(a, b);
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
    cam.near = 0.01;
    cam.far = 16;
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
    if (focus === "collar") {
      target = a.bones.Neck.getWorldPosition(new V());
      target.y -= 0.059;
      span = Math.max(0.354, (0.516 * h) / w);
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
    if (["palm", "dorsal", "finger", "handSide", "handEye"].includes(view)) {
      const at = (name: string) =>
        a.bones[name + o.side].getWorldPosition(new V());
      const tip = at("D23"),
        wrist = at("Hand"),
        base = at("D31");
      const x = base.clone().sub(wrist).normalize();
      const y = at("D21").sub(at("D51")).projectOnPlane(x).normalize();
      const normal = x
        .clone()
        .cross(y)
        .normalize()
        .multiplyScalar(o.side === "R" ? 1 : -1);
      target = base.clone().lerp(tip, 0.31);
      span = Math.max(view === "finger" ? 0.162 : 0.27, (0.3 * h) / w);
      if (view === "handEye") {
        handLens.position.copy(run!.eye.position);
        const range = handLens.position.distanceTo(target);
        handLens.aspect = w / h;
        handLens.fov = T.MathUtils.clamp(
          2 *
            T.MathUtils.radToDeg(
              Math.atan((0.48 * span) / Math.max(0.05, range)),
            ),
          16,
          95,
        );
        handLens.zoom = o.zoom;
        handLens.lookAt(target);
        handLens.updateProjectionMatrix();
        return;
      }
      // 手部局部观察采用剖切近远面，避免前景桌板、椅背和躯干遮住指腹。
      cam.near = 1.886;
      cam.far = 2.192;
      const handDirection =
        view === "handSide"
          ? y.clone().addScaledVector(normal, 0.2)
          : view === "finger"
            ? x.clone().addScaledVector(y, 0.5).addScaledVector(normal, -0.46)
            : normal
                .multiplyScalar(view === "palm" ? -1 : 1)
                .addScaledVector(y, 0.18);
      if (view === "finger" && run!.walk.seated)
        handDirection.y = Math.max(0.31, handDirection.y);
      cam.position.copy(target).addScaledVector(handDirection.normalize(), 2);
      cam.up.set(0, 1, 0);
      if (Math.abs(handDirection.y) > 0.93) cam.up.copy(x);
      cam.lookAt(target);
      cam.zoom = 1;
      cam.top = span / 2 / o.zoom;
      cam.bottom = -cam.top;
      cam.right = (cam.top * w) / h;
      cam.left = -cam.right;
      cam.updateProjectionMatrix();
      return;
    }
    if (focus === "sip") {
      target = a.bones.Head.getWorldPosition(new V()).lerp(
        a.bones.HandR.getWorldPosition(new V()),
        0.38,
      );
      target.y += 0.012;
      span = Math.max(0.55, (0.73 * h) / w);
    }
    if (focus === "hips") {
      target = a.bones.Hips.getWorldPosition(new V());
      target.z -= 0.116;
      span = Math.max(0.62, (0.96 * h) / w);
    }
    const red = view === "rodFront" || view === "rodLow";
    if (red && focus === "torso")
      span =
        Math.max(1.06, (0.89 * h) / w) /
        (view === "rodFront" ? 1.43243 : 1.43363);
    // 自由视角的截图用同一个背部投影中心，固定相机方向和每米像素数。
    if (view === "axilla" && focus === "torso")
      span = Math.max(1.06, (0.89 * h) / w) / 2.53316;
    if (view === "deskTop") {
      target.set(1.936, 0.81, 1.117);
      span = Math.max(0.947, (1.255 * h) / w);
    }
    if (view === "deskSide") {
      target.set(1.9, 0.928, 1.188);
      span = Math.max(0.978, (1.25 * h) / w);
    }
    if (view === "table") {
      target.set(1.99, 1.046, 1.05);
      span = Math.max(0.953, (1.49 * h) / w);
    }
    if (layout === "28") {
      target.set(1.938, 0.73, 1.011);
      span =
        view === "top"
          ? Math.max(1.35, (1.68 * h) / w)
          : Math.max(1.58, (1.92 * h) / w);
      if (view === "top") target.z = 1.016;
    }
    if (layout === "31" && o.mode !== "settle") {
      target.copy(A.group.position).add(new V(0, 1.29, 0));
      span = Math.max(1.26, (0.78 * h) / w);
    }
    if (layout === "32") {
      target.set(1.9, 0.857, view === "left" ? 1.216 : 1.25);
      span = Math.max(1.1, (1.38 * h) / w);
    }
    const dirs: Record<string, number[]> = {
      shoulderBack: [-0.94, 0.39, 0.87],
      armSide: [-0.74, 0.03, -1],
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
      deskTop: [0, 1, 0.012],
      deskSide: [1, 0.122, 0.146],
      rear: [-1, 1, 1],
      angle: [-0.9, 0.32, -1],
      table: [-0.41, 0.3, -1],
      tea: [0.68, 0.115, -1],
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
      seatedFit = layout === "32",
      quad = layout === "28" || seatedFit,
      normal = !top && !grid && !quad,
      arms = layout === "31",
      hands = layout === "hands",
      matrix = layout === "matrix",
      pair = layout === "pair";
    const ids =
      hands || arms
        ? ["F", "F", "F"]
        : matrix
          ? ["D", "E"]
          : pair
            ? [o.scheme.at(-1)!]
            : normal
              ? o.scheme.split("")
              : [o.scheme.at(-1)!];
    const columns = pair ? 2 : normal ? ids.length : 2,
      rows = grid || matrix || quad ? 2 : 1;
    const w = Math.floor(W / columns),
      h = Math.floor(H / rows);
    control.enabled = o.view === "free" && normal;
    floor.visible =
      (quad ||
        grid ||
        (!top && ["left", "right", "front", "back"].includes(o.view))) &&
      !tests.includes(o.mode);
    r.info.reset();
    r.setScissorTest(true);
    const current = deskPhase(o);
    const vessel =
      current.mode === "cup" || current.mode === "pot" ? tea : undefined;
    let clearance = sample(!matrix && o.motion);
    floor.position.set(run.A.group.position.x, -0.301, run.A.group.position.z);
    for (let j = 0; j < rows * columns; j++) {
      const id = ids[j % ids.length],
        a = models.get(id)!;
      if (((!normal || hands) && j) || (pair && j === 1) || (matrix && j === 2))
        clearance = sample(matrix || o.motion);
      for (const b of models.values()) b.root.visible = b === a;
      if (run.A.phone) a.bones.HandR.add(run.A.phone.socket);
      const style = seatedFit
        ? j % 2
          ? "cloth"
          : "paint"
        : pair
          ? j
            ? "cloth"
            : "clay"
          : normal || quad
            ? o.style
            : (grid ? j < 2 : j === 0)
              ? "cloth"
              : "clay";
      const clay = style !== "cloth" && !painted(style);
      const first = o.view === "eye" && normal;
      a.setVisibility(true, first || o.view === "handEye");
      a.setOutfit(clay ? "clay" : "clothed");
      // 三个机位共用同一个姿势。重复对同一副骨架应用坐姿修正会累加骨盆和肩带的旋转。
      const reuse = arms && j > 0;
      if (!reuse)
        pose(
          a,
          "HGFWP".includes(id) ? "D" : id,
          matrix ? { ...current, motion: j >= 2 } : current,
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
      const view = arms
        ? ["front", "armSide", "left"][j]
        : seatedFit
          ? j < 2
            ? "left"
            : "shoulderBack"
          : quad
            ? ["front", "left", "right", "top"][j]
            : top
              ? "top"
              : grid
                ? j % 2
                  ? "right"
                  : "left"
                : o.view;
      const camera = first ? run.eye : view === "handEye" ? handLens : cam;
      if (first) {
        run.eye.aspect = w / h;
        run.eye.zoom = tea ? o.zoom * Math.min(0.86, w / h / 2) : o.zoom;
        run.eye.layers.enable(2);
        run.eye.updateProjectionMatrix();
      } else if (!view.startsWith("watch")) frame(a, w, h, view, layout);
      let sk: T.SkeletonHelper | undefined;
      if (style === "bones" && !"HGFWP".includes(id)) {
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
          (style === "clay" || !clay)
        )
          skipEmpty(m);
        if (style === "uniform") m.material = uniform;
        if (style === "normals") m.material = normals;
        if (style === "solid") m.material = solid;
        if (style === "wire") m.material = wire;
        if (style === "heat") m.material = heat;
        if (style === "bones") m.material = ghost;
      }
      vessel?.place();
      if (native) native.model.visible = false;
      for (const item of imported.values()) item.model.visible = false;
      const actor =
        imported.get(id) ?? ("HG".includes(id) ? native : undefined);
      if (actor) {
        actor.model.visible = true;
        for (const mesh of a.meshes) mesh.visible = false;
        run.A.group.add(actor.model);
        if (!reuse)
          actor.solve(
            a,
            hands
              ? { ...current, handLayer: ["original", "bank", "refine"][j] }
              : style === current.style
                ? current
                : { ...current, style },
            style === "normals"
              ? normals
              : style === "solid"
                ? solid
                : style === "wire"
                  ? wire
                  : style === "bones"
                    ? ghost
                    : uniform,
            id !== "H",
            run.walk.seated,
            vessel,
            !clay,
            run.a,
            run.setup && !vessel
              ? { ...run.setup.paper.contact, release: run.releaseTime }
              : undefined,
            pen,
          );
      }
      if (actor) {
        const { HandL, ForeL } = actor.current;
        const axis = HandL.clone().sub(ForeL).normalize();
        const eAxis = a.rig.pos("HandL").sub(a.rig.pos("ForeL")).normalize();
        band.quaternion.premultiply(
          new T.Quaternion().setFromUnitVectors(eAxis, axis),
        );
        band.position.copy(HandL).addScaledVector(axis, -0.042);
      }
      if (!reuse) {
        if (actor && band.visible) watch!.fit(actor.wrist(band));
        else watch?.reset();
      }
      if (view.startsWith("watch")) {
        const wrist = run.piece.root;
        const center = wrist.getWorldPosition(new V());
        const rotation = wrist.getWorldQuaternion(new T.Quaternion());
        const dir =
          view === "watchFace"
            ? new V(0.13, -0.42, 1)
            : view === "watchBack"
              ? new V(-0.08, 0.23, -1)
              : atDesk(o.mode)
                ? new V(0.18, 1, 0.14)
                : new V(-0.38, -1, 0.12);
        cam.up
          .copy(view === "watchEdge" ? new V(0, 0, 1) : new V(0, 1, 0))
          .applyQuaternion(rotation);
        control.target.copy(center);
        // 伏案时从书的方向看左腕，避开胸口并为卷袖留出完整的裁剪深度。
        const depth = view === "watchEdge" && atDesk(o.mode) ? 0.59 : 0.111;
        cam.position
          .copy(center)
          .addScaledVector(dir.normalize().applyQuaternion(rotation), depth);
        cam.lookAt(center);
        cam.near = 0.01;
        cam.far = 2 * depth + 0.003;
        cam.zoom = 1;
        cam.top = Math.max(0.075, (0.102 * h) / w) / o.zoom;
        cam.bottom = -cam.top;
        cam.right = (cam.top * w) / h;
        cam.left = -cam.right;
        cam.updateProjectionMatrix();
      }
      markers.update(
        a,
        o.targets,
        run.walk.seated,
        actor?.current,
        actor?.goals,
        !!run.setup,
      );
      const x = (j % columns) * w,
        y = H - h * (1 + Math.floor(j / columns));
      r.setViewport(x, y, w, h);
      r.setScissor(x, y, w, h);
      if (style === "wire") {
        // 先写入闭合表面，避免背面的三角形和另一条手臂透过来干扰布线检查。
        const restore = actor?.model.material;
        if (actor && id !== "H") actor.model.material = actor.material(depth);
        else scene.overrideMaterial = depth;
        r.render(scene, camera);
        if (actor && restore) actor.model.material = restore;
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
      const common = atDesk(next.mode);
      const fishingTrial = next.mode in fishing;
      const action = (
        common || next.mode === "write"
          ? "read"
          : next.mode === "seatSwipe"
            ? "seatTap"
            : fishingTrial
              ? ["unfold", "fold"].includes(next.mode)
                ? "idle"
                : "relax"
              : next.mode === "across"
                ? "idle"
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
      const key =
        next.height +
        (common
          ? "shared-desk"
          : fishingTrial || next.mode === "write"
            ? next.mode
            : action);
      if (mode !== key) {
        // 同体型换动作时延续网格、材质与形态纹理的所有权。新采样器取得母版后才释放旧引用。
        if (next.height !== o.height) clear();
        const previous = run;
        tackle?.dispose();
        tackle = undefined;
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
        watch = watchFit(run.piece.root);
        if (common) tea = await teaTrial(run);
        pen = next.mode === "write" ? writing(run) : undefined;
        if (pen && next.scheme.includes("F")) {
          const chair = run.room.getObjectByName("chair");
          if (chair) chair.position.z += deskLayout.pull + deskChairPull;
        }
        if (fishingTrial)
          tackle = angling(run, next.mode as keyof typeof fishing);
        models.set("A", run.a);
        mode = key;
      }
      if (common) run!.duration = deskDuration(next.mode);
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
      if (/[HG]/.test(ids)) {
        if (next.height !== 185) throw Error("H 对照仅有 185 cm");
        native ??= await comparison();
      } else {
        native?.dispose();
        native = undefined;
      }
      for (const [id, item] of imported)
        if (!ids.includes(id)) {
          item.dispose();
          imported.delete(id);
        }
      for (const id of ids)
        if ("FWP".includes(id) && !imported.has(id))
          imported.set(id, await comparison(id as FileSource, next.height));
      for (const id of ids)
        if (!models.has(id)) {
          const a = await createInstance({
            ...(next.height === 185 ? tall : angler),
            prepare: id === "C" ? plainPrepare : splitPrepare,
            url: new URL(
              "./models/" +
                ("HGFWP".includes(id) ? "D" : id) +
                next.height +
                ".glb",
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
    markers.dispose();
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
    imported,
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
