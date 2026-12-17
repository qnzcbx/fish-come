// 仅由 Playwright 注入，正式渲染器不挂载分析代码。
async ({ refresh, groups = ["near", "woods"] }) => {
  const { r, scene, cam, T, exterior } = window.measure,
    gl = r.getContext();
  const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  const water = exterior.water;
  function classify(o) {
    for (let a = o; a; a = a.parent) {
      if (a.userData.budget) return a.userData.budget;
      if (a.name === "valley") {
        if (o === water) return "pond";
        if (o.material.map?.name === "bark")
          return o.isInstancedMesh ? "woods" : "near";
        if (o.isInstancedMesh) {
          if (o.material.alphaTest > 0) return "woods";
          if (o.castShadow) return "near";
          return "herbs";
        }
        if (o.material.color?.getHex() === 0xffeec9) return "herbs";
        return "terrainSky";
      }
      if (["timber", "pitch", "door", "sash-1", "sash1"].includes(a.name))
        return "building";
      if (["furniture", "writing table", "drawer", "curtains"].includes(a.name))
        return "furniture";
    }
    return o.parent ? "desk" : "post";
  }
  const objects = {},
    passes = {},
    timings = {},
    queries = [],
    buffers = new Set(),
    tex = new Set(),
    alpha = [];
  const add = (dict, k, n) => {
    const stat = (dict[k] ??= { calls: 0, tris: 0 });
    stat.calls++;
    stat.tris += n;
  };
  let bufferBytes = 0,
    textureBytes = 0;
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry,
      k = classify(o);
    add(
      objects,
      k,
      ((g.index?.count ?? g.attributes.position.count) / 3) *
        (o.isInstancedMesh ? o.count : 1),
    );
    for (const a of [
      g.index,
      ...Object.values(g.attributes),
      o.instanceColor,
      o.instanceMatrix,
    ]) {
      if (a && !buffers.has(a.array)) {
        buffers.add(a.array);
        bufferBytes += a.array.byteLength;
      }
    }
    for (const t of [
      ...Object.values(o.material),
      ...Object.values(o.material.uniforms ?? {}).map((v) => v.value),
    ]) {
      if (
        !t?.isTexture ||
        !t.image?.width ||
        tex.has(t.source) ||
        t.isRenderTargetTexture
      )
        continue;
      tex.add(t.source);
      textureBytes +=
        t.image.width * t.image.height * 4 * (t.generateMipmaps ? 4 / 3 : 1);
    }
    if (o.material.alphaTest > 0 && groups.includes(k))
      alpha.push(o);
  });
  const orig = r.renderBufferDirect,
    shadow = r.shadowMap.render,
    before = water.onBeforeRender,
    render = r.render;
  let pass = "main",
    active = false;
  function scope(name, fn) {
    const prev = pass;
    pass = name;
    let q;
    if (ext && active && prev === "main") {
      q = gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
    }
    const result = fn();
    if (q) {
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      queries.push([name, q]);
    }
    pass = prev;
    return result;
  }
  r.renderBufferDirect = function (...a) {
    const i = r.info.render,
      old = i.calls,
      tri = i.triangles;
    const result = orig.apply(this, a);
    if (active && i.calls > old)
      add((passes[pass] ??= {}), classify(a[4]), i.triangles - tri);
    return result;
  };
  r.shadowMap.render = function (...a) {
    return scope("shadow", () => shadow.apply(this, a));
  };
  water.onBeforeRender = function (...a) {
    return scope("reflection", () => before.apply(this, a));
  };
  r.render = function (...a) {
    return a[0].isMesh
      ? scope("post", () => render.apply(this, a))
      : render.apply(this, a);
  };
  const next = () => new Promise((res) => requestAnimationFrame(res));
  let f = cabin.metrics().frames;
  if (refresh) {
    r.shadowMap.needsUpdate = true;
    exterior.invalidate();
  }
  active = true;
  while (cabin.metrics().frames === f) await next();
  active = false;
  const frame = cabin.metrics();
  r.renderBufferDirect = orig;
  r.shadowMap.render = shadow;
  water.onBeforeRender = before;
  r.render = render;
  for (const [name, q] of queries) {
    for (
      let i = 0;
      i < 100 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE);
      i++
    )
      await next();
    if (
      gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) &&
      !gl.getParameter(ext.GPU_DISJOINT_EXT)
    )
      (timings[name] ??= []).push(
        gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6,
      );
    gl.deleteQuery(q);
  }
  // 关闭深度测试进行加法混合，估计裁切前后的像素覆盖上界。
  const coverage = {};
  if (!refresh)
    for (const k of groups) {
      const s = new T.Scene(),
        list = [];
      for (const o of alpha.filter((o) => classify(o) === k)) {
        const a = o.isInstancedMesh
          ? new T.InstancedMesh(o.geometry, o.material, 0)
          : new T.Mesh(o.geometry, o.material);
        if (o.isInstancedMesh) {
          a.instanceMatrix = o.instanceMatrix;
          a.count = o.count;
        }
        a.matrixAutoUpdate = false;
        a.matrix.copy(o.matrixWorld);
        const mat = new T.MeshBasicMaterial({
          transparent: true,
          depthWrite: false,
          depthTest: false,
          blending: T.AdditiveBlending,
          side: T.DoubleSide,
          map: o.material.map,
          alphaTest: o.material.alphaTest,
        });
        mat.forceSinglePass = true;
        mat.onBeforeCompile = (sh) => {
          if (o.geometry.attributes.tile)
            sh.vertexShader =
              "attribute vec2 tile;\n" +
              sh.vertexShader.replace(
                "#include <uv_vertex>",
                "#include <uv_vertex>\nvMapUv=(uv+tile)/vec2(4.,3.);",
              );
          sh.fragmentShader = sh.fragmentShader.replace(
            "#include <opaque_fragment>",
            "gl_FragColor=vec4(1./255.,0.,0.,1.);",
          );
        };
        mat.customProgramCacheKey = () => String(!!o.geometry.attributes.tile);
        mat.toneMapped = false;
        a.material = mat;
        s.add(a);
        list.push(mat);
      }
      const rt = new T.WebGLRenderTarget(480, 270, { depthBuffer: false }),
        data = new Uint8Array(480 * 270 * 4);
      const draw = () => {
        r.setRenderTarget(rt);
        r.render(s, cam);
        r.readRenderTargetPixels(rt, 0, 0, 480, 270, data);
        r.setRenderTarget(null);
        let sum = 0,
          covered = 0,
          peak = 0;
        for (let i = 0; i < data.length; i += 4) {
          sum += data[i];
          covered += Number(data[i] > 0);
          peak = Math.max(peak, data[i]);
        }
        return { screens: sum / 129600, covered: covered / 129600, peak };
      };
      const after = draw();
      for (const m of list) {
        m.alphaTest = 0;
        m.needsUpdate = true;
      }
      coverage[k] = { before: draw(), after };
      list.forEach((m) => m.dispose());
      rt.dispose();
    }
  return {
    objects,
    passes,
    frame,
    bufferBytes,
    textureBytes,
    coverage,
    timerExtension: !!ext,
    timings,
  };
};
