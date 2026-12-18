// 时间从正式循环的输入前到提交后，GPU 查询覆盖鱼群、反射和最终合成。
async ([mode, key, warm, n]) => {
  const lab = loadLab,
    c = cabin,
    { r, probe } = lab,
    g = r.getContext(),
    ext = g.getExtension("EXT_disjoint_timer_query_webgl2");
  const start = performance.now(),
    before = performance.memory.usedJSHeapSize;
  const setup = await lab.select(mode, key);
  const next = () => new Promise((ok) => requestAnimationFrame(ok));
  const first = c.metrics().frames;
  while (c.metrics().completed <= first) await next();
  const visible = performance.now() - start;
  while (c.metrics().completed < first + warm) await next();
  const rows = [],
    queries = [];
  let query = null,
    last = 0;
  probe.hook = () => {
    if (!ext) return;
    query = g.createQuery();
    g.beginQuery(ext.TIME_ELAPSED_EXT, query);
  };
  probe.end = () => {
    if (query) {
      g.endQuery(ext.TIME_ELAPSED_EXT);
      queries.push(query);
      query = null;
    }
    const t = performance.now(),
      m = c.metrics();
    rows.push([
      t,
      last ? t - last : 0,
      probe.cpu,
      probe.animation,
      t - probe.start,
      m.calls,
      m.triangles,
      m.geometries,
      m.textures,
      m.programs,
      performance.memory.usedJSHeapSize,
      null,
    ]);
    last = t;
  };
  const stop = performance.now() + 5200;
  while (rows.length < n + 1 && performance.now() < stop) await next();
  probe.hook = probe.end = undefined;
  const end = c.metrics().frames;
  while (c.metrics().completed < end) await next();
  const disjoint = ext && g.getParameter(ext.GPU_DISJOINT_EXT);
  queries.forEach((q, i) => {
    if (!disjoint && g.getQueryParameter(q, g.QUERY_RESULT_AVAILABLE))
      rows[i][11] = g.getQueryParameter(q, g.QUERY_RESULT) / 1e6;
    g.deleteQuery(q);
  });
  const old = c.watch.inspect();
  return {
    setup,
    mode,
    key,
    visible,
    before,
    disjoint,
    rows: rows.slice(1),
    metrics: c.metrics(),
    old: [old.arm.root, old.grip.held, old.body.root].map(
      (o) => !!o.parent && o.visible,
    ),
    newBody: !!lab.actor?.root.visible,
    fish: c.pond().fish.ready,
  };
};
