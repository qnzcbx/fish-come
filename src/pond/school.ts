import * as T from "three";
import { FishBatch, illumination } from "../fish/render";
import { FishResources } from "../fish/resources";
import { detailFor, waters, type Species, type Detail } from "../fish/registry";
import type { Swimmer } from "../fish/motion";
import type { Assets } from "../startup/resources";
import type { Wild } from "./wild";
import type { Environment } from "../environment";
import { level } from "./basin";
type Group = { batch: FishBatch; list: Swimmer[]; seen: number };
export function school(
  scene: T.Scene,
  wild: Wild,
  env: Environment,
  pool: Assets,
) {
  const fishPool = new FishResources(),
    light = illumination();
  const groups = new Map<string, Group>(),
    requests = new Set<string>(),
    failed = new Map<string, number>();
  // 软投影只铺在鱼下方的池底，贴近泥面时才变深。翻泥以同一批中的暖色斑表示。
  const stamps = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `varying vec2 point;varying vec3 tint;
  void main(){point=uv-.5;tint=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 point;varying vec3 tint;
  void main(){float a=1.-smoothstep(.03,.49,length(point));gl_FragColor=vec4(mix(vec3(.008,.012,.007),vec3(.18,.123,.062),tint.g),a*tint.r);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`,
    }),
    wild.fish.length * 2,
  );
  stamps.frustumCulled = false;
  const stamp = new T.Object3D(),
    color = new T.Color();
  scene.add(stamps);
  const hidden = new Set<Species>();
  let ready = false,
    started = false,
    disposed = false;
  async function acquire(id: Species, lod: Detail) {
    const key = id + lod;
    if (
      groups.has(key) ||
      requests.has(key) ||
      disposed ||
      (failed.get(key) ?? 0) > env.time
    )
      return;
    requests.add(key);
    try {
      const lease = await pool.request("fish:" + key, (s) =>
        fishPool.acquire(id, lod, false, s),
      );
      if (disposed || pool.signal.aborted) {
        lease.release();
        return;
      }
      const batch = new FishBatch(
        lease,
        wild.fish.filter((f) => f.kind === id).length,
        light,
      );
      batch.mesh.visible = false;
      scene.add(batch.mesh);
      failed.delete(key);
      groups.set(key, { batch, list: [], seen: env.time });
    } catch {
      if (!disposed && !pool.signal.aborted) failed.set(key, env.time + 15);
    } finally {
      requests.delete(key);
    }
  }
  function start() {
    if (started) return;
    started = true;
    void Promise.all(waters.pond.map((id) => acquire(id, 2))).then(() => {
      if (!disposed && !pool.signal.aborted) {
        ready = true;
        performance.mark("cabin.school");
      }
    });
  }
  const vp = new T.Matrix4(),
    test = new T.Frustum(),
    sphere = new T.Sphere();
  const key = new T.Vector3();
  const counts = [0, 0, 0];
  let visible = 0,
    drawn = 0,
    upload = 0;
  function update(
    cam: T.PerspectiveCamera,
    high: boolean,
    height: number,
    enabled: boolean,
  ) {
    visible = drawn = upload = stamps.count = 0;
    counts.fill(0);
    if (!enabled && !started) return;
    if (enabled) start();
    const t = performance.now();
    for (const g of groups.values()) g.list.length = 0;
    const s = env.sky;
    key.copy(s.axis).transformDirection(cam.matrixWorldInverse);
    light.key.value.copy(key);
    light.sun.value.copy(s.light).multiplyScalar(s.direct * 0.26);
    light.fill.value
      .setRGB(0.63, 0.69, 0.64)
      .multiplyScalar(s.ambient * (1 - 0.86 * s.dark));
    test.setFromProjectionMatrix(
      vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
    );
    const focal = height * 0.5 * cam.projectionMatrix.elements[5];
    if (enabled)
      for (const f of wild.fish) {
        if (hidden.has(f.kind)) continue;
        const b = f.body,
          p = b.pos;
        sphere.center.copy(p);
        sphere.radius = f.L * 0.74;
        const distance = cam.position.distanceTo(p);
        if (!test.intersectsSphere(sphere) || distance > 17) continue;
        visible++;
        const projected = (focal * f.L) / Math.max(0.01, distance);
        const path =
          cam.position.y < level
            ? 0
            : ((level - p.y) * distance) / (cam.position.y - p.y);
        if (projected < 1.6 || path > 5) continue;
        const lod = detailFor(projected * Math.exp(-path * 0.59), high, f.lod);
        let row = groups.get(f.kind + lod);
        if (!row) {
          if (ready) void acquire(f.kind, lod);
          row = groups.get(f.kind + f.lod) ?? groups.get(f.kind + 2);
        }
        if (!row) continue;
        f.lod = row.batch.lease.asset.level;
        const ground = wild.basin.bottom(p.x, p.z),
          gap = p.y - ground;
        if (gap < 0.55) {
          const alpha = (1 - gap / 0.55) * 0.69;
          const drift = gap * 0.36;
          stamp.position.set(
            p.x - s.axis.x * drift,
            ground + 0.019,
            p.z - s.axis.z * drift,
          );
          stamp.position.y =
            wild.basin.bottom(stamp.position.x, stamp.position.z) + 0.014;
          stamp.rotation.set(-Math.PI / 2, b.state.yaw, 0, "YXZ");
          stamp.scale.set(f.L * 1.34, f.L * 0.56 + gap * 0.45, 1);
          stamp.updateMatrix();
          stamps.setMatrixAt(stamps.count, stamp.matrix);
          stamps.setColorAt(stamps.count++, color.setRGB(alpha, 0, 0));
          if (b.state.action === "feed" && gap < 0.13) {
            b.point(0.41, 0, 0, stamp.position);
            stamp.position.y =
              wild.basin.bottom(stamp.position.x, stamp.position.z) + 0.026;
            stamp.scale.setScalar(f.L * (0.48 + Math.min(1, b.state.age)));
            stamp.updateMatrix();
            stamps.setMatrixAt(stamps.count, stamp.matrix);
            stamps.setColorAt(stamps.count++, color.setRGB(0.44, 1, 0));
          }
        }
        counts[f.lod]++;
        drawn++;
        row.list.push(b);
        row.seen = env.time;
      }
    stamps.visible = stamps.count > 0;
    if (stamps.visible) {
      stamps.instanceMatrix.needsUpdate = true;
      stamps.instanceColor!.needsUpdate = true;
    }
    for (const [id, row] of groups) {
      row.batch.mesh.visible = !!row.list.length;
      if (row.list.length) row.batch.update(row.list);
      else if (row.batch.lease.asset.level !== 2 && env.time - row.seen > 24) {
        row.batch.dispose();
        groups.delete(id);
      }
    }
    upload = performance.now() - t;
  }
  function anchors(id: string) {
    const f = wild.ids.get(id);
    if (!f) return;
    const row = groups.get(f.kind + f.lod) ?? groups.get(f.kind + 2);
    return row ? f.body.anchors(row.batch.lease.asset.marks) : undefined;
  }
  return {
    start,
    hidden,
    anchors,
    update,
    get ready() {
      return ready;
    },
    stats: () => ({
      logical: wild.fish.length,
      visible,
      drawn,
      counts: [...counts],
      upload,
      ready,
      failed: [...failed.keys()],
      ...fishPool.counts,
    }),
    dispose() {
      stamps.removeFromParent();
      stamps.dispose();
      stamps.geometry.dispose();
      stamps.material.dispose();
      disposed = true;
      for (const g of groups.values()) g.batch.dispose();
      groups.clear();
      fishPool.dispose();
    },
  };
}
