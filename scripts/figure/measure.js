// 由 Playwright 在独立实验室中执行。计时循环不读像素，不含截屏与资源下载。
async () => {
  const s = window.studio,
    r = s.renderer,
    g = r.getContext(),
    ext = g.getExtension("EXT_disjoint_timer_query_webgl2");
  const now = () => performance.now(),
    next = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const result = {
    gpu: g.getParameter(
      g.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL,
    ),
    init: s.elapsed,
    frames: [],
    models: [],
    changes: [],
    scan: [],
    mesh: {},
    resources: [],
    textures: [],
  };
  const show = (o) => s.show(o);
  const stats = () => [
    r.info.render.calls,
    r.info.render.triangles,
    r.info.memory.geometries,
    r.info.memory.textures,
    r.info.programs.length,
  ];
  const total = (a) => a.reduce((x, y) => x + y, 0);
  const range = (a) => {
    a.sort((x, y) => x - y);
    return {
      median: a[a.length >> 1],
      p95: a[Math.floor(0.95 * a.length)],
      mean: total(a) / a.length,
      max: a.at(-1),
    };
  };
  await show({ hidden: true, pose: 9, view: 8 });
  const types = new Set(),
    materials = new Set();
  let bytes = 0;
  for (const m of s.meshes) {
    const a = m.geometry.attributes;
    const size = (b) =>
      b.isInterleavedBufferAttribute ? b.data.array.buffer : b.array.buffer;
    for (const b of [m.geometry.index, ...Object.values(a)]) types.add(size(b));
    const targets = m.morphTargetInfluences?.length || 0;
    bytes += targets * 32 * a.position.count;
    const part = {
      triangles: m.geometry.index.count / 3,
      visible: m.visible,
      targets,
    };
    if (m.name === "Arms") {
      let count = 0;
      const index = m.geometry.index;
      for (let i = 0; i < index.count; i += 3) {
        if (
          [0, 1, 2].some((j) =>
            /^(Palm|Hand|D\d)/.test(
              m.skeleton.bones[a.skinIndex.getX(index.getX(i + j))].name,
            ),
          )
        )
          count++;
      }
      part.handTriangles = count;
    }
    result.mesh[m.name] = part;
  }
  result.geometryBytes = bytes + total([...types].map((a) => a.byteLength));
  s.scene.traverseVisible((o) => {
    if (o.material) materials.add(o.material);
  });
  const tex = new Set();
  for (const mat of materials)
    for (const a of Object.values(mat))
      if (a?.isTexture && a.image) tex.add(a.image);
  result.textures = [...tex].map((a) => [a.width, a.height]);
  result.materials = materials.size;
  result.bones = Object.keys(s.r.bones).length;
  result.draw = stats();
  for (const p of [
    0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
    21,
  ]) {
    const t = now();
    await show({ pose: p, t: 0 });
    result.changes.push([p, now() - t]);
  }
  for (const p of [1, 2, 4, 5, 7, 8, 9, 10, 11, 12, 16, 17, 18, 19, 20, 21]) {
    await show({ pose: p, t: 0 });
    const obj = {
      pose: p,
      reachErrorMM: 0,
      wristDegrees: 0,
      maxStep: 0,
      footMM: 0,
      frame: 0,
    };
    let last = {},
      first = {};
    for (let i = 0; i <= 360; i++) {
      s.advance(i / 60);
      for (const k of ["R", "L"]) {
        const { hand, q, elbow, goal } = s.state.limbs[k];
        obj.reachErrorMM = Math.max(
          obj.reachErrorMM,
          hand.distanceTo(goal) * 1000,
        );
        obj.wristDegrees = Math.max(
          obj.wristDegrees,
          (hand
            .clone()
            .sub(elbow)
            .angleTo(hand.clone().set(0, -1, 0).applyQuaternion(q)) *
            180) /
            Math.PI,
        );
        const foot = s.r.pos("Foot" + k);
        if (i === 0) first[k] = foot;
        obj.footMM = Math.max(obj.footMM, foot.distanceTo(first[k]) * 1000);
        for (const bone of [
          "Upper",
          "Fore",
          "Hand",
          "Roll1",
          "Roll2",
          "Roll3",
          "D13",
          "D23",
          "D53",
        ]) {
          const name = bone + k,
            rot = s.r.delta[name];
          if (i > 0) {
            const angle = (rot.angleTo(last[name]) * 180) / Math.PI;
            if (angle > obj.maxStep) {
              obj.maxStep = angle;
              obj.frame = i;
              obj.bone = name;
            }
          }
          last[name] = rot.clone();
        }
      }
    }
    result.scan.push(obj);
  }
  for (const p of [0, 9, 12]) {
    await show({ pose: p, t: 0 });
    const q = [],
      cpu = [],
      gpu = [],
      times = [],
      ik = [];
    for (let i = 0; i < 115; i++) {
      await next();
      times.push(now());
      const query = ext ? g.createQuery() : null;
      if (query) g.beginQuery(ext.TIME_ELAPSED_EXT, query);
      s.seek((i % 90) / 15);
      if (query) {
        g.endQuery(ext.TIME_ELAPSED_EXT);
        q.push(query);
      }
    }
    for (let i = 0; i < 160; i++) {
      let cost = 0;
      const start = now();
      for (let j = 0; j < 10; j++) {
        s.advance((i % 120) / 20);
        cost += s.state.cost;
      }
      cpu.push((now() - start) / 10);
      ik.push(cost / 10);
    }
    await next();
    for (const query of q) {
      if (
        g.getQueryParameter(query, g.QUERY_RESULT_AVAILABLE) &&
        !g.getParameter(ext.GPU_DISJOINT_EXT)
      )
        gpu.push(g.getQueryParameter(query, g.QUERY_RESULT) / 1e6);
      g.deleteQuery(query);
    }
    result.frames.push({
      pose: p,
      cpu: range(cpu),
      armIK: range(ik),
      gpu: gpu.length ? range(gpu) : null,
      gpuSamples: gpu.length,
      interval: range(times.slice(11).map((v, i) => v - times[i + 10])),
      draw: stats(),
    });
  }
  for (let j = 0; j < 3; j++)
    for (const model of ["quaternius", "makehuman", "base", "angler"]) {
      await show({ model, pose: 0, view: 8, t: 0 });
      await next();
      result.models.push([
        model,
        s.elapsed,
        ...stats(),
        Object.keys(s.r.bones).length,
      ]);
    }
  for (let j = 0; j < 6; j++) {
    for (const p of [5, 7, 8, 9, 12, 18, 19, 20, 21]) {
      await show({ pose: p, t: 1 });
      s.seek(3);
    }
    result.resources.push(stats());
  }
  return result;
};
