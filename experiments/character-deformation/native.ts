import * as T from "three";
import { fabric, dynamicCloth } from "./fabric";
import { wristSection } from "./watch-fit";
import { loadRig, type FileSource } from "./runtime";
import type { writing } from "./writing";
import { bodyPaint, painted } from "./body-paint";
import { readHandBank, fingersFor, type Sheet } from "./hand-layer";
import { rodGrip } from "./angling";
import { finish } from "../../src/characters/angler/finish";
import { skinPalette, skinPoint } from "./palette";
import type { Character } from "../../src/character-core";
import {
  V,
  Q,
  X,
  up,
  axis,
  frame,
  front,
  hinge,
  swing,
} from "../../src/character-core/rig";
import { tests, type State } from "./pose";
import { seatProgress, standingHeight, standingShare } from "./support";
import { seatEdge, seatSurface } from "./seat-surface";
import { atDesk } from "./desk-cycle";
import { step } from "../../src/character-core/rig";
import type { teaTrial } from "./tea";
type Tea = Awaited<ReturnType<typeof teaTrial>>;

type NativePose = {
  positions: Float32Array;
  joints: Float32Array;
  skinMatrices: Float64Array;
};
type Native = {
  createPoser(
    data: object,
  ): (rest: object, id: string, o: object) => NativePose;
};
// 仅在选中 H 时请求本机内存中的原生求解器和配对数据。H 不参与游戏资产加载。
export async function comparison(source: FileSource | "H" = "H", height = 185) {
  const url = "http://127.0.0.1:5869/";
  const [{ createPoser }, layout, bin] = await Promise.all([
    import(/* @vite-ignore */ url + "pose.mjs") as Promise<Native>,
    fetch(url + "layout").then((r) => r.json()) as Promise<{
      jointNames: string[];
      counts: Record<string, number>;
      layout: Record<string, [string, number, number]>;
    }>,
    fetch(url + "mesh").then((r) => r.arrayBuffer()),
  ]).catch(() => {
    throw Error(
      "H185 需要本机服务。在实验目录运行 node local-h185.mjs --serve 后重新选择。",
    );
  });
  const types = {
    Float32Array,
    Float64Array,
    Uint8Array,
    Uint16Array,
    Uint32Array,
    Int32Array,
    Int16Array,
    Int8Array,
  };
  const data = Object.fromEntries(
    Object.entries(layout.layout).map(([k, [name, offset, n]]) => [
      k,
      new types[name as keyof typeof types](bin, offset, n),
    ]),
  );
  const { jointNames: names } = layout;
  const imported =
    source === "H"
      ? undefined
      : await loadRig(source, height, names, data.parents);
  if (imported) Object.assign(data, imported.arrays);
  const solver = createPoser({ ...data, jointNames: names });
  const id = Object.fromEntries(names.map((n, i) => [n, i]));
  const joint = names.map((_, i) => new V().fromArray(data.joints, i * 3));
  const bind = names.map((_, i) =>
    new Q().fromArray(data.rotations, i * 4).normalize(),
  );
  const delta = names.map(() => new Q()),
    pos = names.map(() => new V());
  const channels = new Float64Array(names.length * 9),
    euler = new T.Euler(0, 0, 0, "ZYX");
  const geo = new T.BufferGeometry();
  const attr = new T.BufferAttribute(
    new Float32Array(data.positions),
    3,
  ).setUsage(T.DynamicDrawUsage);
  geo.setAttribute("position", attr);
  geo.setIndex(new T.BufferAttribute(data.triangles, 1));
  const model: T.Mesh<T.BufferGeometry, T.Material> = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ color: 0xd8d9d2, roughness: 0.86 }),
  );
  const own = model.material as T.MeshStandardMaterial;
  own.color.set(0xd39e7b);
  const line = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ depthTest: false, color: 0x006660 }),
  );
  const links = names.flatMap((_, i) =>
    data.parents[i] >= 0 && data.parents[i] !== i ? [data.parents[i], i] : [],
  );
  const segments = new T.BufferAttribute(new Float32Array(links.length * 3), 3);
  line.geometry.setAttribute("position", segments);
  line.renderOrder = 100;
  line.frustumCulled = model.frustumCulled = false;
  line.layers.enable(2);
  model.layers.enable(2);
  model.add(line);
  const weights = new T.MeshBasicMaterial({ vertexColors: true });
  const color = new T.BufferAttribute(new Float32Array(attr.count * 3), 3);
  geo.setAttribute("color", color);
  const corrections: Record<string, string> = {
    Upper: "upperarm",
    Humerus: "upperarm_twistCor_01",
    bicep: "upperarm_bicep",
    tricep: "upperarm_tricep",
    pectoral: "clavicle_pec",
    Fore: "lowerarm",
    Hand: "hand",
    Clav: "clavicle",
    Thigh: "thigh",
    Shin: "calf",
    Foot: "foot",
    Elbow: "lowerarm_correctiveRoot",
    Scapula: "clavicle_scap",
    Roll1: "lowerarm_twist_01",
    Roll2: "lowerarm_twist_02",
    Roll3: "lowerarm_twist_02",
    Knee: "calf_correctiveRoot",
  };
  let heatKey = "";
  const current: Record<string, V> = {};
  const difference: Record<string, number> = {};
  const errors: Record<string, number> = {};
  const all = geo.index!;
  const eye = new T.BufferAttribute(
    new Uint32Array(
      Array.from({ length: all.count / 3 }, (_, i) => i * 3)
        .filter(
          (i) =>
            data.positions[3 * all.getX(i) + 1] < joint[id.neck_01].y - 0.03 ||
            Math.abs(data.positions[3 * all.getX(i)]) > 0.153,
        )
        .flatMap((i) => [all.getX(i), all.getX(i + 1), all.getX(i + 2)]),
    ),
    1,
  );
  const faceFree = new T.BufferGeometry();
  faceFree.setIndex(eye);
  faceFree.setAttribute("position", attr);
  faceFree.setAttribute("color", color);
  // 预研只在已有 H 内存对照内改变蒙皮位置，不写出人体或求解表。
  const skin = {
    offsets: data.offsets,
    jointIds: data.jointIds,
    weights: data.weights,
  };
  const bodyEase = new T.BufferAttribute(
    new Float32Array(attr.count * 3),
    3,
  ).setUsage(T.DynamicDrawUsage);
  const press = seatSurface(data.positions, skin, bodyEase);
  // 垂臂时上臂内侧压住胸壁。以绑定腋褶为分界，分别压平背阔肌外侧及肱三头内缘。
  // 在衣片接触计算之前完成，彩绘、成衣和白模共用相同体表。
  const underarm: { i: number; dx: number; dz: number }[] = [];
  const size = height / 185;
  for (let i = 0; i < attr.count; i++) {
    const x = data.positions[3 * i] / size,
      y = data.positions[3 * i + 1] / size,
      z = data.positions[3 * i + 2] / size;
    const width = Math.abs(x);
    const close =
      step(width, 0.094, 0.151) *
      (1 - step(width, 0.221, 0.285)) *
      step(y, 1.25, 1.353) *
      (1 - step(y, 1.398, 1.461)) *
      (1 - step(Math.abs(z + 0.033), 0.041, 0.096));
    if (!close) continue;
    const side = step(width, 0.168, 0.204) * 2 - 1;
    underarm.push({
      i,
      dx: Math.sign(x) * side * close * 0.012 * size,
      dz: close * 0.002 * Math.tanh((z + 0.033) / 0.035) * size,
    });
  }
  let compressed = false;
  let deskSeat = false;
  const empty = { ...data, positions: new Float32Array(0) };
  const palette = skinPalette(names.length);
  let gpu: T.BufferGeometry | undefined, cropped: T.BufferGeometry | undefined;
  let bindBytes = 0;
  const outfit = new T.Group();
  const clothSources = new Set<T.Material>();
  model.add(outfit);
  const colors: Record<string, string> = {
    Shirt: "e7d9c8",
    ShirtStand: "e7d9c8",
    ShirtCollar: "e7d9c8",
    ShirtSeams: "c7b294",
    ShirtButtons: "f6e9d2",
    Pants: "736658",
    PantsSeams: "463c35",
    ShoeLeather: "4e3527",
    ShoeSole: "382821",
    ShoeLaces: "91735b",
    ShoeWelt: "75533b",
  };
  let adjust: ReturnType<typeof fabric> | undefined;
  function dress() {
    if (!imported?.clothes.length) throw Error("请先在 Blender 中构建 F 成衣");
    const paint = finish();
    for (const part of imported.clothes) {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.BufferAttribute(part.positions, 3));
      g.setAttribute("normal", new T.BufferAttribute(part.normals, 3));
      if (part.uv) g.setAttribute("uv", new T.BufferAttribute(part.uv, 2));
      if (part.uv1) g.setAttribute("uv1", new T.BufferAttribute(part.uv1, 2));
      g.setIndex(new T.BufferAttribute(part.triangles, 1));
      bindBytes += palette.attach(g, part.skin);
      const mat = new T.MeshStandardMaterial();
      mat.name = colors[part.name.replace(/[LR]$/, "")] ?? "74675e";
      const sample = new T.SkinnedMesh(g, mat);
      sample.name = part.name;
      paint(sample);
      clothSources.add(mat);
      clothSources.add(sample.material);
      const piece = new T.Mesh(
        g,
        palette.material(sample.material, dynamicCloth(part.name)),
      );
      piece.name = part.name;
      piece.frustumCulled = false;
      piece.layers.enable(2);
      outfit.add(piece);
    }
    adjust = fabric(imported.body, imported.clothes, outfit.children, height);
  }
  function nativeGPU() {
    const g = new T.BufferGeometry();
    g.setAttribute(
      "position",
      new T.BufferAttribute(new Float32Array(data.positions), 3),
    );
    g.setIndex(all);
    if (imported) {
      g.setAttribute("normal", new T.BufferAttribute(imported.body.normals, 3));
      if (imported.body.uv)
        g.setAttribute("uv", new T.BufferAttribute(imported.body.uv, 2));
    } else g.computeVertexNormals();
    g.setAttribute("color", color);
    g.setAttribute("fEase", bodyEase);
    bindBytes = palette.attach(g, skin);
    cropped = new T.BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes))
      cropped.setAttribute(name, attr);
    cropped.setIndex(eye);
    return g;
  }
  const atNative = (n: string, p: Float32Array) =>
    new V().fromArray(p, 3 * id[n]);

  const bone = (n: string) => joint[id[n]];
  const paint =
    source === "F"
      ? [bodyPaint(bone, false), bodyPaint(bone, true)]
      : undefined;
  const bank = source === "F" ? await readHandBank() : undefined;
  const layers = bank
    ? { L: fingersFor(bank, bone, "L"), R: fingersFor(bank, bone, "R") }
    : undefined;
  const vector = (a: string, b: string) => bone(b).clone().sub(bone(a));
  const at = (n: string) => pos[id[n]];
  // 以世界空间增量为输入，换回 H 各自的父骨坐标和绑定轴。只有原生接口边界使用欧拉角。
  function aim(n: string, q: Q) {
    const i = id[n],
      parent = data.parents[i];
    delta[i].copy(q);
    if (parent < 0 || parent === i) {
      pos[i].copy(joint[i]);
      return;
    }
    const p = delta[parent],
      b = bind[i];
    pos[i]
      .copy(joint[i])
      .sub(joint[parent])
      .applyQuaternion(p)
      .add(pos[parent]);
    const local = b
      .clone()
      .invert()
      .multiply(p.clone().invert())
      .multiply(q)
      .multiply(b);
    euler.setFromQuaternion(local, "ZYX");
    channels.set([euler.x, euler.y, euler.z], 9 * i + 3);
  }
  // 原生 H 的足底基面和两套导出文件有毫米级偏差，取各自脚底的实际最低点。
  let soleY = Infinity;
  for (let i = 1; i < data.positions.length; i += 3)
    soleY = Math.min(soleY, data.positions[i]);
  const handleOffset = new V(),
    goals: Record<string, V> = {};
  function retarget(
    a: Character,
    o: State,
    seated: boolean,
    actor: Character,
    tea?: Tea,
    page?: Sheet,
    pen?: ReturnType<typeof writing>,
  ) {
    const surface = o.match === "surface" && !tests.includes(o.mode);
    const locked = surface || o.match === "contact";
    const shaft = surface ? rodGrip(o.mode, actor.state.limbs.R) : undefined;
    const { load, amount } = seatProgress(o, seated);
    // 匹配方向与匹配手脚用于诊断。只有表面接触模式才按自身骨长和服装调整支点。
    const support = o.ground && surface;
    const stand = support ? standingShare(o, seated, amount) : 0;
    const settle = support ? load : 0;
    const reading = atDesk(o.mode) || o.mode === "write";
    const sip = surface && o.mode === "cup" && tea ? tea.atLips : 0;
    const shoe = outfit.visible;
    const extension =
      o.mode === "extend"
        ? step(o.t, 0.54, 2.48) * (1 - step(o.t, 3.12, 5.38))
        : 0;
    // 髋高由自身的骨长与支撑面决定。穿裤子不再给骨盆加一层悬空的厚度。
    const ankle = (side: "L" | "R") => {
      const p = a.rig.pos("Foot" + side);
      if (support) {
        const floor =
          bone(side === "L" ? "foot_l" : "foot_r").y +
          (shoe ? 0.02463 : -soleY);
        p.y =
          floor + (p.y + 0.018846 - floor) * (side === o.side ? extension : 0);
        if (o.mode !== "settle")
          p.x += (side === "L" ? 1 : -1) * (shoe ? 0.046 : 0.011) * stand;
      }
      return p;
    };
    handleOffset.set(0, 0, 0);
    const r = a.rig,
      d = r.delta;
    channels.fill(0);
    aim("root", new Q());
    const pelvic = d.Hips.clone().multiply(axis(X, -11 * settle));
    aim("pelvis", pelvic);
    const targetHip = r.pos("ThighL").lerp(r.pos("ThighR"), 0.5);
    if (stand) {
      const half = vector("thigh_r", "thigh_l")
        .multiplyScalar(0.5)
        .applyQuaternion(pelvic);
      const y = Math.min(
        ...(["L", "R"] as const).map((s) => {
          const h = s === "L" ? "_l" : "_r",
            off = half.clone().multiplyScalar(s === "L" ? 1 : -1);
          return (
            standingHeight(
              targetHip.clone().add(off),
              ankle(s),
              vector("thigh" + h, "calf" + h),
              vector("calf" + h, "foot" + h),
            ) - off.y
          );
        }),
      );
      targetHip.y += (y - targetHip.y) * stand;
    }
    targetHip.y += settle * (0.0105 + 0.004 * extension);
    const pelvis = at("pelvis");
    const shift = targetHip
      .sub(
        vector("pelvis", "thigh_l")
          .lerp(vector("pelvis", "thigh_r"), 0.5)
          .applyQuaternion(pelvic),
      )
      .sub(pelvis);
    pelvis.add(shift);
    shift
      .applyQuaternion(bind[0].clone().invert())
      .toArray(channels, id.pelvis * 9);
    const back = ["Spine", "Spine", "Chest", "Chest", "Thorax"];
    function trunk(correction: Q) {
      for (const [i, n] of back.entries())
        aim("spine_0" + (i + 1), correction.clone().multiply(d[n]));
    }
    trunk(new Q());
    if (locked) {
      // 两个胸廓的肩中心相对骨盆有不同的前后偏移。用脊柱弧先接近肩带中心，再解独立锁骨。
      const target = r.pos("UpperL").lerp(r.pos("UpperR"), 0.5).sub(pelvis);
      const source = at("spine_01");
      for (const s of ["L", "R"]) {
        const h = "_" + s.toLowerCase();
        aim("clavicle" + h, d["Clav" + s]);
        aim("upperarm" + h, new Q());
      }
      const base = source.clone().sub(pelvis);
      const chord = at("upperarm_l")
        .clone()
        .lerp(at("upperarm_r"), 0.5)
        .sub(source);
      const q = swing(chord, target.sub(base));
      trunk(
        new Q().slerp(
          q,
          Math.min(1, 0.168 / Math.max(q.angleTo(new Q()), 1e-6)),
        ),
      );
    }
    // 腰段随骨盆后转，胸段渐向前卷。读书保留抬起的下颌，饮茶的头角仍取自杯沿动作。
    const relaxed = o.mode === "idle" || o.mode === "settle" ? stand : 0;
    if (settle || relaxed) {
      const curve = reading ? [-15, -7, 1, 9, 15] : [-14, -6, 0, 7, 11];
      for (const [i, n] of back.entries()) {
        const q = delta[id["spine_0" + (i + 1)]].clone();
        if (settle) q.slerp(d[n].clone().multiply(axis(X, curve[i])), settle);
        if (relaxed) q.slerp(d[n].clone().multiply(axis(X, 2)), relaxed);
        aim("spine_0" + (i + 1), q);
      }
    }
    const neck = d.Neck.clone().multiply(
      axis(X, settle * ((reading ? 16 : 9) - sip * 9)),
    );
    aim("neck_01", neck);
    aim("neck_02", neck);
    aim("head", d.Head);
    // 嘴唇参考取 H185 中矢面轮廓的唇缝。端杯阶段才移动物件和握点，杯托阶段沿用原始世界锚。
    if (sip && tea) {
      const lip = new V(0, -0.0135, 0.1208)
        .applyQuaternion(delta[id.head])
        .add(at("head"));
      handleOffset
        .copy(lip)
        .sub(a.root.worldToLocal(tea.rim()))
        .multiplyScalar(sip);
      tea.place(
        a.root
          .localToWorld(handleOffset.clone())
          .sub(a.root.localToWorld(new V())),
      );
    }
    const watch: Record<string, string> = {};
    for (const side of ["L", "R"] as const) {
      const h = side === "L" ? "_l" : "_r";
      const layer = layers?.[side](o, page?.release);
      const pageHand =
        page &&
        !pen &&
        /^(next|prev|pinch|cross|drop)$/.test(o.mode) &&
        side === (o.mode === "prev" ? "L" : "R");
      const refined = source !== "F" || o.handLayer === "refine";
      const wrist = "hand" + h,
        upper = "upperarm" + h,
        fore = "lowerarm" + h;
      aim("clavicle" + h, d["Clav" + side]);
      if (locked) {
        const v = vector("clavicle" + h, upper).applyQuaternion(
          d["Clav" + side],
        );
        const turn = swing(v, r.pos("Upper" + side).sub(at("clavicle" + h)));
        aim("clavicle" + h, turn.multiply(d["Clav" + side]));
      }
      if (settle || relaxed) {
        const sign = side === "L" ? 1 : -1;
        // 锁骨随胸廓前送和下沉，保留原动作中左右肩独立的前伸量。
        const q = delta[id["clavicle" + h]].clone();
        if (settle)
          q.slerp(
            d["Clav" + side]
              .clone()
              .premultiply(axis(up, -sign * (reading ? 12 : 8)))
              .premultiply(axis(front, -sign * 5)),
            settle,
          );
        if (relaxed)
          q.slerp(
            d["Clav" + side].clone().premultiply(axis(up, -sign * 9)),
            relaxed,
          );
        aim("clavicle" + h, q);
      }
      // 由 H 的绑定屈曲平面和 D 的伸屈方向构造基变换，四肢独立。末端模式保留 H 骨长。
      for (const arm of [true, false]) {
        const [u, l, t] = arm
          ? [upper, fore, wrist]
          : ["thigh" + h, "calf" + h, "foot" + h];
        const [U, L, T] = (
          arm ? ["Upper", "Fore", "Hand"] : ["Thigh", "Shin", "Foot"]
        ).map((n) => n + side);
        const ab = vector(u, l),
          bc = vector(l, t),
          A = r.pos(U),
          B = r.pos(L),
          C = r.pos(T);
        if (arm && shoe && surface) {
          // 指腹落在裤腿外侧，抬腕量随手掌接近同侧膝盖渐入。离开膝盖便交回接触目标。
          const off = C.clone().sub(r.pos("Shin" + side));
          const rest =
            step(off.y, 0.058, 0.1) *
            (1 - step(off.y, 0.148, 0.221)) *
            (1 - step(Math.abs(off.z + 0.11), 0.04, 0.095)) *
            (1 - step(Math.abs(off.x), 0.05, 0.102));
          C.y +=
            load * rest * (height === 180 ? 0.047 : 0.044) +
            load * rest * (o.mode === "extend" ? 0.003 : 0);
          if (o.mode === "settle")
            C.y += 0.047 * step(amount, 0.8, 0.956) * (1 - load);
          const hanging =
            (1 - step(Math.abs(C.x), 0.28, 0.38)) *
            (1 - step(Math.abs(C.y - r.pos("Thigh" + side).y), 0.14, 0.29)) *
            (1 - step(Math.abs(C.z), 0.15, 0.24));
          C.x += (side === "L" ? 1 : -1) * 0.012 * hanging * (1 - load);
          C.y += 0.02 * hanging * (1 - load);
        }
        // 把握持中心从旧掌长换算到新掌长。手指和物体共享同一个世界空间参考。
        const palmTo = arm
          ? frame(
              r.link(T, "D31" + side),
              r.link("D51" + side, "D21" + side),
            ).multiply(
              frame(
                vector(t, "middle_01" + h),
                vector("pinky_01" + h, "index_01" + h),
              ).invert(),
            )
          : new Q();
        const palmTurn = d[T].clone().multiply(palmTo);
        if (arm && layer) palmTurn.multiply(layer.load);
        const sign = side === "L" ? 1 : -1;
        // 参考 27 号视频 8.1–8.7 秒与 22.7 秒。手背略朝前，拇指在前，手腕顺着裤缝下垂。
        const loosePalm = axis(up, -sign * 16 * relaxed)
          .multiply(axis(front, sign * 10 * relaxed))
          .multiply(axis(X, 5 * relaxed));
        if (arm && relaxed) palmTurn.premultiply(loosePalm);
        const grasp = new V();
        if (surface && arm) {
          const hold =
            o.mode === "cup" || o.mode === "pot"
              ? side === "R"
                ? step(Math.min(o.t, 6 - o.t), 0.3, 0.98)
                : 0
              : /next|prev|pinch|cross|drop/.test(o.mode)
                ? pageHand
                  ? step(o.t, 0.51, 1.12) * (1 - step(o.t, 1.99, 2.48))
                  : 0
                : /Phone|Tap|rod|fold|Line|lap/.test(o.mode)
                  ? 1
                  : 0;
          grasp
            .copy(r.pos("D31" + side))
            .sub(C)
            .sub(vector(t, "middle_01" + h).applyQuaternion(palmTurn))
            .clampLength(0, 0.014)
            .multiplyScalar(hold * 0.8);
          if (shaft && side === "R") grasp.add(shaft.wrist);
          C.add(grasp);
        }
        aim(u, new Q());
        const start = at(u);
        if (locked) {
          if (support && !arm) C.copy(ankle(side));
          const drop = new V();
          if (arm && relaxed) {
            // 先布置上臂贴近肋侧，再按两段骨长垂下。肘尖在腕后，腕的外移量由裤腿留量决定。
            const scale = height / 185;
            drop.set(sign * (0.056 + 0.002 * sign) * scale, 0, -0.032 * scale);
            drop.y = -Math.sqrt(ab.lengthSq() - drop.lengthSq());
            const reach = new V(
              sign * (shoe ? 0.254 : 0.234) * scale,
              0,
              start.z + (0.018 + 0.005 * sign) * scale,
            );
            reach.y =
              start.y +
              drop.y -
              Math.sqrt(
                bc.lengthSq() -
                  (reach.x - start.x - drop.x) ** 2 -
                  (reach.z - start.z - drop.z) ** 2,
              );
            C.lerp(reach, relaxed);
            C.x += sign * 0.018 * 4 * relaxed * (1 - relaxed);
          }
          if (arm && side === "R") C.add(handleOffset);
          const pole = B.clone().sub(A);
          if (shoe && surface) {
            // 腋下给折叠的袖片留空。只更改肘极向量，握持目标和骨长不动。
            const s = side === "L" ? 1 : -1;
            if (arm) {
              const margin = 1 - step(s * B.x, 0.219, 0.324);
              const flex = step(C.distanceTo(start), 0.483, 0.56);
              const hanging =
                (1 -
                  step(Math.abs(C.y - r.pos("Thigh" + side).y), 0.14, 0.29)) *
                (1 - step(Math.abs(C.z), 0.15, 0.24));
              pole.x += s * margin * (0.103 - 0.041 * flex + 0.035 * hanging);
            }
          }
          if (arm && relaxed) pole.lerp(drop, relaxed);
          if (!arm && stand)
            pole.lerp(new V((side === "L" ? 1 : -1) * 0.11, 0, 1), stand);
          const hip = hinge(start, C, ab.length(), bc.length(), pole);
          A.copy(start);
          B.copy(hip);
        }
        goals[T] = C.clone();
        const p = B.clone().sub(A).normalize(),
          v = C.clone().sub(B).normalize();
        const near = front.clone().applyQuaternion(d[U]);
        // 用肘轴确定肱骨轴向旋转。伸直时不依赖接近零的叉积。
        const bend = ab
          .clone()
          .normalize()
          .cross(bc.clone().normalize())
          .cross(ab)
          .normalize();
        if (!arm || bend.lengthSq() < 0.4) bend.copy(front);
        const du = frame(p, near).multiply(frame(ab, bend).invert());
        const dl = frame(v, front.clone().applyQuaternion(d[L])).multiply(
          frame(bc, bend.clone().applyQuaternion(swing(ab, bc))).invert(),
        );
        aim(u, du);
        aim(l, dl);
        if (arm) {
          const digits = ["thumb", "index", "middle", "ring", "pinky"];
          const to = palmTo;
          aim(t, palmTurn);
          for (const [k, n] of digits.entries()) {
            if (k) aim(n + "_metacarpal" + h, delta[id[t]]);
            for (let j = 1; j <= 3; j++) {
              const first = Math.min(j, 2);
              const native = vector(
                n + "_0" + first + h,
                n + "_0" + (first + 1) + h,
              ).applyQuaternion(to);
              const segment = "D" + (k + 1);
              const align = swing(
                native,
                r.link(segment + first + side, segment + (first + 1) + side),
              );
              const digit = n + "_0" + j + h;
              const rotated = d[segment + j + side]
                .clone()
                .multiply(align)
                .multiply(to);
              if (relaxed) rotated.premultiply(loosePalm);
              if (surface && j <= 2) {
                // 先对齐掌面，再以掌心为原点校准近、中节，保留远节自然弯曲和指长。
                aim(digit, rotated);
                const end = n + "_0" + (j + 1) + h;
                const finger = r
                  .pos(segment + (j + 1) + side)
                  .sub(r.pos(T))
                  .applyQuaternion(loosePalm)
                  .add(at(t))
                  .sub(grasp);
                const change = swing(
                  vector(digit, end).applyQuaternion(rotated),
                  finger.sub(at(digit)),
                );
                rotated.premultiply(
                  new Q().slerp(
                    change,
                    Math.min(
                      0.67,
                      0.19 / Math.max(1e-6, change.angleTo(new Q())),
                    ),
                  ),
                );
              }
              aim(
                digit,
                layer ? layer.adapt(rotated, palmTurn, k, j) : rotated,
              );
            }
            const pinch =
              pageHand && k < 2
                ? step(o.t, 0.92, 1.18) *
                  (1 - step(o.t, page.release - 0.018, page.release + 0.125))
                : 0;
            const close =
              refined && surface && (side === "R" || pageHand)
                ? pen && k < 3
                  ? step(Math.min(o.t, 3.97 - o.t), 0.64, 1)
                  : shaft
                    ? k < 2
                      ? 0
                      : 1
                    : tea
                      ? step(Math.min(o.t, 6 - o.t), 0.62, 1)
                      : pinch
                : 0;
            if (close && (tea || shaft || page || pen)) {
              // 沿原指背方向弯曲，不伸长指节。接触后锁定在把手的局部空间，松手时反向退出。
              const [start, mid, end] = [1, 2, 3].map((i) => n + "_0" + i + h);
              const A = at(start),
                B = at(mid);
              function pageSites(sheet: Sheet) {
                // 正反面各保留指腹半径。选择更接近拇指的一侧，食指始终夹在另一面。
                const normal = sheet.normal
                  .clone()
                  .transformDirection(a.root.matrixWorld.clone().invert());
                const center = a.root.worldToLocal(sheet.corner.clone());
                const thumb = at("thumb_01" + h);
                const sign =
                  Math.sign(thumb.clone().sub(center).dot(normal)) || 1;
                const pad = center.addScaledVector(
                  normal,
                  sign * (k === 0 ? 0.002 : -0.011),
                );
                const along = vector(mid, end).applyQuaternion(delta[id[end]]);
                return [
                  pad
                    .clone()
                    .addScaledVector(
                      along.normalize(),
                      k === 0 ? -0.019 : -0.015,
                    ),
                  pad,
                ];
              }
              const [target, pad] = pen
                ? pen.points(k)
                : shaft
                  ? shaft.sites(k)
                  : tea
                    ? tea.grip(k).map((p) => a.root.worldToLocal(p))
                    : pageSites(page!);
              const ab = vector(start, mid),
                bc = vector(mid, end);
              const elbow = hinge(
                A,
                target,
                ab.length(),
                bc.length(),
                B.clone().sub(A),
              );
              const directions = [
                elbow.sub(A),
                target.clone().sub(A).sub(elbow),
                pad.sub(target),
              ];
              const basis = [ab, bc, bc];
              for (const [i, jointName] of [start, mid, end].entries()) {
                const base = delta[id[jointName]].clone();
                const adjust = swing(
                  basis[i].clone().applyQuaternion(base),
                  directions[i],
                );
                const cap =
                  i === 0 ? (shaft ? 1.16 : 0.71) : i === 1 ? 1.04 : 1.26;
                const rotation = new Q().slerp(
                  adjust,
                  close *
                    Math.min(1, cap / Math.max(1e-5, adjust.angleTo(new Q()))),
                );
                aim(jointName, rotation.multiply(base));
              }
            }
          }
          watch["middle_01" + h] = "D31" + side;
        } else {
          const from = vector(t, "ball" + h),
            dest = r.link(T, "Toe" + side);
          // 接地时只匹配鞋楦的水平朝向。跖骨到足踝的解剖高度差不能作为鞋底倾角。
          if (support) {
            from.y = 0;
            dest.y = 0;
          }
          aim(t, d[T].clone().multiply(swing(from, dest)));
        }
        watch[u] = U;
        watch[l] = L;
        watch[t] = T;
      }
    }
    return watch;
  }
  const auxiliary: Array<[number, number]> = [];
  const helper = (n: string) =>
    /^(clavicle|upperarm|lowerarm|thigh|calf|hand|foot)_.+_[lr]$/.test(n);
  names.forEach((name, i) => {
    if (!helper(name)) return;
    let j = data.parents[i];
    while (j >= 0 && helper(names[j])) j = data.parents[j];
    if (j >= 0) auxiliary.push([i, j]);
  });
  let normalTime = 0,
    solveTime = 0;
  const last = new Float32Array(names.length * 12);
  const section = wristSection(
    data.positions as Float32Array,
    skin,
    data.triangles,
    bone("hand_l"),
    bone("lowerarm_l"),
  );
  const footSamples: number[] = [];
  const seatSamples: number[] = [];
  const lipSamples: number[] = [];
  for (let i = 0; i < attr.count; i++) {
    const x = data.positions[3 * i],
      y = data.positions[3 * i + 1],
      z = data.positions[3 * i + 2];
    if (y < 0.05) footSamples.push(i);
    if (y > 0.59 && y < 1.11 && Math.abs(x) < 0.26) seatSamples.push(i);
    if (
      y > bone("head").y - 0.026 &&
      y < bone("head").y + 0.003 &&
      Math.abs(x) < 0.023 &&
      z > 0
    )
      lipSamples.push(i);
  }
  function contact(rim?: V) {
    const p = new V();
    const feet = [Infinity, Infinity];
    let seat = Infinity,
      lip = Infinity;
    for (const i of footSamples) {
      const s = data.positions[3 * i] < 0 ? 1 : 0;
      skinPoint(p, data.positions, skin, i, last, palette.limit.value);
      feet[s] = Math.min(feet[s], p.y * 1000);
    }
    const contactSides = [Infinity, Infinity],
      patches = [0, 0];
    const ease = new V();
    for (const i of seatSamples) {
      skinPoint(p, data.positions, skin, i, last, palette.limit.value).add(
        ease.fromBufferAttribute(bodyEase, i),
      );
      if (seatEdge(p, deskSeat) > 0) continue;
      const gap = (p.y - 0.45) * 1000;
      seat = Math.min(seat, gap);
      if (p.z > -0.05 && p.z < 0.145 && Math.abs(p.x) < 0.152) {
        const side = p.x > 0 ? 0 : 1;
        contactSides[side] = Math.min(contactSides[side], gap);
        if (Math.abs(gap) < 1) patches[side]++;
      }
    }
    if (rim)
      for (const i of lipSamples) {
        skinPoint(p, data.positions, skin, i, last, palette.limit.value);
        lip = Math.min(lip, p.distanceTo(rim) * 1000);
      }
    let sole = Infinity,
      clothSeat = Infinity;
    if (outfit.visible)
      for (const part of imported!.clothes) {
        const pants = part.name === "Pants";
        if (!pants && !part.name.startsWith("ShoeSole")) continue;
        const mesh = outfit.getObjectByName(part.name) as T.Mesh;
        if (!mesh.visible) continue;
        const offset = mesh.geometry.attributes.fEase;
        for (let i = 0; i < part.positions.length / 3; i++) {
          if (pants && part.positions[3 * i + 1] < 0.65) continue;
          skinPoint(p, part.positions, part.skin, i, last, palette.limit.value);
          if (offset) p.add(ease.fromBufferAttribute(offset, i));
          if (!pants) sole = Math.min(sole, p.y * 1e3);
          else if (seatEdge(p, deskSeat) <= 0)
            clothSeat = Math.min(clothSeat, (p.y - 0.45) * 1e3);
        }
      }
    return { feet, seat, contactSides, patches, lip, sole, clothSeat };
  }
  function solve(
    a: Character,
    o: State,
    material: T.Material,
    useGPU = false,
    seated = false,
    tea?: Tea,
    clothed = false,
    actor = a,
    page?: Sheet,
    pen?: ReturnType<typeof writing>,
  ) {
    outfit.visible = clothed && source === "F";
    const dye =
      painted(o.style) && outfit.visible
        ? paint?.[Number(o.style === "paintGrid")]
        : undefined;
    if (outfit.visible) {
      if (!outfit.children.length) dress();
      for (const item of outfit.children)
        item.visible = !dye || item.name.startsWith("Shoe");
    }
    const begin = performance.now();
    const r = a.rig;
    const watch = retarget(a, o, seated, actor, tea, page, pen);
    // 上游分开生成骨架矩阵和体表。只请求矩阵时，跳过 CPU 逐点循环。
    const z = solver(useGPU ? empty : data, "a", {
      channels,
      ground: false,
      clearance: false,
      correctives: o.shape && o.helper,
      detail: { balancedShoulders: 1 },
    });
    for (const [name, n] of Object.entries(watch))
      current[n] = atNative(name, z.joints);
    for (const [name, n] of Object.entries(watch))
      difference[n] =
        +r
          .pos(n)
          .distanceTo(new V().fromArray(z.joints, 3 * id[name]))
          .toFixed(6) * 1000;
    last.set(z.skinMatrices);
    // 独立消融。关闭辅助骨时令校正和扭转子骨随最近主骨刚性运动，保留手指链。
    if (!o.helper) {
      for (const [i, j] of auxiliary)
        last.set(z.skinMatrices.subarray(j * 12, j * 12 + 12), i * 12);
    }
    deskSeat = atDesk(o.mode) || o.mode === "write";
    const support =
      o.ground && o.match === "surface" && !tests.includes(o.mode);
    const { amount, load: weight } = seatProgress(o, seated);
    const load = support ? weight : 0;
    const limit = useGPU ? Number(o.influences) : 12;
    press(last, limit, load, deskSeat);
    const pressure =
      o.shape && support && (o.mode === "idle" || o.mode === "settle")
        ? o.mode === "idle"
          ? 1
          : 1 - step(amount, 0.055, 0.205)
        : 0;
    if (pressure || compressed) {
      for (const { i, dx, dz } of underarm)
        bodyEase.setXYZ(i, dx * pressure, 0, dz * pressure);
      compressed = !!pressure;
      bodyEase.needsUpdate = true;
    }
    if (outfit.visible && !dye)
      adjust?.(last, limit, current, load, deskSeat, bodyEase, pressure);
    solveTime = performance.now() - begin;
    normalTime = 0;
    if (useGPU) {
      gpu ??= nativeGPU();
      palette.update(last, Number(o.influences));
      model.geometry =
        o.view === "eye" || o.view === "handEye" ? cropped! : gpu;
    } else {
      if (o.helper) attr.copyArray(z.positions);
      else {
        const p = new V();
        for (let i = 0; i < attr.count; i++) {
          skinPoint(p, data.positions, skin, i, last);
          attr.setXYZ(i, p.x, p.y, p.z);
        }
      }
      if (load)
        for (const i of seatSamples) {
          attr.setXYZ(
            i,
            attr.getX(i) + bodyEase.getX(i),
            attr.getY(i) + bodyEase.getY(i),
            attr.getZ(i) + bodyEase.getZ(i),
          );
        }
      if (pressure)
        for (const { i } of underarm)
          attr.setXYZ(
            i,
            attr.getX(i) + bodyEase.getX(i),
            attr.getY(i),
            attr.getZ(i) + bodyEase.getZ(i),
          );
      attr.needsUpdate = true;
      const normalStart = performance.now();
      geo.computeVertexNormals();
      normalTime = performance.now() - normalStart;
      if (o.view === "eye" || o.view === "handEye") {
        faceFree.setAttribute("normal", geo.attributes.normal);
        model.geometry = faceFree;
      } else model.geometry = geo;
    }
    model.material = dye ?? (outfit.visible ? own : material);
    for (const s of ["L", "R"]) {
      const h = "_" + s.toLowerCase();
      for (const [n, m] of [
        ["upperarm", "lowerarm"],
        ["lowerarm", "hand"],
        ["thigh", "calf"],
        ["calf", "foot"],
      ]) {
        const angle = r
          .pos(watch[m + h])
          .sub(r.pos(watch[n + h]))
          .angleTo(atNative(m + h, z.joints).sub(atNative(n + h, z.joints)));
        errors[n + s] = +T.MathUtils.radToDeg(angle).toFixed(3);
      }
    }
    line.visible = o.style === "bones";
    if (line.visible) {
      links.forEach((j, i) =>
        segments.setXYZ(
          i,
          z.joints[j * 3],
          z.joints[j * 3 + 1],
          z.joints[j * 3 + 2],
        ),
      );
      segments.needsUpdate = true;
    }
    if (o.style === "heat") {
      const name = corrections[o.bone] + (o.side === "L" ? "_l" : "_r");
      if (name !== heatKey) {
        for (let i = 0; i < attr.count; i++) {
          let w = 0;
          for (let j = data.offsets[i]; j < data.offsets[i + 1]; j++)
            if (data.jointIds[j] === id[name]) w += data.weights[j];
          color.setXYZ(
            i,
            0.018 + w * w,
            0.04 + 1.5 * w * (1 - w) + 0.25 * w,
            0.1 + 0.8 * w * (1 - w),
          );
        }
        color.needsUpdate = true;
        heatKey = name;
      }
      model.material = weights;
    }
    if (useGPU) model.material = palette.material(model.material, true);
    model.position.copy(a.root.position);
    model.quaternion.copy(a.root.quaternion);
    model.scale.copy(a.root.scale);
  }
  // 同一绑定、同一角度。仅替换权重表或禁用原生校正。只向报告写入毫米统计量。
  function probe() {
    const masks: Record<string, number[]> = {
      all: [],
      shoulder: [],
      brachial: [],
      elbow: [],
      knee: [],
      hip: [],
    };
    const offsets = [0],
      jointIds: number[] = [],
      weights: number[] = [];
    for (let i = 0; i < attr.count; i++) {
      const row: number[] = [];
      for (let k = data.offsets[i]; k < data.offsets[i + 1]; k++) row.push(k);
      row.sort((a, b) => data.weights[b] - data.weights[a]);
      const four = row.slice(0, 4),
        total = four.reduce((a, k) => a + data.weights[k], 0);
      for (const k of four) {
        jointIds.push(data.jointIds[k]);
        weights.push(data.weights[k] / total);
      }
      offsets.push(weights.length);
      const p = new V().fromArray(data.positions, 3 * i);
      p.x = Math.abs(p.x);
      masks.all.push(i);
      const u = bone("upperarm_l"),
        l = bone("lowerarm_l");
      if (p.distanceTo(u) < 0.112) masks.shoulder.push(i);
      if (p.distanceTo(l) < 0.096) masks.elbow.push(i);
      if (p.distanceTo(u.clone().lerp(l, 0.52)) < 0.105) masks.brachial.push(i);
      if (p.distanceTo(bone("calf_l")) < 0.115) masks.knee.push(i);
      if (p.distanceTo(bone("thigh_l")) < 0.138) masks.hip.push(i);
    }
    const reference = solver(data, "a", {
      channels,
      ground: false,
      clearance: false,
      correctives: true,
      detail: { balancedShoulders: 1 },
    });
    const baseline = reference.positions.slice();
    const gpuRows = new Float32Array(reference.skinMatrices);
    const compare = (extra: object, limit?: number) => {
      const q = limit
        ? new Float32Array(baseline.length)
        : solver(data, "a", {
            channels,
            ground: false,
            clearance: false,
            correctives: true,
            detail: { balancedShoulders: 1 },
            ...extra,
          }).positions;
      if (limit) {
        const v = new V();
        for (let i = 0; i < attr.count; i++)
          skinPoint(v, data.positions, skin, i, gpuRows, limit).toArray(
            q,
            i * 3,
          );
      }
      const result: Record<string, number[]> = {};
      for (const [key, indices] of Object.entries(masks)) {
        const d = indices
          .map(
            (i) =>
              1e3 *
              Math.hypot(
                q[3 * i] - baseline[3 * i],
                q[3 * i + 1] - baseline[3 * i + 1],
                q[3 * i + 2] - baseline[3 * i + 2],
              ),
          )
          .sort((a, b) => a - b);
        result[key] = [
          d.length,
          d.filter((v) => v > 0.01).length,
          +Math.sqrt(d.reduce((sum, v) => sum + v * v, 0) / d.length).toFixed(
            4,
          ),
          +d[Math.floor(0.95 * d.length)].toFixed(4),
          +d.at(-1)!.toFixed(4),
        ];
      }
      return result;
    };
    return {
      four: compare({ previewSkin: { offsets, jointIds, weights } }),
      eight: compare({}, 8),
      full: compare({}, 12),
      uncorrected: compare({ correctives: false }),
    };
  }
  // 按真实蒙皮行汇总近端辅助骨的影响范围，阈值只用于统计。
  const distribution = names.flatMap((n, i) => {
    if (!/^(upperarm_|lowerarm_|clavicle_).+_l$/.test(n)) return [];
    let count = 0,
      peak = 0;
    for (let j = 0; j < data.weights.length; j++) {
      if (data.jointIds[j] !== i) continue;
      if (data.weights[j] > 0.05) count++;
      peak = Math.max(peak, data.weights[j]);
    }
    return [{ bone: n, count, peak: +peak.toFixed(4) }];
  });
  // 验收时按蒙皮主骨选取整只手和手臂，包含掌根、掌骨与肘部。日常播放无需采样。
  const armIndices: Record<string, number[]> = {};
  return {
    model,
    probe,
    // 审核时重放本地导出文件的关节矩阵。只把统计结果与 F 的编辑预览写入隔离目录。
    restDelta(
      indices: Int32Array,
      native: { reference: (p: ArrayLike<number>, k: Int32Array) => number[] },
    ) {
      if (!imported) throw Error("必须使用正式导出文件");
      return native.reference(imported.body.positions, indices);
    },
    reference(p: ArrayLike<number>, k: Int32Array) {
      let sum = 0,
        peak = 0;
      k.forEach((j, i) => {
        const d =
          1e3 *
          Math.hypot(
            ...[0, 1, 2].map((l) => p[i * 3 + l] - data.positions[j * 3 + l]),
          );
        sum += d * d;
        peak = Math.max(peak, d);
      });
      return [Math.sqrt(sum / k.length), peak];
    },
    inspectFile() {
      if (!imported) throw Error("只检查通过编辑器导出的 GLB");
      const rest = imported.body.positions,
        posed = new Float32Array(rest.length);
      const p = new V();
      for (let i = 0; i < rest.length / 3; i++)
        skinPoint(p, rest, skin, i, last, palette.limit.value).toArray(
          posed,
          3 * i,
        );
      for (const i of seatSamples) {
        posed[3 * i] += bodyEase.getX(i);
        posed[3 * i + 1] += bodyEase.getY(i);
        posed[3 * i + 2] += bodyEase.getZ(i);
      }
      if (compressed)
        for (const { i } of underarm) {
          posed[3 * i] += bodyEase.getX(i);
          posed[3 * i + 2] += bodyEase.getZ(i);
        }
      return { rest, posed };
    },
    editPose() {
      if (source !== "F") throw Error("只允许 F 的预览动作");
      return names.map((name, i) => [name, ...last.slice(i * 12, i * 12 + 12)]);
    },
    wrist: (band: T.Group) => section(band, last, palette.limit.value),
    solve,
    contact,
    goals,
    // 只在验收时抽取本地 F 的手部蒙皮采样，视口绘制不做回读。
    armSurface(side: "r" | "l", handOnly = false) {
      if (source !== "F") throw Error("接触采样仅用于 F");
      const key = side + (handOnly ? "hand" : "arm");
      if (!armIndices[key]) {
        const indices: number[] = [];
        for (let i = 0; i < attr.count; i++) {
          const name = names[skin.jointIds[skin.offsets[i]]];
          if (
            name.endsWith("_" + side) &&
            (!handOnly || !/^(upperarm|lowerarm)_/.test(name)) &&
            /^(upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)_/.test(
              name,
            )
          )
            indices.push(i);
        }
        armIndices[key] = indices;
      }
      return armIndices[key].map((i) =>
        skinPoint(new V(), data.positions, skin, i, last, palette.limit.value),
      );
    },
    deskGap(tableZ: number) {
      if (source !== "F") throw Error("只测量 F 裤腿");
      const p = new V();
      let top = Infinity,
        rail = Infinity;
      // 图 28，原点仍在 seatedRootZ。分别检查桌板和两根横枨。
      for (const part of imported!.clothes)
        if (part.name === "Pants") {
          for (let i = 0; i < part.positions.length / 3; i++) {
            skinPoint(
              p,
              part.positions,
              part.skin,
              i,
              last,
              palette.limit.value,
            );
            const z = 1.53 - p.z - tableZ;
            if (Math.abs(z) <= 0.4) top = Math.min(top, 0.714 - p.y);
            if (Math.abs(Math.abs(z) - 0.31) <= 0.016)
              rail = Math.min(rail, 0.666 - p.y);
          }
        }
      return [top, rail].map((n) =>
        Number.isFinite(n) ? +(1000 * n).toFixed(2) : null,
      );
    },
    pads(side = "r") {
      if (source !== "F") throw Error("接触采样仅用于 F");
      const parts: Record<string, V[]> = {
        thumb: [],
        index: [],
        middle: [],
        ring: [],
        pinky: [],
      };
      for (let i = 0; i < attr.count; i++) {
        const name = names[skin.jointIds[skin.offsets[i]]];
        if (!name.endsWith("_" + side) || !/_0[23]_/.test(name)) continue;
        const key = name.split("_")[0];
        if (parts[key])
          parts[key].push(
            skinPoint(
              new V(),
              data.positions,
              skin,
              i,
              last,
              palette.limit.value,
            ),
          );
      }
      return parts;
    },
    current,
    difference,
    errors,
    get timing() {
      return {
        solveTime,
        normalTime,
        bindBytes,
        palette: palette.rows.byteLength,
      };
    },
    material: (m: T.Material) => palette.material(m, true),
    histogram: imported
      ? Array.from(skin.offsets)
          .slice(1)
          .reduce((d: Record<number, number>, x, i) => {
            const n = x - skin.offsets[i];
            d[n] = (d[n] ?? 0) + 1;
            return d;
          }, {})
      : layout.counts,
    distribution,
    bytes: imported?.bytes ?? bin.byteLength,
    bones: names.length,
    weights: data.weights.length,
    dispose() {
      model.removeFromParent();
      for (const m of clothSources) {
        (m as T.MeshStandardMaterial).map?.dispose();
        m.dispose();
      }
      for (const piece of outfit.children) (piece as T.Mesh).geometry.dispose();
      palette.dispose();
      gpu?.dispose();
      cropped?.dispose();
      geo.dispose();
      faceFree.dispose();
      own.dispose();
      paint?.forEach((m) => m.dispose());
      line.geometry.dispose();
      line.material.dispose();
      weights.dispose();
    },
  };
}
