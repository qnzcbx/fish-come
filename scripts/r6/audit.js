// 在无场景依赖的页面上单独测量首载、编译、绘制及卸载。
async (id) => {
  const { createInstance, cacheStats } =
    await import("/src/character-core/index.ts");
  const { angler, balanced } =
    await import("/src/characters/angler/profile.ts");
  const { sampleAction } = await import("/src/characters/angler/actions.ts");
  const { equipment } = await import("/src/characters/angler/props.ts");
  const { disposeTree } = await import("/src/character-core/assets.ts");
  const profile = id === "full" ? angler : balanced;
  const T = await import("/scripts/r6/three.js");
  const r = new T.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true,
  });
  document.body.appendChild(r.domElement);
  r.setSize(1280, 720);
  const cam = new T.PerspectiveCamera(67, 1280 / 720, 0.009, 20),
    scene = new T.Scene();
  scene.background = new T.Color(0xaba9ad);
  const key = new T.DirectionalLight(0xfff7ee, 2);
  key.position.set(-3, 4, 3);
  scene.add(key, new T.HemisphereLight(0xfffafa, 0xe6d5cf, 1.5));
  const prop = equipment(scene);
  const now = () => performance.now(),
    start = now(),
    actor = await createInstance(profile);
  const initialized = now();
  scene.add(actor.root);
  const max = r.capabilities.maxTextureSize;
  const parts = [];
  function geometry(m) {
    const g = m.geometry;
    const attrs = [g.index, ...Object.values(g.attributes)].filter(Boolean);
    const n = g.attributes.position.count,
      k = g.morphAttributes.position?.length ?? 0;
    const texels = n * (g.morphAttributes.normal ? 2 : 1);
    const bytes = (list) => list.reduce((b, a) => b + a.array.byteLength, 0);
    return {
      name: m.name,
      visible: m.visible,
      n,
      triangles: g.index.count / 3,
      k,
      attrs: bytes(attrs),
      morph: bytes(Object.values(g.morphAttributes).flat()),
      texture: Math.min(texels, max) * Math.ceil(texels / max) * 16 * k,
      keys: Object.keys(m.morphTargetDictionary ?? {}),
    };
  }
  function sample(p, t) {
    const s = actor.sample(sampleAction(p, t), t);
    prop.update(actor.rig, p, t, s, true, true);
    return s;
  }
  function show(p, fp) {
    actor.setVisibility(true, fp);
    sample(p, 0);
    if (fp) {
      const neck = actor.rig.pos("Neck");
      cam.position
        .copy(actor.rig.pos("Eye"))
        .sub(neck)
        .applyAxisAngle(new T.Vector3(1, 0, 0), p === 16 ? 0.22 : 0.55)
        .add(neck);
      cam.rotation.set(
        p === 16 ? -1.338 : -1.3,
        Math.PI + (p === 16 ? 0.32 : 0),
        0,
        "YXZ",
      );
    } else {
      cam.position.set(-0.87, 1.35, 1.55);
      cam.lookAt(0, 1.14, 0.13);
    }
  }
  show(9, true);
  for (const m of actor.meshes) parts.push(geometry(m));
  const before = now();
  await r.compileAsync(scene, cam);
  const compiled = now();
  r.render(scene, cam);
  const submit = now();
  const g = r.getContext(),
    f = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0);
  g.flush();
  while (g.clientWaitSync(f, 0, 0) === g.TIMEOUT_EXPIRED)
    await new Promise((ok) => requestAnimationFrame(ok));
  g.deleteSync(f);
  const end = now();
  const tex = new Set();
  scene.traverseVisible((o) => {
    if (o.material)
      for (const v of Object.values(o.material))
        if (v?.isTexture) tex.add(v.image);
  });
  const network = performance
    .getEntriesByType("resource")
    .find((x) => x.name.endsWith(profile.url));
  const result = {
    device: g.getParameter(
      g.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL,
    ),
    id,
    network: network?.toJSON(),
    ...actor.timing,
    init: initialized - start,
    props: before - initialized,
    compile: compiled - before,
    firstSubmit: submit - compiled,
    firstVisible: end - start,
    parts,
    bones: Object.keys(actor.bones).length,
    images: [...tex].map((i) => [i.width, i.height]),
    draw: { ...r.info.render },
    memory: { ...r.info.memory },
    programs: r.info.programs.length,
    tests: [],
  };
  const shots = {};
  for (const [p, fp] of [
    [9, true],
    [16, true],
    [1, false],
    [2, false],
    [5, false],
    [0, false],
  ]) {
    show(p, fp);
    r.render(scene, cam);
    shots[p] = r.domElement.toDataURL();
    const cpu = [],
      ik = [];
    for (let i = 0; i < 60; i++) {
      let ms = 0;
      const t = now();
      for (let j = 0; j < 12; j++) ms += sample(p, (i * 12 + j) / 120).cost;
      cpu.push((now() - t) / 12);
      ik.push(ms / 12);
    }
    result.tests.push({ p, fp, cpu, ik, draw: { ...r.info.render } });
  }
  actor.dispose();
  prop.dispose();
  disposeTree(scene);
  r.dispose();
  result.end = { ...r.info.memory, assets: cacheStats() };
  return { result, shots };
};
