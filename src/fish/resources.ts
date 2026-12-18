import * as T from "three";
import { waters, type Species, type Detail } from "./registry";
import type { Landmarks, Point } from "./motion";
export type FishAsset = {
  geometry: T.BufferGeometry;
  marks: Landmarks;
  atlas: T.Texture;
  head: T.Texture;
  cover: T.Texture;
  level: Detail;
  id: Species;
  original: boolean;
};
export type Lease = { asset: FishAsset; release: () => void };
type Shared = { dispose(): void };
type Entry = {
  refs: number;
  controller: AbortController;
  ready: Promise<Shared>;
  value?: Shared;
};
type Metadata = {
  tail: [Point, Point];
  tip: number;
  joint: number[];
  eye: Point;
  radius: number;
};
function geometry(
  buf: ArrayBuffer,
  id: Species,
  level: Detail,
  original: boolean,
) {
  const view = new DataView(buf),
    size = view.getUint32(4, true),
    n = view.getUint32(8, true),
    m = view.getUint32(12, true);
  if (
    view.getUint32(0, false) !== 0x46494e31 ||
    16 + size + 36 * n + 2 * m !== buf.byteLength
  )
    throw Error("鱼体数据不完整");
  const meta: Metadata = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buf, 16, size)),
  );
  const source = new Int16Array(buf, 16 + size, n * 18),
    index = new Uint16Array(buf, 16 + size + 36 * n, m);
  const g = new T.BufferGeometry(),
    faces: number[] = [],
    fins: number[] = [];
  const a = new Float32Array(source.length);
  for (let i = 0; i < a.length; i++) a[i] = source[i] / 32767;
  const smooth = T.MathUtils.smoothstep;
  const refit = (x: number, y: number, z: number): Point => {
    if (original || id !== "ginbuna") return [x, y, z];
    // 鲫的上背提前隆起，腹弧及尾柄加厚，吻端微上收。鳃盖、胸鳍轴和眼球跟随同一映射。
    const back = Math.exp(-(((x - 0.117) / 0.213) ** 2)),
      nose = smooth(x, 0.36, 0.5),
      tail = 1 - smooth(x, -0.39, -0.18);
    const h = y > 0 ? 1 + 0.071 * back : 1 + 0.045 * back;
    return [
      x + 0.003 * back - 0.005 * nose,
      y * (h + 0.075 * tail * (1 - smooth(Math.abs(y), 0.033, 0.135))) +
        0.008 * nose,
      z * (1 + 0.127 * back + 0.12 * tail - 0.078 * nose),
    ];
  };
  for (let i = 0; i < n; i++) {
    const off = i * 18,
      x = a[off],
      y = a[off + 1],
      z = a[off + 2],
      part = Math.round(10 * a[off + 8]);
    a[off + 8] = part;
    const p = refit(x, y, z);
    if (!original) {
      if (part === 6) {
        const sign = Math.sign(z);
        p[2] += sign * meta.radius * 0.042;
      }
      if (part === 3 && id === "ginbuna") {
        const edge = smooth(-x, 0.32, 0.5);
        p[0] += 0.035 * edge * (1 - smooth(Math.abs(y), 0.01, 0.137));
        p[1] *= 1 - 0.055 * edge;
      }
      if (part === 5) {
        const sd = a[off + 14],
          f = a[off + 9];
        p[2] += sd * (0.009 + 0.042 * f) * (id === "dojou" ? 0.54 : 1);
        p[1] += 0.011 * f;
      }
      if (part === 1 || part === 2 || part === 3)
        p[2] += 0.0038 * Math.sin(3.14 * a[off + 9]);
    }
    if (part === 0 || part === 4 || part >= 8)
      a.set(refit(a[off + 12], a[off + 13], a[off + 14]), off + 12);
    a.set(p, off);
  }
  for (let i = 0; i < m; i += 3) {
    const k = index[i] * 18,
      part = a[k + 8];
    // 银鲫原贴片还带一枚胸下侧影。精修版已具左右胸鳍，移除中线多出的投影。
    if (!original && id === "ginbuna" && part === 5 && a[k] > 0.17) continue;
    if (original && (part >= 8 || (part === 5 && a[k + 14] < 0))) continue;
    const group = part >= 1 && part <= 5 && level !== 2 ? fins : faces;
    group.push(index[i], index[i + 1], index[i + 2]);
  }
  const v = new T.InterleavedBuffer(a, 18);
  for (const [name, offset, count] of [
    ["position", 0, 3],
    ["normal", 3, 3],
    ["uv", 6, 2],
    ["fin", 8, 4],
    ["hinge", 12, 4],
    ["photo", 16, 2],
  ] as const)
    g.setAttribute(name, new T.InterleavedBufferAttribute(v, count, offset));
  g.setIndex(faces.concat(fins));
  g.addGroup(0, faces.length, 0);
  if (fins.length) g.addGroup(faces.length, fins.length, 1);
  g.boundingSphere = new T.Sphere(new T.Vector3(), 0.84);
  const point = (i: number): Point => [a[i], a[i + 1], a[i + 2]],
    tip = 18 * meta.tip;
  const marks: Landmarks = {
    nose: point(tip),
    joint: point(tip + 12),
    jaw: a[tip + 11],
    tail: meta.tail[0].map((i) => point(i * 18)),
    weights: meta.tail[1],
  };
  return { geometry: g, marks, dispose: () => g.dispose() };
}
const cancelled = () => new DOMException("已取消加载", "AbortError");
export class FishResources {
  private cache = new Map<string, Entry>();
  private releases = new Set<() => void>();
  private closed = false;
  readonly stats = { loads: 0, disposed: 0, ms: 0, parsing: 0 };
  constructor(private base = "/assets/fish/") {}
  get counts() {
    let refs = 0;
    for (const e of this.cache.values()) refs += e.refs;
    return { items: this.cache.size, refs, ...this.stats };
  }
  private use<A extends Shared>(
    key: string,
    url: string,
    decode: (r: Response) => Promise<A>,
    releases: (() => void)[],
  ) {
    let entry = this.cache.get(key);
    if (!entry) {
      const controller = new AbortController();
      this.stats.loads++;
      const start = performance.now();
      const ready = fetch(this.base + url, { signal: controller.signal }).then(
        async (r) => {
          if (!r.ok) throw Error(url + " 读取失败 " + r.status);
          const a = await decode(r);
          entry!.value = a;
          this.stats.ms += performance.now() - start;
          return a;
        },
      );
      entry = { refs: 0, controller, ready };
      this.cache.set(key, entry);
    }
    entry.refs++;
    releases.push(() => {
      if (--entry.refs !== 0) return;
      this.cache.delete(key);
      entry.controller.abort();
      // 渲染器销毁前同步释放已上传的纹理。仍在解码的资源等回调完成后回收。
      const free = (asset: Shared) => {
        asset.dispose();
        this.stats.disposed++;
      };
      if (entry.value) free(entry.value);
      else entry.ready.then(free, () => {});
    });
    return entry.ready as Promise<A>;
  }
  async acquire(
    id: Species,
    level: Detail,
    original = false,
    signal?: AbortSignal,
  ): Promise<Lease> {
    if (this.closed || signal?.aborted) throw cancelled();
    const releases: (() => void)[] = [];
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      this.releases.delete(release);
      signal?.removeEventListener("abort", release);
      for (const f of releases) f();
    };
    this.releases.add(release);
    signal?.addEventListener("abort", release, { once: true });
    const texture = (name: string) =>
      this.use(
        name,
        name,
        async (r) => {
          const bitmap = await createImageBitmap(await r.blob(), {
            premultiplyAlpha: "none",
            colorSpaceConversion: "none",
          });
          const t = new T.Texture(bitmap);
          t.colorSpace = T.SRGBColorSpace;
          t.flipY = false;
          t.anisotropy = 4;
          t.needsUpdate = true;
          t.addEventListener("dispose", () => bitmap.close());
          return t;
        },
        releases,
      );
    try {
      const name = id + "-" + level + ".bin";
      const mesh = this.use(
        name + original,
        name,
        async (r) => {
          const b = await r.arrayBuffer(),
            t = performance.now(),
            g = geometry(b, id, level, original);
          this.stats.parsing += performance.now() - t;
          return g;
        },
        releases,
      );
      const atlas = texture(id + (level === 2 ? "-far" : "-near") + ".webp");
      const [g, map, head, cover] = await Promise.all([
        mesh,
        atlas,
        level === 2 ? atlas : texture(id + "_head.webp"),
        level === 2 ? atlas : texture(id + "_cover.webp"),
      ]);
      if (released || this.closed) throw cancelled();
      return {
        asset: {
          geometry: g.geometry,
          marks: g.marks,
          atlas: map,
          head,
          cover,
          level,
          id,
          original,
        },
        release,
      };
    } catch (e) {
      release();
      throw e;
    }
  }
  async preload(
    area: keyof typeof waters,
    level: Detail = 2,
    signal?: AbortSignal,
  ) {
    const results = await Promise.allSettled(
      waters[area].map((id) => this.acquire(id, level, false, signal)),
    );
    const release = () => {
      for (const item of results)
        if (item.status === "fulfilled") item.value.release();
    };
    const error = results.find((row) => row.status === "rejected");
    if (error) {
      release();
      throw error.reason;
    }
    return release;
  }
  dispose() {
    this.closed = true;
    for (const release of this.releases) release();
  }
}
