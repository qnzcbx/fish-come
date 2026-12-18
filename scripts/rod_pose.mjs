// 无渲染窗口地驱动正式控制器，读取蒙皮、手腕和接触锚点。单独的浏览器实拍验证着色和投影。
import { createServer } from "vite";
import * as T from "three";
import fs from "node:fs";
globalThis.location = new URL("http://localhost/");
const v = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});
const mod = (path) => v.ssrLoadModule("/src/" + path + ".ts");
const { fishingAction } = await mod("rod/action"),
  { Basin } = await mod("pond/basin"),
  { bench } = await mod("walk/site"),
  { createArm, copyArm } = await mod("hands/rig"),
  { jacket } = await mod("body/jacket"),
  { sleeve } = await mod("hands/sleeve"),
  { elbowCloth } = await mod("hands/elbow");
await v.close();
const noop = () => {},
  V = T.Vector3,
  r3 = process.argv.includes("r3"),
  dir = r3
    ? "artifacts/05-A-R3/"
    : process.argv.includes("r2")
      ? "artifacts/05-A-R2/"
      : "artifacts/05-A-R1/";
fs.mkdirSync(dir, { recursive: true });
globalThis.window = { addEventListener: noop };
globalThis.document = { createElement: () => ({}) };
const arm = await createArm(
    false,
    Uint8Array.from(fs.readFileSync("public/assets/hands/arm.bin")).buffer,
  ),
  hand = copyArm(arm);
const clothFit = r3 ? null : elbowCloth(hand, sleeve(hand)),
  leftFit = r3 ? null : elbowCloth(arm, sleeve(arm));
const body = r3 ? jacket(arm, hand) : null;
hand.root.scale.x = -0.001;
const held = new T.Group();
held.add(hand.root);
const grip = { hand, held, device: { root: {} }, resetGrip: noop, clothFit };
const watch = {
  reserve: noop,
  active: () => false,
  inspect: () => ({
    arm,
    grip,
    leftFit,
    piece: { night: noop, clock: { sync: noop } },
  }),
};
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(),
  use = { rod: {}, spot: {}, seat: {}, notify: noop, parts: [] };
const walk = {
  p: { x: 0.94, z: 2.42 },
  speed: 0,
  stop: noop,
  use,
  setTackle: noop,
  seat: "Standing",
};
const pond = { scene: new T.Scene(), basin: new Basin() };
const r = fishingAction(
  scene,
  cam,
  { parentElement: { append: noop }, height: 720 },
  { walk },
  watch,
  { weather: { vector: { x: 0, y: 0 }, wet: 0 }, sky: { dark: 0 } },
  { emitRipple: noop },
  () => pond,
);
const t = r.t,
  g = r.grip;
const samples = [],
  data = {},
  dt = 1 / 60,
  prev = {};
const meshes = [],
  sweep = [];
