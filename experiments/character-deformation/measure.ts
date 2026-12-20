import { width, height as phoneHeight, face } from "../../src/phone/model";
import { seconds } from "../../src/characters/game/timing";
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
    channels: a.meshes.flatMap((m) => {
      const g = m.geometry,
        n = m.morphTargetInfluences?.length || 0;
      if (!n) return [];
      const count = g.attributes.position.count,
        stride = g.morphAttributes.normal ? 2 : 1;
      const w = Math.min(16384, count * stride),
        h = Math.ceil((count * stride) / w);
      let active = 0;
      for (const [i, attr] of g.morphAttributes.position!.entries()) {
        const nor = g.morphAttributes.normal?.[i];
        for (let j = 0; j < attr.count; j++) {
          if (
            [attr, nor].some(
              (a) =>
                a &&
                Math.max(
                  Math.abs(a.getX(j)),
                  Math.abs(a.getY(j)),
                  Math.abs(a.getZ(j)),
                ) > 1e-7,
            )
          )
            active++;
        }
      }
      return [{ mesh: m.name, n, count, active, textureBytes: w * h * n * 16 }];
    }),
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
  const base = new Map<string, [V, V]>();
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
        "TrainingShorts",
        "Feet",
        "Neckline",
      ].includes(m.name)
    )
      continue;
    for (const [k, i] of Object.entries(m.morphTargetDictionary ?? {}))
      m.morphTargetInfluences![i] = +(id !== "A" && k.includes("90"));
    const q = m.geometry.attributes.position;
    for (let i = 0; i < q.count; i++) {
      p.fromBufferAttribute(q, i);
      base.set(hash(p), [p.clone(), m.getVertexPosition(i, new V())]);
    }
  }
  const errors = ref[0]
    .flatMap((xyz, i) => {
      // 参考坐标保留七位小数。跨量化边界时查相邻桶，仍按原坐标逐点验证。
      const target = new V(...xyz);
      const [a, b, c] = xyz.map((x) => Math.round(x * 1e5));
      for (const u of [0, 1, -1])
        for (const v of [0, 1, -1])
          for (const w of [0, 1, -1]) {
            const pair = base.get([a + u, b + v, c + w].join());
            if (pair && pair[0].distanceTo(target) < 1e-6)
              return [1000 * pair[1].distanceTo(new V(...ref[1][i]))];
          }
      return [];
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
  const candidate = await (await fetch("./e-build.json")).json();
  const refs = await (await fetch("./blender.json")).json();
  const out: any = {
    gpu: dbg && gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL),
    timer: !!ext,
    size: [gl.drawingBufferWidth, gl.drawingBufferHeight],
    models: {},
    switches: [],
  };
  const run = async (p: Partial<State>) => {
    await lab.update({ ...defaults, view: "left", focus: "seat", ...p });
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
      scheme: "DE",
      focus: "Fore",
    };
    await run(base);
    for (const [id, a] of lab.models)
      records[id] = {
        ...modelInfo(a),
        agreement: agreement(
          a,
          id,
          id === "E" ? candidate[height].compare : refs[height][id],
        ),
        angles: {},
        support: {},
      };
    for (const deg of [0, 30, 45, 60, 90, 120, 135, 145]) {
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
        await run({ height, mode, style, scheme: "DE" });
        for (const [id, a] of lab.models)
          records[id].support[mode + style] = support(a, mode !== "idle");
      }
  }
  out.ablation = {};
  for (const helper of [true, false])
    for (const shape of [true, false]) {
      await run({ mode: "joint", scheme: "DE", helper, shape, t: 0 });
      out.ablation["helper=" + helper + " shape=" + shape] = Object.fromEntries(
        [...lab.models].map(([id, a]) => [id, section(a, false)]),
      );
    }
  for (const height of [185, 180])
    for (const id of height === 185 && location.search.includes("withH")
      ? "DEH"
      : "DE") {
      if (id === "H") {
        await run({ height, scheme: id, mode: "relax", style: "clay", t: 0 });
        const h = lab.native!;
        out.models[height].H = {
          faces: h.model.geometry.index!.count / 3,
          vertices: h.model.geometry.attributes.position.count,
          bones: h.bones,
          influences: h.weights,
          histogram: h.histogram,
          distribution: h.distribution,
          bytes: h.bytes,
          keys: 0,
          morphBytes: 0,
        };
      }
      const row = out.models[height][id];
      for (const style of id === "H" ? ["clay"] : ["clay", "cloth"]) {
        await run({ height, scheme: id, mode: "relax", style, t: 0 });
        const a = lab.models.get(id)!;
        let masked: Uint8Array | undefined;
        const bench = async (test: string) => {
          const data = (row[test] = {
            calls: lab.r.info.render.calls,
            triangles: lab.r.info.render.triangles,
            memory: { ...lab.r.info.memory },
            cpu: null as any,
            gpu: null as any,
            active: a.meshes
              .filter((m) => m.visible)
              .map((m) => [
                m.name,
                m.morphTargetInfluences?.filter((w) => Math.abs(w) > 1e-6)
                  .length || 0,
              ]),
            long: null as unknown,
            submitWait: null as any,
          });
          const cpu: number[] = [],
            gpu: number[] = [],
            wait: number[] = [];
          if (test === style) {
            for (let i = 0; i < 12; i++) {
              const begin = performance.now();
              for (let j = 0; j < 10; j++) {
                a.sample({ clip: "relax" }, (i * 10 + j) / 60);
                pose(
                  a,
                  id === "H" ? "D" : id,
                  lab.state,
                  style === "clay",
                  true,
                );
                if (id === "H")
                  lab.native!.solve(a, lab.state, lab.native!.model.material);
              }
              if (i > 1) cpu.push((performance.now() - begin) / 10);
            }
            data.cpu = quant(cpu);
            lab.draw();
          }
          const pixel = new Uint8Array(4);
          for (let i = 0; i < 22; i++) {
            await raf();
            lab.r.info.reset();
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
                j < 6 &&
                !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE);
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
          data.calls = lab.r.info.render.calls;
          data.triangles = lab.r.info.render.triangles;
          if (id !== "H" && (test === "clay" || test === "dense")) {
            const bytes = new Uint8Array(
              gl.drawingBufferWidth * gl.drawingBufferHeight * 4,
            );
            gl.readPixels(
              0,
              0,
              gl.drawingBufferWidth,
              gl.drawingBufferHeight,
              gl.RGBA,
              gl.UNSIGNED_BYTE,
              bytes,
            );
            if (masked) {
              let peak = 0,
                changed = 0,
                sum = 0;
              for (let i = 0; i < bytes.length; i++) {
                const d = Math.abs(bytes[i] - masked[i]);
                if (d > 0) changed++;
                peak = Math.max(peak, d);
                sum += d;
              }
              row.maskDiff = { peak, changed, mean: sum / bytes.length };
            } else masked = bytes;
          }
          data.long = {
            gpu16: gpu.filter((x) => x > 16.67).length,
            gpu33: gpu.filter((x) => x > 33.33).length,
            max: gpu.length ? Math.max(...gpu) : null,
            wait33: wait.filter((x) => x > 33.33).length,
          };
          data.gpu = quant(gpu);
          data.submitWait = quant(wait);
        };
        await bench(style);
        if (id === "H") continue;
        if (style === "clay") {
          // 只替换白模材质，保留同一网格、激活键、形态纹理及相机，测量跳过空通道的收益。
          const simple = new T.MeshStandardMaterial({ color: 0xe5daca });
          const saved = a.meshes.map((m) => m.material);
          for (const m of a.meshes)
            if (m.visible && m.name !== "TrainingShorts") m.material = simple;
          await bench("dense");
          a.meshes.forEach((m, i) => {
            m.material = saved[i];
          });
          simple.dispose();
        }
        if (style === "clay") {
          // 零权重保留形态纹理和着色器分支。移除输入时更换几何体，保证程序重新编译。
          const active = a.meshes.filter(
            (m) => m.visible && m.morphTargetInfluences?.length,
          );
          for (const m of active) m.morphTargetInfluences!.fill(0);
          await bench("zero");
          const originals = active.map((m) => m.geometry);
          for (const m of active) {
            const bare = new T.BufferGeometry();
            bare.index = m.geometry.index;
            bare.attributes = m.geometry.attributes;
            bare.boundingSphere = m.geometry.boundingSphere;
            m.geometry = bare;
          }
          await bench("plain");
          active.forEach((m, i) => {
            m.geometry.dispose();
            m.geometry = originals[i];
          });
        }
      }
    }
  // 动作实验计入原采样、同步和二次解算，不含绘制与资产装配。
  out.coordination = {};
  for (const id of ["D", "E"])
    for (const mode of [
      "seatWatch",
      "standPhone",
      "next",
      "seatPhone",
      "rodWatch",
    ] as const) {
      await run({ mode, scheme: id, style: "cloth", motion: true });
      const result: Record<string, number[]> = {};
      for (const motion of [false, true]) {
        const times = [];
        for (let i = 0; i < 14; i++) {
          const start = performance.now();
          for (let j = 0; j < 6; j++) {
            const t = ((i * 6 + j) * lab.run.duration) / 84;
            lab.state.t = t;
            lab.sample(motion);
            pose(
              lab.models.get(id)!,
              id,
              { ...lab.state, motion },
              false,
              lab.run.walk.seated,
            );
          }
          if (i >= 2) times.push((performance.now() - start) / 6);
        }
        result[motion ? "improved" : "original"] = quant(times);
      }
      out.coordination[id + "-" + mode] = result;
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
    await run({ mode, scheme: "E", t: 1 });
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
export async function sweep(
  lab: Studio,
  mode: State["mode"],
  side: State["side"] = "R",
  motion = true,
  height = 185,
) {
  const L = { ...neutral, elbow: 145, knee: 120, roll: 80, wrist: 33 },
    R = { ...L, roll: -80, wrist: -33 };
  await lab.update({
    ...defaults,
    mode,
    height,
    side,
    motion,
    t: 0,
    view: "angle",
    L: mode === "cycle" ? L : { ...neutral },
    R: mode === "cycle" ? R : { ...neutral },
    scheme: "DE",
  });
  const n = Math.ceil(lab.run.duration * 30),
    rows: any = {},
    prev = new Map<string, V[]>();
  let teaMM = 0;
  const returnPath: number[][] = [];
  const spots = new Map<Character, [T.SkinnedMesh, number][]>();
  for (const [id, a] of lab.models) {
    rows[id] = {
      maxStep: 0,
      skinStep: 0,
      at: 0,
      maxRollStep: 0,
      lengthError: 0,
      stillArm: 0,
      holdError: 0,
    };
    const pts: [T.SkinnedMesh, number][] = [];
    for (const m of a.meshes) {
      if (!/^(Biceps|Arms|Legs|Shirt|Pants)$/.test(m.name)) continue;
      const q = m.geometry.attributes.position;
      for (let i = 0; i < q.count; i += 19) {
        const p = new V().fromBufferAttribute(q, i);
        if (
          ["ShinL", "ShinR", "ForeL", "ForeR", "UpperL", "UpperR"].some(
            (k) => a.rig.rest[k].distanceTo(p) < 0.102,
          )
        )
          pts.push([m, i]);
      }
    }
    spots.set(a, pts);
  }
  const rotations = new Map<string, Q>(),
    start = new Map<string, V>();
  for (let i = 0; i <= n; i++) {
    lab.state.t = (i * lab.run.duration) / n;
    lab.draw();
    if (lab.tea && lab.state.t >= 1 && lab.state.t <= 5)
      teaMM = Math.max(teaMM, lab.tea.error());
    for (const [id, a] of lab.models) {
      if (mode === "standPhone" && id === "D" && lab.state.t > 1.8)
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
      const r = a.rig,
        row = rows[id];
      for (const s of ["L", "R"]) {
        for (const [l, u] of [
          ["Upper", "Fore"],
          ["Fore", "Hand"],
          ["Thigh", "Shin"],
          ["Shin", "Foot"],
        ]) {
          const actual = r.pos(l + s).distanceTo(r.pos(u + s));
          row.lengthError = Math.max(
            row.lengthError,
            Math.abs(actual - r.link(l + s, u + s).length()) * 1000,
          );
        }
        for (const bone of [
          "Upper",
          "Fore",
          "Elbow",
          "Roll1",
          "Roll2",
          "Roll3",
          "Hand",
        ]) {
          const key = id + bone + s,
            q = r.delta[bone + s],
            before = rotations.get(key);
          if (before)
            row.maxRollStep = Math.max(
              row.maxRollStep,
              (q.angleTo(before) * 180) / Math.PI,
            );
          rotations.set(key, q.clone());
        }
        for (const bone of ["Hand", "Fore", "Upper"]) {
          const p = r.pos(bone + s),
            key = id + bone + s;
          if (!i) start.set(key, p);
          const drift = p.distanceTo(start.get(key)!) * 1000;
          if (["arc", "pole", "twist", "sweep"].includes(mode) && s !== side)
            row.stillArm = Math.max(row.stillArm, drift);
          if (mode === "pole" && s === side && bone === "Hand")
            row.holdError = Math.max(row.holdError, drift);
        }
      }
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
  for (const row of Object.values(rows) as Record<string, number>[]) {
    for (const [k, v] of Object.entries(row)) row[k] = +v.toFixed(5);
    if (
      row.lengthError > 0.05 ||
      row.holdError > 0.05 ||
      row.stillArm > 0.05 ||
      row.maxRollStep > 55
    )
      throw Error(mode + " 关节跳变或接触偏移 " + JSON.stringify(row));
  }
  return { frames: n + 1, rows, returnPath, teaMM };
}

// 在导出的 E 上按绑定坐标查找原食指接触点，不能沿用重布线前的顶点序号。
// 只绘制 E，A 保留控制器的原始解，供托书、握竿、腕表及手机的接触姿态比对。
export async function contacts(lab: Studio) {
  const results: Record<string, Record<string, number>> = {};
  for (const height of [185, 180]) {
    for (const mode of [
      "seatTap",
      "standTap",
      "seatWatch",
      "standWatch",
      "next",
      "prev",
      "rod",
      "rodWatch",
    ] as const) {
      const touch = mode.endsWith("Tap"),
        watch = mode.endsWith("Watch");
      const side = watch ? "L" : "R";
      await lab.update({
        ...defaults,
        mode,
        height,
        side,
        scheme: "E",
        motion: true,
        style: "cloth",
        t: 0,
      });
      const { a, A, device } = lab.run;
      const d = lab.models.get("E")!;
      const arms = (m: Character) => m.meshes.find((q) => q.name === "Arms")!;
      const source = arms(a),
        skin = arms(d);
      let idx = -1;
      if (touch) {
        const bind = new V().fromBufferAttribute(
          source.geometry.attributes.position,
          A.phone!.pad,
        );
        const positions = skin.geometry.attributes.position;
        for (let i = 0; i < positions.count; i++) {
          if (
            new V().fromBufferAttribute(positions, i).distanceTo(bind) < 1e-6
          ) {
            idx = i;
            break;
          }
        }
        if (idx < 0) throw Error("无法定位指腹");
      }
      const fingertips: number[] = [];
      if (touch) {
        const attrs = skin.geometry.attributes;
        const tip = skin.skeleton.bones.indexOf(d.bones.D23L);
        for (let i = 0; i < attrs.position.count; i++)
          if (attrs.skinIndex.getX(i) === tip) fingertips.push(i);
      }
      const begin = touch
        ? seconds.phone
        : watch
          ? seconds.watch
          : mode === "rod"
            ? 0
            : seconds.approach;
      const duration = touch
        ? 0.85 + seconds.tap
        : watch
          ? 0.85
          : mode === "rod"
            ? 0
            : seconds.turn;
      const n = Math.max(1, Math.ceil(30 * duration));
      let delta = 0,
        angle = 0,
        contact = 0,
        minScreen = Infinity,
        nearest = Infinity,
        maxStep = 0;
      let prev: V | undefined;
      const center = seconds.phone + 0.31 + seconds.tap / 2;
      const times = Array.from(
        { length: n + 1 },
        (_, i) => begin + (duration * i) / n,
      );
      if (touch) times.push(center);
      for (const t of times.sort((a, b) => a - b)) {
        lab.state.t = t;
        lab.draw();
        for (const s of watch || touch || mode === "rod"
          ? [side]
          : ["L", "R"]) {
          const bone = "Hand" + s;
          delta = Math.max(
            delta,
            d.rig.pos(bone).distanceTo(a.rig.pos(bone)) * 1000,
          );
          angle = Math.max(
            angle,
            (d.rig.delta[bone].angleTo(a.rig.delta[bone]) * 180) / Math.PI,
          );
        }
        if (touch) {
          const hand = d.rig.pos("HandL");
          if (prev) maxStep = Math.max(maxStep, 1000 * prev.distanceTo(hand));
          prev = hand;
          const pad = skin
            .getVertexPosition(idx, new V())
            .applyMatrix4(skin.matrixWorld);
          const local = device!.root.worldToLocal(pad);
          if (
            Math.abs(local.x) < width / 2 &&
            Math.abs(local.y) < phoneHeight / 2
          )
            minScreen = Math.min(minScreen, local.z - face);
          if (
            Math.abs(local.x) < width / 2 + 42 &&
            Math.abs(local.y) < phoneHeight / 2 + 42
          ) {
            const m = device!.root.matrixWorld
              .clone()
              .invert()
              .multiply(skin.matrixWorld);
            const point = new V();
            for (const i of fingertips) {
              skin.getVertexPosition(i, point).applyMatrix4(m);
              if (
                Math.abs(point.x) < width / 2 &&
                Math.abs(point.y) < phoneHeight / 2
              )
                nearest = Math.min(nearest, point.z - face);
            }
          }
          if (t === center)
            contact = local.distanceTo(
              A.phone!.target.clone().multiplyScalar(1000),
            );
        }
      }
      const row = {
        frames: times.length,
        wristMM: delta,
        rotationDeg: angle,
        ...(touch
          ? {
              padMM: contact,
              minPadZMM: minScreen,
              minTipZMM: nearest,
              maxStepMM: maxStep,
            }
          : {}),
      };
      results[height + "-" + mode] = Object.fromEntries(
        Object.entries(row).map(([k, x]) => [k, +x.toFixed(5)]),
      );
      await raf();
    }
  }
  return results;
}
