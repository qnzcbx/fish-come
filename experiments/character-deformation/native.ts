import * as T from "three";
import type { Character } from "../../src/character-core";
import { V, Q, frame, front, hinge, swing } from "../../src/character-core/rig";
import type { State } from "./pose";

type NativePose = { positions: Float32Array; joints: Float32Array };
type Native = {
  createPoser(
    data: object,
  ): (rest: object, id: string, o: object) => NativePose;
};
// 仅在选中 H 时请求本机内存中的原生求解器和配对数据。H 不参与游戏资产加载。
export async function comparison() {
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
  const own = model.material;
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
  const difference: Record<string, number> = {};
  const errors: Record<string, number> = {};
  const all = geo.index!;
  const eye = new T.BufferAttribute(
    new Uint32Array(
      Array.from({ length: all.count / 3 }, (_, i) => i * 3)
        .filter((i) => data.anchor[3 * all.getX(i) + 1] < 1.35)
        .flatMap((i) => [all.getX(i), all.getX(i + 1), all.getX(i + 2)]),
    ),
    1,
  );
  const faceFree = new T.BufferGeometry();
  faceFree.setIndex(eye);
  faceFree.setAttribute("position", attr);
  faceFree.setAttribute("color", color);
  const atNative = (n: string, p: Float32Array) =>
    new V().fromArray(p, 3 * id[n]);

  const bone = (n: string) => joint[id[n]];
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
  function solve(a: Character, o: State, material: T.Material) {
    const r = a.rig,
      d = r.delta;
    channels.fill(0);
    aim("root", new Q());
    aim("pelvis", d.Hips);
    const targetHip = r.pos("ThighL").lerp(r.pos("ThighR"), 0.5);
    const pelvis = at("pelvis");
    const shift = targetHip
      .sub(
        vector("pelvis", "thigh_l")
          .lerp(vector("pelvis", "thigh_r"), 0.5)
          .applyQuaternion(d.Hips),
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
    if (o.match === "contact") {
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
    aim("neck_01", d.Neck);
    aim("neck_02", d.Neck);
    aim("head", d.Head);
    const watch: Record<string, string> = {};
    for (const side of ["L", "R"] as const) {
      const h = side === "L" ? "_l" : "_r";
      const wrist = "hand" + h,
        upper = "upperarm" + h,
        fore = "lowerarm" + h;
      aim("clavicle" + h, d["Clav" + side]);
      if (o.match === "contact") {
        const v = vector("clavicle" + h, upper).applyQuaternion(
          d["Clav" + side],
        );
        const turn = swing(v, r.pos("Upper" + side).sub(at("clavicle" + h)));
        aim("clavicle" + h, turn.multiply(d["Clav" + side]));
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
        aim(u, new Q());
        const start = at(u);
        if (o.match === "contact") {
          const hip = hinge(
            start,
            C,
            ab.length(),
            bc.length(),
            B.clone().sub(A),
          );
          A.copy(start);
          B.copy(hip);
        }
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
          const palm = frame(
            vector(t, "middle_01" + h),
            vector("pinky_01" + h, "index_01" + h),
          );
          const to = frame(
            r.link(T, "D31" + side),
            r.link("D51" + side, "D21" + side),
          ).multiply(palm.invert());
          aim(t, d[T].clone().multiply(to));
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
              aim(
                n + "_0" + j + h,
                d[segment + j + side].clone().multiply(align).multiply(to),
              );
            }
          }
          watch["middle_01" + h] = "D31" + side;
        } else
          aim(
            t,
            d[T].clone().multiply(
              swing(vector(t, "ball" + h), r.link(T, "Toe" + side)),
            ),
          );
        watch[u] = U;
        watch[l] = L;
        watch[t] = T;
      }
    }
    const z = solver(data, "a", {
      channels,
      ground: false,
      clearance: false,
      correctives: o.shape,
      detail: { balancedShoulders: 1 },
    });
    for (const [name, n] of Object.entries(watch))
      difference[n] =
        +r
          .pos(n)
          .distanceTo(new V().fromArray(z.joints, 3 * id[name]))
          .toFixed(6) * 1000;
    attr.copyArray(z.positions);
    attr.needsUpdate = true;
    geo.computeVertexNormals();
    if (o.view === "eye") {
      faceFree.setAttribute("normal", geo.attributes.normal);
      model.geometry = faceFree;
    } else model.geometry = geo;
    model.material = material;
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
    const compare = (extra: object) => {
      const q = solver(data, "a", {
        channels,
        ground: false,
        clearance: false,
        correctives: true,
        detail: { balancedShoulders: 1 },
        ...extra,
      }).positions;
      const result: Record<string, number[]> = {};
      for (const [key, indices] of Object.entries(masks)) {
        const d = indices
          .map(
            (i) =>
              1e3 *
              Math.hypot(
                q[3 * i] - attr.getX(i),
                q[3 * i + 1] - attr.getY(i),
                q[3 * i + 2] - attr.getZ(i),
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
  return {
    model,
    probe,
    solve,
    difference,
    errors,
    histogram: layout.counts,
    distribution,
    bytes: bin.byteLength,
    bones: names.length,
    weights: data.weights.length,
    dispose() {
      model.removeFromParent();
      geo.dispose();
      faceFree.dispose();
      own.dispose();
      line.geometry.dispose();
      line.material.dispose();
      weights.dispose();
    },
  };
}
