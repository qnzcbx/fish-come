import type { WebGLRenderer } from "three";

// 显式开启才记录。阶段可嵌套，异步等待和主线程执行不能相加。
const active = new URLSearchParams(location.search).has("profile");
const now = () => performance.now();
type Span = [string, number, number];
const spans: Span[] = [];
export function begin(name: string) {
  if (!active) return noop;
  const t = now();
  return () => {
    spans.push([name, t, now()]);
  };
}
function noop() {}
export function measure<T>(name: string, run: () => T): T {
  if (!active) return run();
  const end = begin(name);
  try {
    return run();
  } finally {
    end();
  }
}
export function mark(name: string) {
  performance.mark("cabin." + name);
}
export function trace(r: WebGLRenderer) {
  if (!active) return { frame: noop, dispose: noop };
  const gl = r.getContext() as WebGL2RenderingContext;
  const frames: number[][] = [];
  const stage: Record<string, number> = {};
  const unpatch: (() => void)[] = [];
  let first = 0,
    until = Infinity,
    recording = true;
  const patch = (obj: object, key: string, label: string) => {
    const api = obj as Record<string, (...args: unknown[]) => unknown>;
    const orig = api[key];
    if (!orig) return;
    api[key] = function (...args) {
      const t = now();
      try {
        return orig.apply(this, args);
      } finally {
        const ms = now() - t;
        stage[label] = (stage[label] ?? 0) + ms;
        if (ms > 5) spans.push([key, t, t + ms]);
      }
    };
    unpatch.push(() => {
      api[key] = orig;
    });
  };
  for (const method of [
    "getProgramInfoLog",
    "getShaderInfoLog",
    "getActiveUniform",
    "getActiveAttrib",
    "compileShader",
    "linkProgram",
    "getProgramParameter",
    "getShaderParameter",
    "getUniformLocation",
  ])
    patch(gl, method, "shader");
  for (const method of [
    "texImage2D",
    "texSubImage2D",
    "texStorage2D",
    "generateMipmap",
  ])
    patch(gl, method, "texture");
  for (const method of ["bufferData", "bufferSubData"])
    patch(gl, method, "buffer");
  patch(r.shadowMap, "render", "shadow");
  function stop() {
    recording = false;
    for (const fn of unpatch.splice(0)) fn();
  }
  const api = { report: () => ({ spans, frames }) };
  Object.assign(window, { startup: api });
  return {
    frame() {
      if (!recording) return;
      const t = now();
      if (!first) {
        first = t;
        until = t + 10500;
      }
      const { render, memory, programs } = r.info;
      frames.push([
        t,
        render.calls,
        render.triangles,
        memory.geometries,
        memory.textures,
        programs?.length ?? 0,
        ...["shader", "texture", "buffer", "shadow"].map((k) => stage[k] ?? 0),
      ]);
      for (const k in stage) stage[k] = 0;
      if (t >= until) stop();
    },
    dispose() {
      stop();
      if (Reflect.get(window, "startup") === api)
        Reflect.deleteProperty(window, "startup");
      spans.length = 0;
    },
  };
}
mark("modules");
