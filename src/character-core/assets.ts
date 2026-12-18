import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";

export type Asset = {
  url: string;
  prepare?: () => (mesh: T.SkinnedMesh) => void;
};
type Entry = {
  template?: T.Group;
  users: number;
  controller: AbortController;
  task: Promise<T.Group>;
  prepare: Asset["prepare"];
  timing: { fetch: number; decode: number; prepare: number; bytes: number };
};
const pool = new Map<string, Entry>();
export function cacheStats() {
  return [...pool].map(([url, e]) => ({ url, users: e.users, ...e.timing }));
}

export function disposeTree(root: T.Object3D) {
  const resources = new Set<{ dispose(): void }>();
  root.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Points) {
      resources.add(o.geometry);
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        resources.add(m);
        for (const v of Object.values(m))
          if (v instanceof T.Texture) resources.add(v);
      }
      if (o instanceof T.SkinnedMesh) resources.add(o.skeleton);
    }
  });
  resources.forEach((o) => o.dispose());
  root.removeFromParent();
}
function start(asset: Asset) {
  const controller = new AbortController(),
    timing = { fetch: 0, decode: 0, prepare: 0, bytes: 0 };
  const task = (async () => {
    const t = performance.now();
    const res = await fetch(asset.url, { signal: controller.signal });
    if (!res.ok) throw new Error(asset.url + " " + res.status);
    const data = await res.arrayBuffer();
    const parsed = performance.now();
    const { scene } = await new GLTFLoader().parseAsync(
      data,
      new URL(".", res.url).href,
    );
    const done = performance.now();
    try {
      const shade = asset.prepare?.();
      scene.updateMatrixWorld(true);
      scene.traverse((m) => {
        if (!(m instanceof T.SkinnedMesh)) return;
        if (m.name.startsWith("Skin")) m.name = m.material.name;
        m.frustumCulled = false;
        m.castShadow = m.receiveShadow = true;
        shade?.(m);
      });
      Object.assign(timing, {
        fetch: parsed - t,
        bytes: data.byteLength,
        decode: done - parsed,
        prepare: performance.now() - done,
      });
      return scene;
    } catch (error) {
      disposeTree(scene);
      throw error;
    }
  })();
  return { users: 0, controller, task, prepare: asset.prepare, timing };
}
// 等待者也持有引用。单独取消不会中断另一位使用者的请求。
export async function acquire(asset: Asset, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const e: Entry = pool.get(asset.url) ?? start(asset);
  if (e.prepare !== asset.prepare)
    throw new Error("同一路径必须使用相同的资源预处理");
  pool.set(asset.url, e);
  e.users++;
  let live = true;
  function release() {
    if (!live) return;
    live = false;
    if (--e.users === 0) {
      pool.delete(asset.url);
      e.controller.abort();
      if (e.template) disposeTree(e.template);
      else void e.task.then(disposeTree, () => {});
    }
  }
  let cancel: () => void = () => {};
  try {
    const template = await new Promise<T.Group>((resolve, reject) => {
      cancel = () => reject(signal!.reason);
      signal?.addEventListener("abort", cancel, { once: true });
      e.task.then(resolve, reject);
    });
    signal?.throwIfAborted();
    e.template = template;
    const root = clone(template) as T.Group,
      meshes: T.SkinnedMesh[] = [];
    // 同一皮肤拆分的多个材质组复用一份骨矩阵。不同实例不共享骨纹理。
    const skeletons = new Map<T.Bone, T.Skeleton>();
    const materials = new Set<T.Material>();
    root.traverse((m) => {
      if (!(m instanceof T.SkinnedMesh)) return;
      const key = m.skeleton.bones[0];
      const sk = skeletons.get(key);
      if (sk && sk.boneInverses === m.skeleton.boneInverses) m.skeleton = sk;
      else skeletons.set(key, m.skeleton);
      const source = m.material as T.MeshStandardMaterial;
      m.material = source.clone();
      m.material.onBeforeCompile = source.onBeforeCompile;
      materials.add(m.material);
      meshes.push(m);
    });
    return {
      root,
      meshes,
      timing: e.timing,
      dispose() {
        if (!live) return;
        root.removeFromParent();
        new Set(meshes.map((m) => m.skeleton)).forEach((s) => s.dispose());
        materials.forEach((m) => m.dispose());
        release();
      },
    };
  } catch (error) {
    release();
    throw error;
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
}
