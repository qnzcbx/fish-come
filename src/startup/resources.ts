import * as T from "three";
import { begin, measure } from "./trace";

// 一个场景拥有一个作用域。相同键共用待完成请求，卸载后旧结果不能再绑定到新场景。
export class Assets {
  private readonly controller = new AbortController();
  readonly signal = this.controller.signal;
  private readonly requests = new Map<string, Promise<unknown>>();
  private readonly owned = new Set<{ dispose(): void }>();
  own<T extends { dispose(): void }>(item: T) {
    if (this.signal.aborted) {
      item.dispose();
      this.signal.throwIfAborted();
    }
    this.owned.add(item);
    return item;
  }
  async request<T>(
    key: string,
    load: (signal: AbortSignal) => Promise<T>,
    retries = 1,
  ): Promise<T> {
    this.signal.throwIfAborted();
    const existing = this.requests.get(key);
    if (existing) return existing as Promise<T>;
    const run = async () => {
      for (let i = 0; ; i++) {
        try {
          return await load(this.signal);
        } catch (error) {
          if (this.signal.aborted || i >= retries) throw error;
        }
      }
    };
    const pending = run();
    this.requests.set(key, pending);
    try {
      return await pending;
    } finally {
      this.requests.delete(key);
    }
  }
  bytes(url: string) {
    return this.request(url, async (signal) => {
      const r = await fetch(url, { signal });
      if (!r.ok) throw Error(url + " " + r.status);
      return r.arrayBuffer();
    });
  }
  private textures = new Map<string, T.Texture>();
  async texture(url: string, flip = true) {
    const key = url + "#" + flip;
    const cached = this.textures.get(key);
    if (cached) return cached;
    return this.request(key, async (signal) => {
      const response = await fetch(url, { signal });
      if (!response.ok) throw Error(url + " " + response.status);
      const blob = await response.blob();
      const end = begin("decode." + url);
      const image = await createImageBitmap(blob, {
        imageOrientation: flip ? "flipY" : "none",
        premultiplyAlpha: "none",
        colorSpaceConversion: "none",
      });
      end();
      if (signal.aborted) {
        image.close();
        signal.throwIfAborted();
      }
      const texture = this.own(new T.Texture(image));
      texture.flipY = false;
      texture.name = url;
      texture.needsUpdate = true;
      texture.addEventListener("dispose", () => image.close());
      this.textures.set(key, texture);
      return texture;
    });
  }
  drop(texture: T.Texture) {
    for (const [key, item] of this.textures)
      if (item === texture) this.textures.delete(key);
    if (this.owned.delete(texture)) texture.dispose();
  }
  async pause() {
    // 交还事件循环，让浏览器有机会处理输入、布局及绘制。
    const host = window as Window & {
      scheduler?: { yield: () => Promise<void> };
    };
    if (host.scheduler) await host.scheduler.yield();
    else
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve()),
      );
    this.signal.throwIfAborted();
  }
  cancel() {
    this.controller.abort();
    this.requests.clear();
  }
  dispose(released: Set<unknown> = new Set()) {
    this.cancel();
    for (const resource of this.owned)
      if (!released.has(resource)) resource.dispose();
    this.owned.clear();
    this.textures.clear();
  }
}
type Task = {
  name: string;
  work: () => void;
  priority: number;
  after: string[];
};
// 用真实帧间隔调整可用预算，最小执行单位为一个不可拆分的构建步骤。
export class Work {
  private tasks = new Map<string, Task>();
  private done = new Set<string>();
  private skipped = 0;
  private closed = false;
  add(name: string, work: () => void, priority = 0, after: string[] = []) {
    if (!this.closed && !this.tasks.has(name) && !this.done.has(name))
      this.tasks.set(name, { name, work, priority, after });
  }
  get size() {
    return this.tasks.size;
  }
  private next(prefix: string) {
    let best: Task | undefined,
      score = -Infinity;
    for (const t of this.tasks.values()) {
      const weight =
        t.priority + (prefix && t.name.startsWith(prefix) ? 100 : 0);
      if (weight > score && t.after.every((k) => this.done.has(k))) {
        best = t;
        score = weight;
      }
    }
    if (!best) throw Error("后台构建依赖未满足");
    this.tasks.delete(best.name);
    measure("job." + best.name, best.work);
    this.done.add(best.name);
  }
  step(dt: number, busy: boolean, prefix: string, urgent = false) {
    if (!this.size) return;
    if (!urgent && busy && ++this.skipped < 2) return;
    this.skipped = 0;
    const stop =
      performance.now() + (urgent ? 3 : dt < 0.022 || dt > 0.07 ? 2.5 : 1.5);
    do {
      this.next(prefix);
    } while (this.size && performance.now() < stop);
  }
  flush() {
    while (this.size) this.next("");
  }
  dispose() {
    this.closed = true;
    this.tasks.clear();
    this.done.clear();
  }
}