function measure(h, left, group, time, detailed) {
  h.arm.root.updateMatrixWorld(true);
  const skin = h.arm.skin,
    geo = skin.geometry,
    b = geo.attributes.skinIndex,
    pts = [],
    digit = [],
    full = [];
  const s = T.MathUtils.lerp(g.at, 0.61, g.guide);
  const center = left ? t.at(s, new V()) : r.pivot;
  const n = left
    ? t
        .at(s + 0.004, new V())
        .sub(t.at(s - 0.004, new V()))
        .normalize()
    : t.axis;
  const v = new V(),
    zero = new V(),
    tri = new T.Triangle(),
    dist = Array(6).fill(1e3),
    nearest = dist.slice(),
    area = dist.map(() => 0);
  let clip = 1e3;
  for (let i = 0; i < b.count; i++) {
    const k = Math.max(0, Math.floor((b.getX(i) - 6) / 3));
    if (k > 5 || geo.attributes.position.getX(i) < 5) continue;
    digit[i] = k;
    skin
      .getVertexPosition(i, v)
      .applyMatrix4(skin.matrixWorld)
      .sub(center)
      .multiplyScalar(1000);
    full[i] = v.clone();
    const length = v.dot(n);
    if (!left) clip = Math.min(clip, 294 - 152 - 8.5 - length);
    v.addScaledVector(n, -length);
    pts[i] = v.clone();
  }
  for (let i = 0; i < geo.index.count; i += 3) {
    const a = geo.index.getX(i),
      j = geo.index.getX(i + 1),
      c = geo.index.getX(i + 2);
    if (!pts[a] || !pts[j] || !pts[c]) continue;
    tri.set(pts[a], pts[j], pts[c]);
    tri.closestPointToPoint(zero, v);
    const d = v.length() - (left ? g.radius : 14),
      k = digit[a];
    if (d < dist[k]) {
      dist[k] = d;
      nearest[k] = a;
    }
    if (d < 1.5) area[k]++;
  }
  const fingerPairs = detailed ? intersections(full, digit, geo.index) : {};
  // 保持对侧采样点间距，检测线性混合造成的肘窝塌陷。
  let diameter = 1;
  if (body) {
    // R3 袖口的周向细分为 32。相对同一衣片的初始姿态检查弯肘体积。
    body.update(cam.position, r.bodyYaw);
    const side = body.sides[left ? 0 : 1],
      pos = body.mesh.geometry.attributes.position;
    const sizes = [];
    for (const row of side.rings.slice(12, 23))
      for (let j = 0; j < 16; j += 2) {
        sizes.push(
          v
            .fromBufferAttribute(pos, row[j])
            .distanceTo(zero.fromBufferAttribute(pos, row[j + 16])),
        );
      }
    side.reference ??= sizes;
    diameter = Math.min(...sizes.map((s, i) => s / side.reference[i]));
    if (detailed) {
      const sphere = skin.boundingSphere;
      for (let i = 0; i < b.count; i++)
        if (!sphere.containsPoint(skin.getVertexPosition(i, v)))
          throw Error("手部包围球越界");
    }
  } else {
    (left ? leftFit : clothFit).update("corrected");
    const cloth = h.arm.root.getObjectByName("rolled-linen"),
      base = cloth.geometry.attributes.position;

    for (let k = 4; k < 15; k++)
      for (let j = 0; j < 32; j += 4) {
        const i = k * 65 + j;
        const length = cloth
          .getVertexPosition(i, v)
          .distanceTo(cloth.getVertexPosition(i + 32, zero));
        const rest = v
          .fromBufferAttribute(base, i)
          .distanceTo(zero.fromBufferAttribute(base, i + 32));
        diameter = Math.min(diameter, length / rest);
      }
  }
  const lineHits = [];
  if (left) {
    // 检查主线、子线与实际蒙皮三角面的交叉。
    const ray = new T.Ray(),
      hit = new V(),
      step = new V();
    for (let j = 1; j <= t.end; j++) {
      ray.origin.subVectors(t.nodes[j - 1], center).multiplyScalar(1000);
      step.subVectors(t.nodes[j], t.nodes[j - 1]).multiplyScalar(1000);
      ray.direction.copy(step).normalize();
      if (ray.origin.length() > step.length() + 190) continue;
      for (let k = 0; k < geo.index.count; k += 3) {
        const a = geo.index.getX(k),
          b = geo.index.getX(k + 1),
          c = geo.index.getX(k + 2);
        if (!full[a] || !full[b] || !full[c]) continue;
        if (
          ray.intersectTriangle(full[a], full[b], full[c], false, hit) &&
          hit.distanceTo(ray.origin) < step.length()
        )
          lineHits.push([digit[a], j]);
      }
    }
  }
  if (left)
    sweep.push({
      group,
      time,
      index: g.index,
      grip: g.grip,
      guide: g.guide,
      side: g.side,
      rayHits: lineHits.length,
      gap: Math.min(...dist),
    });
  if (!detailed) return;
  meshes.push({
    group,
    time,
    index: g.index,
    part: Math.floor(g.draw * 2.99),
    dist,
    nearest,
    area,
    clip,
    diameter,
    fingerPairs,
    lineHits,
  });
}
// 不计指根间共有的掌蹼。按包围盒筛选后，检查一指的网格边是否穿过另一指的三角面。
function intersections(points, ids, idx) {
  const groups = Array.from({ length: 6 }, () => ({
    box: new T.Box3(),
    tris: [],
  }));
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i),
      b = idx.getX(i + 1),
      c = idx.getX(i + 2);
    if (!ids[a] || ids[b] !== ids[a] || ids[c] !== ids[a]) continue;
    const p = [points[a], points[b], points[c]],
      box = new T.Box3().setFromPoints(p);
    const group = groups[ids[a]];
    group.box.union(box);
    group.tris.push({ p, box });
  }
  const ray = new T.Ray(),
    hit = new V(),
    pairs = {};
  for (let i = 1; i <= 5; i++)
    for (let j = i + 1; j <= 5; j++) {
      const zone = groups[i].box.clone().intersect(groups[j].box);
      if (zone.isEmpty()) continue;
      const a = groups[i].tris.filter((t) => t.box.intersectsBox(zone)),
        b = groups[j].tris.filter((t) => t.box.intersectsBox(zone));
      for (const l of a)
        for (const r of b) {
          if (!l.box.intersectsBox(r.box)) continue;
          for (let k = 0; k < 3; k++) {
            ray.origin.copy(l.p[k]);
            const length = ray.direction
              .subVectors(l.p[(k + 1) % 3], ray.origin)
              .length();
            ray.direction.normalize();
            if (
              ray.intersectTriangle(...r.p, false, hit) &&
              hit.distanceTo(ray.origin) < length - 1e-4 &&
              hit.distanceTo(ray.origin) > 1e-4
            ) {
              const key = i + "-" + j;
              pairs[key] = (pairs[key] || 0) + 1;
            }
          }
        }
    }
  return pairs;
}
function check(label, time) {
  const state = r.state();
  for (const key of ["right", "left"]) {
    const h = r.hands[key],
      a = h.arm;
    if (!a.root.visible || !a.root.parent) {
      delete prev[key];
      continue;
    }
    const detailed =
      (key === "left" &&
        label === "Extend" &&
        g.grip > 0.999 &&
        g.guide === 0 &&
        !meshes.some(
          (m) =>
            m.group === key + label &&
            m.index === g.index &&
            m.part === Math.floor(g.draw * 2.99),
        )) ||
      (key === "right" &&
        ((label === "Take" && [1.3, 2.5].includes(time)) ||
          (label === "Lower" && Math.round(time * 60) % 12 === 0) ||
          (label === "Wait" && time === 0.5) ||
          (label === "Extend" && time === 1.5)));
    // 持竿空闲时左手也可见，仅在接近竿节的展收阶段检查夹持。
    if (
      detailed ||
      (key === "left" &&
        (label === "Extend" || label === "Fold") &&
        g.reach > 0.0001)
    )
      measure(h, key === "left", key + label, time, detailed);
    const rep = a.report,
      q = a.wrist.getWorldQuaternion(new T.Quaternion()),
      e = a.fore.getWorldPosition(new V());
    const p = prev[key],
      d = p ? p.w.distanceTo(h.wrist) * 1000 : 0,
      dq = p ? (q.angleTo(p.q) * 180) / Math.PI : 0;
    prev[key] = { q, w: h.wrist.clone() };
    const group = key + label;
    const slip =
      key === "right"
        ? state.progress >= 0.55
          ? h.actual.distanceTo(r.pivot)
          : 0
        : g.grip > 0.999 && g.guide === 0
          ? h.actual.distanceTo(t.at(t.offset(g.section) + g.local, new V()))
          : 0;
    const stats = {
      flex: Math.abs(rep.flex),
      dev: Math.abs(rep.deviation),
      tw: Math.abs(rep.twist),
      extension: Math.abs(rep.extension),
      max: rep.elbow,
      min: -rep.elbow,
      d,
      dq,
      slip: slip * 1000,
    };
    const l = (data[group] ??= {});
    for (const [k, x] of Object.entries(stats))
      if (!l[k] || l[k][0] < x) l[k] = [+x.toFixed(5), +time.toFixed(4)];
    samples.push({
      group,
      time,
      rep: { ...rep },
      d,
      dq,
      slip,
      grip: { ...g },
      elbow: e,
      wrist: h.wrist.clone(),
    });
  }
}
function run(label, seconds) {
  for (let i = 1; i <= Math.round(seconds / dt); i++) {
    r.tick(dt);
    if (r.hands) check(label, i * dt);
  }
}
cam.position.set(0.94, 1.65, 2.42);
cam.lookAt(0.245, 1.24, 2.31);
r.act(use.rod);
run("Take", 2.6);
cam.position.set(1.4, 1.65, 3);
cam.rotation.set(-0.12, 0, 0, "YXZ");
delete prev.right;
run("Carry", 1.5);
cam.position.set(bench.x, bench.y + bench.eye, bench.z - 0.045);
walk.p.x = cam.position.x;
walk.p.z = cam.position.z;
walk.seat = "FishingBench";
delete prev.right;
run("Sit", 0.55);
r.act(use.spot);
run("Extend", 13.75);
r.act(use.spot);
run("Lower", 2.3);
run("Wait", 1);
r.act(use.spot);
run("Lift", 2.4);
r.cancel();
run("Fold", 13.8);
fs.writeFileSync(dir + "sweep.json", JSON.stringify(sweep));
fs.writeFileSync(dir + "pose.json", JSON.stringify({ data, samples }));
fs.writeFileSync(dir + "mesh.json", JSON.stringify(meshes));
for (let [k, o] of Object.entries(data))
  console.log(
    k,
    ...Object.entries(o).map(([n, [v, t]]) => n + ":" + v.toFixed(2) + "@" + t),
  );

