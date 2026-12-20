// 仅在本机验收时动态加载。报告不包含人体顶点、求解表或权重。
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const round = (n) => +n.toFixed(5);
function metrics(values) {
  const n = values.length;
  if (!n) return null;
  values.sort((a, b) => a - b);
  return {
    n,
    median: round(values[n >> 1]),
    p95: round(values[Math.floor(n * 0.95)]),
    max: round(values[n - 1]),
    rms: round(Math.sqrt(values.reduce((a, b) => a + b * b, 0) / n)),
  };
}
function distances(a, b, map) {
  const errors = [];
  for (let i = 0; i < a.length / 3; i++) {
    const k = map ? map[i] : i;
    if (k < 0) continue;
    const j = 3 * k,
      l = 3 * i;
    errors.push(
      1000 * Math.hypot(a[l] - b[j], a[l + 1] - b[j + 1], a[l + 2] - b[j + 2]),
    );
  }
  return metrics(errors);
}
function match(rest, to) {
  // Blender 的轴变换给浮点绑定点引入亚微米舍入。遍历相邻格，拒绝距离超过 2 微米的对应点。
  const grid = (p, i) =>
    [0, 1, 2].map((k) => Math.round(p[i * 3 + k] * 250000));
  const index = new Map();
  for (let i = 0; i < to.length / 3; i++) index.set(grid(to, i).join(","), i);
  return Int32Array.from({ length: rest.length / 3 }, (_, i) => {
    const [x, y, z] = grid(rest, i);
    for (const a of [x, x - 1, x + 1])
      for (const b of [y, y - 1, y + 1])
        for (const c of [z, z - 1, z + 1]) {
          const j = index.get([a, b, c].join(","));
          if (
            j != null &&
            Math.hypot(
              ...[0, 1, 2].map((k) => rest[3 * i + k] - to[3 * j + k]),
            ) < 0.000002
          )
            return j;
        }
    return -1;
  });
}
export async function compare() {
  const lab = window.study;
  const results = {};
  let toF, toH;
  for (const [mode, t, angle] of [
    ["cup", 3],
    ["arc", 1.66],
    ["arc", 3.13],
    ["joint", 0, 145],
    ["rodWatch", 1.2],
    ["extend", 2.9],
  ]) {
    const s = {
      ...lab.state,
      mode,
      t,
      scheme: "HWPF",
      match: "joint",
      style: "uniform",
      view: "tea",
      focus: "torso",
    };
    if (angle) s.R = s.L = { ...s.L, elbow: angle, roll: 55 };
    await lab.update(s);
    const [w, p, f] = Array.from("WPF", (k) => lab.imported.get(k));
    const a = w.inspectFile(),
      b = p.inspectFile(),
      c = f.inspectFile();
    if (!toF) {
      toF = match(a.rest, c.rest);
      if (toF.some((x) => x < 0))
        throw Error("回导绑定点未全数配对 " + toF.filter((x) => x < 0).length);
      const i = w.model.geometry.index.array,
        j = lab.native.model.geometry.index.array;
      toH = new Int32Array(a.rest.length / 3).fill(-1);
      if (i.length !== j.length) throw Error("原生拓扑三角数不同");
      for (let k = 0; k < i.length; k++) {
        if (toH[i[k]] !== -1 && toH[i[k]] !== j[k])
          throw Error("H 三角角点顺序与 W 不同");
        toH[i[k]] = j[k];
      }
      results.rest = {
        portable: distances(a.rest, b.rest),
        blender: distances(a.rest, c.rest, toF),
        native: w.restDelta(toH, lab.native),
        matched: new Set(toH).size,
        live: f.histogram,
      };
    }
    const summary = (results[mode + t] = {
      native: distances(
        a.posed,
        lab.native.model.geometry.attributes.position.array,
        toH,
      ),
      portable: distances(a.posed, b.posed),
      blender: distances(a.posed, c.posed, toF),
      ablate: f.probe(),
      axes: { ...f.errors },
    });
    console.info(mode, summary.blender);
    await frame();
  }
  return results;
}

