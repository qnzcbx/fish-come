// 在独立 WebGL2 上执行标本室的同一对顶点函数。变换反馈直接读取米制位移。
async () => {
  const { windShader, windClock } = await import("/src/world/grove/wind.ts");
  const { original } = await import("/src/lab/wind.js");
  const { sampleWind } = await import("/src/environment/weather.ts");
  const { specimen, skin } = lab.inspect();
  const [wood, leaf] = specimen.children[0].children;
  const gl = document.createElement("canvas").getContext("webgl2"),
    p = gl.createProgram();
  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, "#version 300 es\nprecision highp float;\n" + src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
    gl.deleteShader(s);
  }
  shader(
    gl.VERTEX_SHADER,
    "#define PETIOLE\n" +
      windShader.replaceAll("attribute ", "in ").replaceAll("uniform ", "in ") +
      original +
      `
   in vec3 point;
   in float seconds;
   out vec3 oldOffset,newOffset;
   void main(){
     vec3 n=vec3(0.,1.,0.);
     oldOffset=legacy(point,point+vec3(-.18,-.4135067,-2.16),seconds);
     newOffset=canopy(n);
     gl_Position=vec4(0.,0.,0.,1.);
   }`,
  );
  shader(gl.FRAGMENT_SHADER, "out vec4 color;void main(){color=vec4(1.);}");
  gl.transformFeedbackVaryings(
    p,
    ["oldOffset", "newOffset"],
    gl.INTERLEAVED_ATTRIBS,
  );
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(p));
  gl.useProgram(p);
  const groups = [],
    attrs = { point: [], phasePair: [], flex: [], hinge: [], blade: [] };
  function add(key, i, tree = wood) {
    groups.push(key);
    for (const [k, arr] of Object.entries(attrs)) {
      const a = tree.geometry.attributes[k === "point" ? "position" : k];
      if (!a) arr.push(1, 0, 0);
      else for (let d = 0; d < a.itemSize; d++) arr.push(a.getComponent(i, d));
    }
  }
  // 948 主树各环索引与旧版完全相同。取第一根低枝和冠层的各级分叉。
  for (let i = 0; i < 8; i++) add("root", 1683 + i * 90);
  for (let i = 0; i < 51; i++)
    add(
      wood.geometry.attributes.position.getY(i * 33) <= 1.78
        ? "lower"
        : "trunk",
      i * 33,
    );
  const first = 1683 + 8 * 90;
  let start = first;
  for (let i = 0; i < 13; i++) {
    add("primary", start + 13 * 16);
    add("base", start + 13 * 4);
    let branch = start + 221;
    for (let j = 0; j < 6; j++) {
      if (j % 2 === 0) add("secondary", branch + 7 * 8);
      branch += 64;
      for (let k = 0; k < 6; k++) {
        if (j === 0 && k % 3 === 0) add("twig", branch + 15);
        branch += 20;
        if (i === 0) {
          if (j === 0) add("sprout", branch + 16);
          branch += 60;
        }
      }
    }
    start = branch;
  }
  if (start !== wood.geometry.attributes.position.count)
    throw Error("枝条索引发生变化");
  for (let j = 0; j < leaf.geometry.attributes.position.count; j += 6 * 31) {
    add("petiole", j, leaf);
    add(
      leaf.geometry.attributes.uv.getX(j) < 0.25 ? "single" : "cluster",
      j + 4,
      leaf,
    );
  }
  const n = groups.length,
    frames = 900,
    bufs = {};
  function upload(name, array, count, divisor) {
    const b = (bufs[name] ??= gl.createBuffer()),
      i = gl.getAttribLocation(p, name);
    if (i < 0) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(array), gl.STATIC_DRAW);
    gl.vertexAttribPointer(i, array.length / count, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(i);
    gl.vertexAttribDivisor(i, divisor);
  }
  for (const [k, v] of Object.entries(attrs)) upload(k, v, n, 0);
  const buffer = gl.createBuffer(),
    result = new Float32Array(6 * n * frames);
  gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, buffer);
  gl.bufferData(
    gl.TRANSFORM_FEEDBACK_BUFFER,
    result.byteLength,
    gl.STREAM_READ,
  );
  gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, buffer);
  gl.enable(gl.RASTERIZER_DISCARD);
  const runs = {},
    wind = windClock(),
    flow = skin.flow.value.clone();
  for (const power of [0, 0.32, 0.86, 1.18, 2.05, 2.48]) {
    const rows = { seconds: [], flow: [], slow: [], fast: [] };
    for (let j = 0; j < frames; j++) {
      const time = j / 15;
      wind.clock.value = time;
      rows.seconds.push(time);
      rows.slow.push(...wind.slow.value.toArray());
      rows.fast.push(...wind.fast.value.toArray());
      rows.flow.push(...sampleWind(flow, time, power, 20).toArray());
    }
    for (const [k, v] of Object.entries(rows)) upload(k, v, frames, 1);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArraysInstanced(gl.POINTS, 0, n, frames);
    gl.endTransformFeedback();
    gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, result);
    const stats = {},
      track = [];
    for (let j = 0; j < frames; j++) {
      const row = {};
      for (let i = 0; i < n; i++) {
        const key = groups[i];
        const d = (stats[key] ??= {
          min: [1e5, 1e5],
          max: [0, 0],
          rise: [0, 0],
          count: 0,
        });
        if (!j) d.count++;
        for (let k = 0; k < 2; k++) {
          const off = (j * n + i) * 6 + 3 * k;
          const a =
            1000 * Math.hypot(result[off], result[off + 1], result[off + 2]);
          d.max[k] = Math.max(d.max[k], a);
          d.min[k] = Math.min(d.min[k], a);
          d.rise[k] = Math.max(d.rise[k], Math.abs(1000 * result[off + 1]));
          if (j % 3 === 0) {
            const pair = (row[key] ??= [0, 0]);
            pair[k] = Math.max(pair[k], a);
          }
        }
      }
      if (j % 3 === 0) track.push(row);
    }
    runs[power] = { stats, track };
  }
  const error = gl.getError();
  for (const b of Object.values(bufs)) gl.deleteBuffer(b);
  gl.deleteBuffer(buffer);
  gl.deleteProgram(p);
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  if (error) throw Error("变换反馈失败 " + error);
  return { n, frames, runs };
};