// 不同提交频率使用相同动作时长和站点，比较锁定时的局部漂移与浮漂平衡。
const runs = [];
for (const fps of [10, 15, 30, 60, 120]) {
  r.reset();
  walk.seat = "Standing";
  cam.position.set(0.94, 1.65, 2.42);
  cam.lookAt(0.245, 1.24, 2.31);
  r.act(use.rod);
  for (let i = 0; i < 3 * fps; i++) r.tick(1 / fps);
  walk.seat = "FishingBench";
  cam.position.set(bench.x, bench.y + bench.eye, bench.z - 0.045);
  cam.rotation.set(-0.235, 0, 0, "YXZ");
  walk.p.x = cam.position.x;
  walk.p.z = cam.position.z;
  for (let i = 0; i < fps; i++) r.tick(1 / fps);
  r.act(use.spot);
  let gap = 0,
    maxSpeed = 0,
    last,
    seen = new Set();
  for (let i = 0; i < 15 * fps; i++) {
    r.tick(1 / fps);
    if (g.grip > 0.999 && g.guide === 0) {
      seen.add(g.index);
      gap = Math.max(
        gap,
        t
          .at(t.offset(g.section) + g.local, new V())
          .distanceTo(r.hands.left.actual),
      );
    }
    if (last) maxSpeed = Math.max(maxSpeed, last.distanceTo(r.pivot) * fps);
    last = r.pivot.clone();
  }
  r.act(use.spot);
  for (let i = 0; i < 6 * fps; i++) r.tick(1 / fps);
  if (seen.size !== 12 || r.state().phase !== "Waiting" || gap > 0.0001)
    throw Error("夹持与入水检查失败");
  runs.push({
    fps,
    gap,
    maxSpeed,
    count: seen.size,
    phase: r.state().phase,
    ...t.errors(),
  });
}
fs.writeFileSync(dir + "rates.json", JSON.stringify(runs));
// 保留失败位置用于回放，并让自动检查能直接发现相交或漏采。
if (
  sweep.length < 1400 ||
  sweep.some((v) => v.rayHits || v.gap < 0) ||
  meshes.filter((m) => m.group === "leftExtend").length !== 36 ||
  meshes.some(
    (m) =>
      Object.keys(m.fingerPairs).length ||
      m.clip < 0 ||
      Math.min(...m.dist) < 0 ||
      m.diameter < 0.98,
  )
)
  throw Error("请检查展收扫描和蒙皮接触记录");
