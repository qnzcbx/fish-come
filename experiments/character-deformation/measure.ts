import * as T from "three";
import { type Character } from "../../src/character-core";
import { V, axis, X, Q } from "../../src/character-core/rig";
import { pose, seat, neutral, defaults, type State } from "./pose";
import type { Studio } from "./studio";

function modelInfo(a: Character) {
  const keys = new Set<string>();
  let vertices = 0,
    faces = 0,
    influences = 0,
    max = 0,
    morphBytes = 0,
    maxNormError = 0;
  for (const m of a.meshes) {
    const g = m.geometry,
      w = g.attributes.skinWeight;
    vertices += w.count;
    faces += (g.index?.count ?? w.count) / 3;
    for (let i = 0; i < w.count; i++) {
      const row = [w.getX(i), w.getY(i), w.getZ(i), w.getW(i)];
      const n = row.filter((x) => x > 0).length;
      influences += n;
      max = Math.max(max, n);
      maxNormError = Math.max(
        maxNormError,
        Math.abs(1 - row.reduce((a, b) => a + b)),
      );
    }
    for (const k of Object.keys(m.morphTargetDictionary ?? {})) keys.add(k);
    for (const list of Object.values(g.morphAttributes))
      for (const t of list ?? []) morphBytes += t.array.byteLength;
  }
  return {
    bytes: a.timing.bytes,
    vertices,
    faces,
    bones: Object.keys(a.bones).length,
    influences,
    max,
    maxNormError,
    morphBytes,
    keys: keys.size,
  };
}
function agreement(a: Character, id: string, ref: number[][][]) {
  const rig = a.rig;
  rig.begin();
  for (const [name, b] of Object.entries(a.bones)) {
    b.position.copy(rig.local[name]);
    b.scale.setScalar(1);
    rig.turn(name, new Q());
  }
  const base = new Map<string, V>();
  const hash = (p: V) =>
    p
      .toArray()
      .map((x) => Math.round(x * 1e5))
      .join();
  for (const s of "LR") {
    for (const [n, d] of [
      ["Fore", -90],
      ["Shin", 90],
      ["Elbow", -45],
      ["Knee", 45],
      ["Roll1", -90],
      ["Roll2", -90],
      ["Roll3", -90],
    ] as const)
      rig.turn(n + s, axis(X, d));
  }
  a.root.updateWorldMatrix(true, true);
  const p = new V();
  for (const m of a.meshes) {
    if (
      ![
        "Arms",
        "Body",
        "Biceps",
        "Legs",
        "Shorts",
        "Feet",
        "Neckline",
      ].includes(m.name)
    )
      continue;
    for (const [k, i] of Object.entries(m.morphTargetDictionary ?? {}))
      m.morphTargetInfluences![i] = +(id === "C" && k.includes("90"));
    const q = m.geometry.attributes.position;
    for (let i = 0; i < q.count; i++) {
      p.fromBufferAttribute(q, i);
      base.set(hash(p), m.getVertexPosition(i, new V()));
    }
  }
  const errors = ref[0]
    .flatMap((xyz, i) => {
      const pt = base.get(hash(new V(...xyz)));
      return pt ? [1000 * pt.distanceTo(new V(...ref[1][i]))] : [];
    })
    .sort((a, b) => a - b);
  return {
    found: errors.length,
    total: ref[0].length,
    p95: errors[Math.floor(0.95 * errors.length)],
    max: errors.at(-1),
  };
}
function support(a: Character, sit: boolean) {
  let left = Infinity,
    right = Infinity;
  const p = new V();
  for (const m of a.meshes) {
    if (!m.visible || !/^Feet|^ShoeSole/.test(m.name)) continue;
    for (let i = 0; i < m.geometry.attributes.position.count; i++) {
      m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld);
      if (/Feet|Shoe/.test(m.name)) {
        if (a.root.worldToLocal(p.clone()).x > 0) left = Math.min(p.y, left);
        else right = Math.min(p.y, right);
      }
    }
  }
  return [left, right, ...(sit ? [seat(a, a.outfit === "clay")] : [])].map(
    (x) => Math.round(x * 10000) / 10,
  );
}
// 在侧面投影里截取弯角平分线与两侧相距 20 毫米的平行线，测内缘凹口深度。
function section(a: Character, knee: boolean) {
  const r = a.rig;
  const [start, center, end] = (
    knee ? ["ThighL", "ShinL", "FootL"] : ["UpperL", "ForeL", "HandL"]
  ).map((n) => r.pos(n));
  const u = center.clone().sub(start).normalize(),
    v = end.clone().sub(center).normalize();
  const tangent = u.clone().add(v).normalize(),
    normal = v.clone().sub(u).normalize();
  const hi = [-500, -500, -500],
    lo = [500, 500, 500],
    p = new V();
  for (const m of a.meshes) {
    if (!(knee ? /^Legs$/ : /^(Arms|Biceps)$/).test(m.name)) continue;
    const g = m.geometry,
      q = g.attributes.position,
      idx = g.index!;
    const x = new Float32Array(q.count).fill(NaN),
      y = new Float32Array(q.count);
    for (let i = 0; i < q.count; i++) {
      if (
        q.getX(i) < 0 ||
        Math.abs(q.getY(i) - r.rest[knee ? "ShinL" : "ForeL"].y) > 0.15
      )
        continue;
      m.getVertexPosition(i, p).sub(center);
      x[i] = p.dot(tangent) * 1000;
      y[i] = p.dot(normal) * 1000;
    }
    for (let j = 0; j < idx.count; j++) {
      const b = idx.getX(j),
        e = idx.getX(j % 3 === 2 ? j - 2 : j + 1);
      if (!Number.isFinite(x[b] + x[e])) continue;
      for (let k = 0; k < 3; k++) {
        const w = (20 * (k - 1) - x[b]) / (x[e] - x[b]);
        if (w >= 0 && w <= 1) {
          const d = y[b] + w * (y[e] - y[b]);
          lo[k] = Math.min(d, lo[k]);
          hi[k] = Math.max(d, hi[k]);
        }
      }
    }
  }
  return [hi[0], hi[1], hi[2], (hi[0] + hi[2]) * 0.5 - hi[1], -lo[1]].map(
    (n) => +n.toFixed(2),
  );
}
const raf = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
export async function measure(lab: Studio) {
  const gl = lab.r.getContext() as WebGL2RenderingContext;
  const dbg = gl.getExtension("WEBGL_debug_renderer_info");
  const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  const refs = await (await fetch("./blender.json")).json();
  const out: any = {
    gpu: dbg && gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL),
    timer: !!ext,
    size: [gl.drawingBufferWidth, gl.drawingBufferHeight],
    models: {},
    switches: [],
  };
  const run = async (p: Partial<State>) => {
    await lab.update({ ...defaults, ...p });
  };
  const quant = (xs: number[]) => {
    xs.sort((a, b) => a - b);
    return [
      xs.length,
      xs[Math.floor(xs.length / 2)],
      xs[Math.floor(0.95 * xs.length)],
    ];
  };
  for (const height of [185, 180]) {
    const records = (out.models[height] = {} as any);
    const base = {
      height,
      mode: "joint" as const,
      scheme: "ABC",
      focus: "Fore",
    };
    await run(base);
    for (const [id, a] of lab.models)
      records[id] = {
        ...modelInfo(a),
        agreement: agreement(a, id, refs[height][id]),
        angles: {},
        support: {},
      };
    for (const deg of [0, 30, 60, 90, 120, 140]) {
      const L = { ...neutral, elbow: deg, knee: Math.min(deg, 120) };
      await run({ ...base, L, R: L });
      for (const [id, a] of lab.models)
        records[id].angles[deg] = {
          elbow: lab.angle(a, "L"),
          knee: lab.angle(a, "L", true),
          arm: deg === 90 ? section(a, false) : null,
          leg: deg === 90 ? section(a, true) : null,
        };
    }
    for (const mode of ["idle", "relax", "next"] as const)
      for (const style of ["clay", "cloth"]) {
        await run({ height, mode, style, scheme: "ABC" });
        for (const [id, a] of lab.models)
          records[id].support[mode + style] = support(a, mode !== "idle");
      }
  }
  out.ablation = {};
  for (const helper of [true, false])
    for (const shape of [true, false]) {
      await run({ mode: "joint", scheme: "ABC", helper, shape, t: 0 });
      out.ablation["helper=" + helper + " shape=" + shape] = Object.fromEntries(
        [...lab.models].map(([id, a]) => [id, section(a, false)]),
      );
    }
  for (const id of "ABC") {
    const row = out.models[185][id];
    for (const style of ["clay", "cloth"]) {
      await run({ scheme: id, mode: "relax", style, t: 0 });
      const a = lab.models.get(id)!;
      const data = (row[style] = {
        calls: lab.r.info.render.calls,
        triangles: lab.r.info.render.triangles,
        memory: { ...lab.r.info.memory },
        cpu: null as any,
        gpu: null as any,
        submitWait: null as any,
      });
      const cpu: number[] = [],
        gpu: number[] = [],
        wait: number[] = [];
      for (let i = 0; i < 12; i++) {
        const begin = performance.now();
        for (let j = 0; j < 10; j++) {
          a.sample({ clip: "relax" }, (i * 10 + j) / 60);
          pose(a, id, lab.state, style === "clay", true);
        }
        if (i > 1) cpu.push((performance.now() - begin) / 10);
      }
      data.cpu = quant(cpu);
      lab.draw();
      const pixel = new Uint8Array(4);
      for (let i = 0; i < 22; i++) {
        await raf();
        const query = ext ? gl.createQuery() : null;
        if (query) gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
        const begin = performance.now();
        lab.r.render(lab.scene, lab.cam);
        if (query) gl.endQuery(ext.TIME_ELAPSED_EXT);
        gl.readPixels(1, 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        if (i > 3) wait.push(performance.now() - begin);
        if (query) {
          for (
            let j = 0;
            j < 6 && !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE);
            j++
          )
            await raf();
          if (
            i > 3 &&
            gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE) &&
            !gl.getParameter(ext.GPU_DISJOINT_EXT)
          )
            gpu.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
          gl.deleteQuery(query);
        }
      }
      data.gpu = quant(gpu);
      data.submitWait = quant(wait);
    }
  }
  for (const mode of [
    "idle",
    "seatWatch",
    "seatPhone",
    "next",
    "rod",
    "idle",
    "seatPhone",
    "next",
    "idle",
  ] as const) {
    const start = performance.now();
    await run({ mode, scheme: "C", t: 1 });
    out.switches.push({
      mode,
      ms: performance.now() - start,
      users: lab.cacheStats().map((v) => v.users),
      ...lab.r.info.memory,
    });
  }
  lab.clear();
  out.release = { cache: lab.cacheStats(), ...lab.r.info.memory };
  return out;
}
// 每个时刻真正绘制三套网格。采样关节与肘膝邻域的蒙皮点，记录最大相邻位移。
export async function sweep(lab: Studio, mode: State["mode"]) {
  const L = { ...neutral, elbow: 140, knee: 120, roll: 80, wrist: 33 },
    R = { ...L, roll: -80, wrist: -33 };
  await lab.update({ ...defaults, mode, t: 0, L, R, scheme: "ABC" });
  const n = Math.ceil(lab.run.duration * 30),
    rows: any = {},
    prev = new Map<string, V[]>();
  const returnPath: number[][] = [];
  const spots = new Map<Character, [T.SkinnedMesh, number][]>();
  for (const [id, a] of lab.models) {
    rows[id] = { maxStep: 0, skinStep: 0, at: 0 };
    const pts: [T.SkinnedMesh, number][] = [];
    for (const m of a.meshes) {
      if (!/^(Biceps|Arms|Legs|Shirt|Pants)$/.test(m.name)) continue;
      const q = m.geometry.attributes.position;
      for (let i = 0; i < q.count; i += 19) {
        const p = new V().fromBufferAttribute(q, i);
        if (
          ["ShinL", "ShinR", "ForeL", "ForeR"].some(
            (k) => a.rig.rest[k].distanceTo(p) < 0.102,
          )
        )
          pts.push([m, i]);
      }
    }
    spots.set(a, pts);
  }
  for (let i = 0; i <= n; i++) {
    lab.state.t = (i * lab.run.duration) / n;
    lab.draw();
    for (const [id, a] of lab.models) {
      if (mode === "standPhone" && id === "C" && lab.state.t > 1.8)
        returnPath.push([lab.state.t, ...a.rig.pos("HandR").toArray()]);
      const q = [
        "UpperL",
        "ForeL",
        "HandL",
        "HandR",
        "ForeR",
        "ShinL",
        "ShinR",
        "FootL",
        "FootR",
      ].map((k) => a.rig.pos(k));
      const pts = spots
        .get(a)!
        .map(([m, k]) => m.getVertexPosition(k, new V()));
      const all = q.concat(pts),
        before = prev.get(id);
      if (before)
        all.forEach((p, j) => {
          const step = p.distanceTo(before[j]) * 1000;
          if (!Number.isFinite(step)) throw Error(mode + " 存在非有限坐标");
          const key = j < q.length ? "maxStep" : "skinStep";
          if (step > rows[id][key]) {
            rows[id][key] = step;
            if (key === "skinStep") rows[id].at = lab.state.t;
          }
        });
      prev.set(id, all);
    }
    if (i % 8 === 0) await raf();
  }
  return { frames: n + 1, rows, returnPath };
}