// 在已装配的环境中按 E F F E / F E E F 交错提交。共用机位、动作时间、背景与光照。
// GPU 查询覆盖 renderer.render，CPU 统计另列姿态到提交前及提交总耗时。每帧一次 rAF，不强制回读。
export async function speed({
  style,
  variants = "EF",
  count = 32,
  mode = "relax",
  flags = {},
}) {
  const lab = window.study,
    r = lab.r,
    gl = r.getContext(),
    ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  const dbg = gl.getExtension("WEBGL_debug_renderer_info");
  const now = () => performance.now();
  const record = {
    size: [gl.drawingBufferWidth, gl.drawingBufferHeight],
    gpu: dbg && gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL),
    heapBefore: performance.memory?.usedJSHeapSize,
    style,
    mode,
    flags,
    loaded: {},
    runs: {},
    timer: !!ext,
    dropped: 0,
  };
  const data = {};
  for (const id of variants) {
    const start = now();
    await lab.update({
      ...lab.state,
      scheme: Object.keys(data).join("") + id,
      style,
      mode,
      t: 0,
      match: "surface",
      view: "left",
      focus: "seat",
      ...flags,
    });
    const first = now() - start;
    gl.readPixels(1, 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    const actor =
      lab.imported.get(id) ?? (id === "H" || id === "G" ? lab.native : null);
    record.loaded[id] = {
      toSubmit: round(first),
      throughRead: round(now() - start),
      size: actor?.bytes,
      heap: performance.memory?.usedJSHeapSize,
    };
    data[id] = {
      gpu: [],
      beforeSubmit: [],
      cpu: [],
      solve: [],
      normal: [],
      cadence: [],
    };
  }
  const render = r.render,
    queue = [];
  let run, begin, stamp;
  function poll() {
    const lost = ext && gl.getParameter(ext.GPU_DISJOINT_EXT);
    while (queue.length) {
      const [q, id] = queue[0];
      if (!lost && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      if (lost) record.dropped++;
      else data[id].gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(q);
      queue.shift();
    }
  }
  r.render = function (...args) {
    stamp = now();
    const q = run && ext ? gl.createQuery() : null;
    if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
    const value = render.apply(this, args);
    if (q) {
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      queue.push([q, run]);
    }
    return value;
  };
  let prior, previous;
  try {
    for (let i = -4; i < count; i++) {
      const ids =
        variants.length === 1
          ? variants
          : i % 2
            ? variants
            : variants.split("").reverse().join("");
      for (const id of ids) {
        await frame();
        const at = now();
        if (prior && previous) data[previous].cadence.push(at - prior);
        prior = at;
        poll();
        run = previous = i >= 0 ? id : null;
        lab.state.scheme = id;
        lab.state.t =
          ((mode === "readingTea" ? lab.run.duration : 6) * Math.max(0, i)) /
          count;
        begin = now();
        lab.draw();
        const cpu = now() - begin;
        if (i < 0) continue;
        const d = data[id],
          a = lab.imported.get(id) ?? ("HG".includes(id) ? lab.native : null);
        if (a) {
          d.solve.push(a.timing.solveTime);
          d.normal.push(a.timing.normalTime);
        }
        d.cpu.push(cpu);
        d.beforeSubmit.push(stamp - begin);
        if (!record.runs[id])
          record.runs[id] = {
            calls: r.info.render.calls,
            triangles: r.info.render.triangles,
            geometries: r.info.memory.geometries,
            textures: r.info.memory.textures,
            bindBytes: a?.timing.bindBytes,
            palette: a?.timing.palette,
          };
      }
    }
    for (let j = 0; queue.length && j < 30; j++) {
      await frame();
      poll();
    }
    record.dropped += queue.length;
    for (const [q] of queue) gl.deleteQuery(q);
  } finally {
    r.render = render;
  }
  for (const [id, d] of Object.entries(data)) {
    for (const [key, v] of Object.entries(d)) record.runs[id][key] = metrics(v);
    record.runs[id].over33 = d.cadence.filter((t) => t > 33.333).length;
  }
  record.heapAfter = performance.memory?.usedJSHeapSize;
  return record;
}

export async function sweep(height, style, count = 48, selected) {
  const lab = window.study;
  const modes =
    "idle relax reach abduct standWatch seatWatch rodWatch standPhone seatPhone standTap seatTap lower read readLap next prev pinch cross drop across write seatSwipe pot cup twist pole sweep arc settle extend lap rod cycle unfold fold castLine drawLine".split(
      " ",
    );
  const report = { height, style, count: 0, modes: {}, fixed: {} };
  const keys = ["HandR", "HandL", "FootR", "FootL"];
  for (const mode of selected ?? modes) {
    const row = (report.modes[mode] = {
      times: [],
      minElbow: [180, 180],
      errors: [0, 0, 0, 0],
      maxStep: [0, 0, 0, 0],
    });
    const manual = ["cycle", "twist", "pole", "sweep", "arc"].includes(mode);
    let prev;
    await lab.update({
      ...lab.state,
      mode,
      style,
      height,
      scheme: "F",
      view: "left",
      focus: "seat",
      side: mode === "extend" ? "L" : "R",
      t: 0,
      match: manual ? "joint" : "surface",
    });
    const f = lab.imported.get("F");
    row.duration = lab.run.duration;
    for (let i = 0; i <= count; i++) {
      const t = (i * row.duration) / count;
      lab.state.t = t;
      lab.draw();
      const now = f.current;
      const elbow = ["L", "R"].map(
        (s) =>
          (now["Upper" + s]
            .clone()
            .sub(now["Fore" + s])
            .angleTo(now["Fore" + s].clone().sub(now["Hand" + s])) *
            180) /
          Math.PI,
      );
      keys.forEach((k, j) => {
        if (!Number.isFinite(now[k].length()))
          throw Error("无效位置 " + mode + k);
        row.errors[j] = Math.max(
          row.errors[j],
          round(f.goals[k].distanceTo(now[k]) * 1e3),
        );
        if (prev)
          row.maxStep[j] = Math.max(
            row.maxStep[j],
            round(now[k].distanceTo(prev[k]) * 1e3),
          );
        if (j < 2) row.minElbow[j] = Math.min(row.minElbow[j], round(elbow[j]));
      });
      if (
        i % (count / 4) === 0 ||
        (i === 8 && (mode === "pot" || mode === "cup"))
      ) {
        const face =
          mode === "cup"
            ? lab.models.get("F").root.worldToLocal(lab.tea.rim())
            : undefined;
        const c = f.contact(face);
        row.times.push(
          [round(t), ...c.feet, c.seat, c.sole, c.clothSeat, c.lip].map((n) =>
            isFinite(n) ? round(n) : null,
          ),
        );
      }
      prev = { ...now };
      report.count++;
      if (i % 8 === 0) await frame();
    }
  }
  for (const angle of [45, 90, 120, 135, 145]) {
    const ctrl = { ...lab.state.R, elbow: angle, roll: 45 };
    await lab.update({
      ...lab.state,
      mode: "joint",
      L: ctrl,
      R: ctrl,
      t: 0,
      match: "joint",
    });
    const f = lab.imported.get("F");
    report.fixed[angle] = { ...f.errors };
    report.count++;
  }
  return report;
}

// 抽样手指远半部的蒙皮表面。距离单位为毫米，杯和竿的代理体不代替完整网格碰撞检测。
export async function handMeasures() {
  const { rodLocal, offset } =
    await import("../../src/characters/angler/contacts.ts");
  const lab = window.study;
  const report = [];
  for (const height of [185, 180])
    for (const [mode, times] of [
      ["cup", [1, 2.76, 3, 4.8]],
      ["next", [1.2, 1.64, 1.8]],
      ["rodWatch", [1.2]],
      ["unfold", [1.2]],
      ["pot", Array.from({ length: 61 }, (_, i) => i / 10)],
    ])
      for (const handLayer of mode === "pot"
        ? ["refine"]
        : ["original", "bank", "refine"]) {
        await lab.update({
          ...lab.state,
          height,
          scheme: "F",
          view: "handEye",
          style: "cloth",
          focus: "Hand",
          mode,
          t: 0,
          match: "surface",
          handLayer,
        });
        const f = lab.imported.get("F"),
          a = lab.models.get("F");
        for (const t of times) {
          lab.state.t = t;
          lab.draw();
          const h = lab.run.a.state.limbs.R;
          const rod = mode === "unfold" ? 8 : 9;
          const dir = rodLocal(rod).applyQuaternion(h.q),
            grip = offset(rod).applyQuaternion(h.q).add(h.hand);
          const record = {
            height,
            mode,
            t,
            handLayer,
            wrist: ["HandL", "HandR"].map((k) =>
              round(f.goals[k].distanceTo(f.current[k]) * 1000),
            ),
            digits: {},
          };
          if (mode === "pot") {
            record.clearance = f.deskGap(lab.tea.table.position.z);
            record.hip = round(lab.run.a.rig.pos("Hips").x * 1000);
            record.side = round(
              (f.current.UpperR.x + f.current.UpperL.x) * 500,
            );
            let min = Infinity;
            for (const p of Object.values(f.pads()).flat()) {
              a.root.localToWorld(p);
              if (p.z < lab.tea.edge)
                min = Math.min(min, 1000 * (p.y - lab.tea.deskY));
            }
            record.rightGap = round(min);
            if (t >= 1 && t <= 5)
              record.sourceHandError = round(lab.tea.error());
          }
          for (const [k, points] of Object.entries(
            f.pads(mode === "pot" ? "l" : "r"),
          )) {
            let nearest = Infinity,
              inside = 0;
            for (const p of points) {
              if (mode === "rodWatch" || mode === "unfold") {
                p.sub(grip);
                nearest = Math.min(
                  nearest,
                  p.addScaledVector(dir, -p.dot(dir)).length() * 1000 - 14,
                );
                continue;
              }
              a.root.localToWorld(p);
              if (mode === "pot")
                nearest = Math.min(nearest, 1000 * (p.y - lab.tea.deskY));
              if (mode === "next")
                nearest = Math.min(
                  nearest,
                  p.distanceTo(lab.run.setup.paper.contact.corner) * 1000,
                );
              if (mode === "cup") {
                lab.tea.vessel.worldToLocal(p).multiplyScalar(1000);
                inside = Math.max(
                  inside,
                  Math.min(47 - Math.hypot(p.x, p.z), 72 - p.y, p.y - 32),
                );
                p.applyAxisAngle(p.clone().set(0, 1, 0), 0.28);
                // 以杯耳外缘的中段为线段近似。
                nearest = Math.min(
                  nearest,
                  Math.hypot(
                    p.x - 68,
                    p.z,
                    p.y - Math.min(55, Math.max(41, p.y)),
                  ) - 4.3,
                );
              }
            }
            record.digits[k] = {
              mm: round(nearest),
              ...(mode === "cup" ? { inside: round(inside) } : {}),
            };
          }
          report.push(record);
        }
      }
  return report;
}

// 图 29 的验收覆盖连续动作和单项切换。所有距离均以世界空间毫米计。
export async function deskContinuity(height) {
  const lab = window.study;
  const options = {
    ...lab.state,
    mode: "readingTea",
    scheme: "F",
    layout: "normal",
    style: "cloth",
    match: "surface",
    handLayer: "refine",
    height,
    view: "table",
    focus: "torso",
    t: 0,
  };
  await lab.update(options);
  const { run, tea } = lab,
    f = lab.imported.get("F"),
    root = lab.models.get("F").root;
  const world = (p) => root.localToWorld(p.clone());
  const position = (obj) => obj.getWorldPosition(root.position.clone());
  const fixed = () => ({
    table: position(tea.table),
    chair: position(tea.chair),
    book: position(tea.book),
    saucer: position(tea.saucer),
    hips: run.A.group.localToWorld(run.a.rig.pos("Hips").clone()),
    thighCenter: world(f.current.ThighL).lerp(world(f.current.ThighR), 0.5),
    leftFoot: world(f.current.FootL),
    rightFoot: world(f.current.FootR),
  });
  const base = fixed(),
    left = world(f.current.HandL),
    right = world(f.current.HandR);
  const home = { cup: position(tea.cup), pot: position(tea.pot) };
  const hz = 24,
    duration = run.duration,
    n = Math.ceil(hz * duration);
  const report = {
    height,
    hz,
    duration,
    frames: n + 1,
    drift: {},
    peak: {},
    min: {},
    marks: {},
    switches: [],
  };
  function record(table, key, value, op, start) {
    if (!Number.isFinite(value)) throw Error("无效读数 " + key);
    table[key] = round(op(table[key] ?? start, value));
  }
  const min = (k, v) => record(report.min, k, v, Math.min, Infinity);
  const peak = (k, v) => record(report.peak, k, v, Math.max, 0);
  const drift = (k, p, q) =>
    record(report.drift, k, p.distanceTo(q) * 1000, Math.max, 0);
  function checkFixed() {
    for (const [key, p] of Object.entries(fixed())) drift(key, p, base[key]);
    for (const k of ["HandL", "HandR", "FootL", "FootR"])
      peak("retarget", f.goals[k].distanceTo(f.current[k]) * 1000);
    peak("wrist", tea.error());
  }
  function mark() {
    const forward = run.a.rig
      .pos("Hips")
      .clone()
      .set(0, 0, 1)
      .applyQuaternion(run.a.rig.delta.Head);
    return {
      pitch: round((Math.asin(-forward.y) * 180) / Math.PI),
      cupMl: round(tea.liquid.cup),
      potMl: round(tea.liquid.pot),
    };
  }
  function draw(t) {
    lab.state.t = t;
    lab.draw();
  }
  const intoBook = tea.book.matrixWorld.clone().invert();
  // 在书本局部空间分别检查封皮、静止纸叠和正文。指尖允许搭在页角外侧的留白里。
  const { sheet } = run.setup.binding;
  function measureArms(leftStill, rightStill) {
    for (const side of ["l", "r"]) {
      const still = side === "l" ? leftStill : rightStill;
      let desk = Infinity,
        pages = Infinity,
        cover = Infinity,
        contact = Infinity,
        support = Infinity,
        margin = Infinity;
      if (still)
        for (const p of f.armSurface(side, true)) {
          p.applyMatrix4(root.matrixWorld);
          contact = Math.min(contact, p.y - tea.deskY);
          support = Math.min(support, tea.edge - p.z);
          p.applyMatrix4(intoBook);
          if (Math.abs(p.z) < 0.153)
            margin = Math.min(margin, Math.abs(p.x) - 0.205);
        }
      for (const p of f.armSurface(side)) {
        p.applyMatrix4(root.matrixWorld);
        const above = p.y - tea.deskY;
        desk = Math.min(desk, Math.max(above, -0.046 - above, p.z - tea.edge));
        p.applyMatrix4(intoBook);
        const x = Math.abs(p.x),
          z = Math.abs(p.z);
        if (x > 0.3 || z > 0.225) continue;
        cover = Math.min(cover, Math.max(x - 0.2465, z - 0.1635, p.y - 0.01));
        const u = Math.min(1, Math.max(0, (x - 0.0004) / 0.227));
        const v = Math.max(
          0,
          Math.min(1, 0.5 - (p.z - 0.001 * Math.sin(u * 8)) / 0.304),
        );
        pages = Math.min(
          pages,
          Math.max(x - 0.2274, z - 0.153, p.y - sheet(u, v)),
        );
      }
      min("armDesk" + side, desk * 1000);
      if (Number.isFinite(cover)) min("cover" + side, cover * 1000);
      if (Number.isFinite(pages)) min("pages" + side, pages * 1000);
      if (still) {
        min("textMargin" + side, margin * 1000);
        peak("cornerGap" + side, pages * 1000);
        min("onTable" + side, support * 1000);
        peak("palmGap" + side, contact * 1000);
      }
    }
  }
  let previous;
  for (let i = 0; i <= n; i++) {
    const t = Math.min(duration, i / hz);
    draw(t);
    checkFixed();
    if (t <= 14.5 || t === duration)
      drift("leftWrist", world(f.current.HandL), left);
    if (t <= 2 || t >= 6) drift("potAtRest", position(tea.pot), home.pot);
    if (t <= 8.5 || t >= 12.5) drift("cupAtRest", position(tea.cup), home.cup);
    const resting =
      t <= 1 ||
      (t >= 7 && t <= 7.5) ||
      (t >= 13.5 && t <= 14.5) ||
      t === duration;
    if (resting) drift("rightWristAtRest", world(f.current.HandR), right);
    measureArms(t <= 14.5 || t === duration, resting);
    const hand = world(f.current.HandR);
    if (previous)
      peak(
        t <= 14.5 ? "wristStepTea" : "wristStepPage",
        hand.distanceTo(previous) * 1000,
      );
    previous = hand;
    if (t >= 10 && t <= 11)
      peak("lip", f.contact(root.worldToLocal(tea.rim())).lip);
    if ([0, 2, 4, 6, 8.5, 10, 10.5, 11, 12.5, 14, duration].includes(t))
      report.marks[t] = mark();
    for (const p of Object.values(f.pads()).flat().map(world)) {
      if (p.z < tea.edge) min("desk", 1000 * (p.y - tea.deskY));
      const radius = (obj) =>
        Math.hypot(p.x - obj.position.x, p.z - obj.position.z) * 1000;
      // 托盘使用上表面分段剖面。杯身上段用半径 47 mm 的圆柱包络。
      const r = radius(tea.saucer);
      const y =
        r < 33
          ? 9
          : r < 42
            ? 9 + ((r - 33) * 2) / 9
            : r < 57
              ? 11 + (r - 42) / 3
              : r < 68
                ? 16 + ((r - 57) * 5) / 11
                : 22;
      min("saucer", Math.max(r - 74, 1000 * (p.y - 0.76) - y));
      if (t <= 7.5 || t >= 13.5)
        min("passCup", Math.max(radius(tea.cup) - 47, 1000 * (p.y - 0.841)));
      if (t >= 7.5 && t <= 13.5) {
        const local = tea.cup.worldToLocal(p.clone()).multiplyScalar(1000);
        min(
          "upperCup",
          Math.max(
            Math.hypot(local.x, local.z) - 47,
            local.y - 72,
            32 - local.y,
          ),
        );
      }
    }
    if (i % 12 === 0) await frame();
  }
  // 任意拖动后重新取样同一时刻。水量和姿态必须可复现。
  for (const t of [10.5, 0, 14, 4, 2, 8.5, 6, 12.5, 10.5]) {
    draw(t);
    if (JSON.stringify(mark()) !== JSON.stringify(report.marks[t]))
      throw Error("回拖不一致 " + t);
  }
  for (const mode of [
    "read",
    "readLap",
    "pot",
    "cup",
    "next",
    "prev",
    "pinch",
    "cross",
    "drop",
    "read",
  ]) {
    await lab.update({ ...options, mode, t: 0 });
    if (lab.run !== run || lab.tea !== tea)
      throw Error("切换时重建书桌 " + mode);
    for (const t of [
      0,
      mode === "pot" || mode === "cup" ? 3 : 1.64,
      run.duration,
    ]) {
      draw(t);
      checkFixed();
      if (t === 0 || t === run.duration) {
        drift("switchRight", world(f.current.HandR), right);
        drift("switchLeft", world(f.current.HandL), left);
        for (const k of ["cup", "pot"])
          drift("switch" + k, position(tea[k]), home[k]);
      }
    }
    if (mode === "prev" || mode === "readLap") {
      let prev;
      for (let j = 0; j <= Math.ceil(run.duration * hz); j++) {
        draw(Math.min(j / hz, run.duration));
        checkFixed();
        const lap = mode === "readLap";
        const hand = world(lap ? f.current.HandR : f.current.HandL);
        if (prev)
          peak(
            lap ? "wristStepLap" : "wristStepReverse",
            prev.distanceTo(hand) * 1000,
          );
        prev = hand;
        if (lap) drift("leftWrist", world(f.current.HandL), left);
        const resting = j === 0 || j >= run.duration * hz;
        measureArms(lap || resting, resting);
        if (j % 12 === 0) await frame();
      }
      report[mode === "prev" ? "reverseFrames" : "lapFrames"] =
        Math.ceil(run.duration * hz) + 1;
    }
    report.switches.push(mode);
  }
  return report;
}

// 只将本机 F 的当前网格通过管道交给本机 Blender 做三角形相交检查。无需中间 OBJ 或缓存文件。
export function fittedSurfaces(first) {
  const lab = window.study,
    f = lab.imported.get("F"),
    model = f.model;
  const encoded = (arr) => {
    const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    let s = "";
    for (let i = 0; i < bytes.length; i += 16384)
      s += String.fromCharCode(...bytes.subarray(i, i + 16384));
    return btoa(s);
  };
  const meshes = {};
  const send = (name, g, p) => {
    const o = { points: encoded(p) };
    if (first || /^(Table|Chair|Book|Pen|Leaf)/.test(name))
      o.index = encoded(
        g.index
          ? new Uint32Array(g.index.array)
          : Uint32Array.from({ length: p.length / 3 }, (_, i) => i),
      );
    meshes[name] = o;
  };
  const body = f.inspectFile();
  send("Body", model.geometry, body.posed);
  if (first) meshes.Body.rest = encoded(body.rest);
  const rows = f.editPose().map((x) => x.slice(1));
  const point = model.position.clone();
  for (const item of model.children.find((o) => o.isGroup).children) {
    const g = item.geometry,
      a = g.attributes,
      p = a.position,
      vertices = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      let u = 0,
        v = 0,
        w = 0,
        sum = 0;
      for (let j = 0; j < 3; j++) {
        const ws = a["fw" + j].array,
          js = a["fj" + j].array;
        for (let k = i * 4; k < i * 4 + 4; k++) {
          const weight = ws[k];
          if (!weight) break;
          const m = rows[js[k]];
          u += weight * (m[0] * x + m[1] * y + m[2] * z + m[3]);
          v += weight * (m[4] * x + m[5] * y + m[6] * z + m[7]);
          w += weight * (m[8] * x + m[9] * y + m[10] * z + m[11]);
          sum += weight;
        }
      }
      point.set(u / sum, v / sum, w / sum);
      if (a.fEase) point.add(point.clone().fromBufferAttribute(a.fEase, i));
      point.toArray(vertices, i * 3);
    }
    send(item.name, g, vertices);
    if (first) meshes[item.name].rest = encoded(p.array);
  }
  const root = lab.run.piece.root;
  root.updateWorldMatrix(true, true);
  const basis = model.matrixWorld.clone().invert();
  let j = 0;
  root.traverse((m) => {
    if (!m.isMesh) return;
    const p = m.geometry.attributes.position,
      vertices = new Float32Array(3 * p.count);
    const matrix = basis.clone().multiply(m.matrixWorld);
    for (let i = 0; i < p.count; i++)
      point
        .fromBufferAttribute(p, i)
        .applyMatrix4(matrix)
        .toArray(vertices, 3 * i);
    send("Watch" + j++, m.geometry, vertices);
  });
  if (lab.tea) {
    // 转成与人体相同的局部空间，以真实桌板与横枨做三角相交检查。
    let part = 0;
    const sendProp = (label, m) => {
      if (!m.isMesh) return;
      const g = m.geometry
        .clone()
        .applyMatrix4(basis.clone().multiply(m.matrixWorld));
      send(label + part++, g, g.attributes.position.array);
      g.dispose();
    };
    lab.tea.table.traverse((m) => sendProp("Table", m));
    lab.tea.chair.traverseVisible((m) => {
      if (m.isMesh && !m.material.transparent) sendProp("Chair", m);
    });
    // 排除投影平面。翻页时动页有独立的几何和夹持点。
    for (const child of lab.tea.book.children) {
      if (child.name === "turningLeaf") {
        // 捏纸的一手通过指腹夹点检验，另一手应完全避开正在下落的书页。
        const free = lab.state.mode === "prev" ? "Right" : "Left";
        child.traverseVisible((m) => {
          if (m.isMesh && !m.material.transparent) sendProp("Leaf" + free, m);
        });
        continue;
      }
      if (child.material?.transparent) continue;
      child.traverseVisible((m) =>
        sendProp(child.name === "pen" ? "Pen" : "Book", m),
      );
    }
  }
  return meshes;
}
