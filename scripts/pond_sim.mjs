// 不启动浏览器，直接执行正式的高度场、决策和变形中线采样。
import { createServer } from "vite";
import { Vector3 } from "three";
import { writeFileSync } from "node:fs";
globalThis.location = new URL("http://127.0.0.1/");
const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});
const { Basin, level } = await server.ssrLoadModule("/src/pond/basin.ts");
const { Wild } = await server.ssrLoadModule("/src/pond/wild.ts");
const { ground, shore } = await server.ssrLoadModule("/src/walk/site.ts");
await server.close();
const basin = new Basin();
let max = 0,
  area = 0;
for (let x = -25; x < 30; x += 0.12)
  for (let z = -2; z > -35; z -= 0.12) {
    const s = basin.sample(x, z);
    if (s.valid) {
      max = Math.max(max, s.depth);
      area += 0.0144;
    }
  }
const cam = new Vector3(2, 1, -2),
  p = new Vector3();
// 核对原有岸坡和新网格的重合段，额外验证实验室多种随机种子的生成位置。
if (process.argv[4] === "bounds") {
  let seam = 0,
    edge = 0,
    invalid = 0,
    spawns = 0;
  for (let i = 0; i <= 320; i++) {
    const x = -6 + i * 0.05;
    edge = Math.max(edge, Math.abs(basin.distance(x, shore(x))));
    for (let j = 0; j < 100; j++)
      seam = Math.max(
        seam,
        Math.abs(ground(x, -2 - j * 0.02) - basin.bottom(x, -2 - j * 0.02)),
      );
  }
  for (const seed of [
    0, 1, 3, 24, 58, 88, 92, 232, 407, 731, 806, 999, 2026, 10388, 65635, 72000,
  ]) {
    for (const total of [50, 56, 100, 200]) {
      const w = new Wild(basin, total, seed);
      if (w.ids.size !== total) throw Error("个体身份异常");
      for (const f of w.fish) {
        spawns++;
        if (!w.limit(f) || !basin.sample(f.body.pos.x, f.body.pos.z).valid)
          invalid++;
      }
    }
  }
  const report = { seam, edge, invalid, spawns };
  console.log(report);
  writeFileSync("artifacts/04-C/bounds.json", JSON.stringify(report));
  if (invalid || seam > 0.0001 || edge > 0.02) throw Error("水域边界异常");
  process.exit(0);
}
const results = [];
for (const fps of [15, 30, 60]) {
  const n = Number(process.argv[2] || 56),
    w = new Wild(basin, n);
  const record = {
    fps,
    n,
    max,
    area,
    invalid: 0,
    land: 0,
    surface: 0,
    ground: 0,
    checks: 0,
    maxStill: 0,
    maxFear: 0,
    minZones: Infinity,
    longestEscape: 0,
    actions: {},
    end: {},
    faults: {},
  };
  const last = w.fish.map((f) => f.body.pos.clone()),
    stationary = last.map(() => 0),
    flee = last.map(() => 0);
  const seconds = Number(process.argv[3] || 270);
  const t = performance.now();
  for (let frame = 0; frame < fps * seconds; frame++) {
    const angle = ((frame / fps) * Math.PI) / 45;
    w.night = (1 + Math.cos(angle)) * 0.5;
    w.twilight = Math.sin(angle) ** 6;
    w.rain = Math.max(0, Math.sin(3 * angle));
    if (frame % (fps * 13) === 0) w.stimulate(2, -3.55, 2.25, 0.9);
    w.tick(1 / fps, cam);
    if (frame % Math.max(1, fps / 5)) continue;
    let alarmed = 0;
    const zones = new Set();
    for (const [i, f] of w.fish.entries()) {
      const b = f.body;
      if (
        !Number.isFinite(b.pos.lengthSq() + b.state.phase) ||
        w.ids.get(f.id) !== f
      )
        record.invalid++;
      record.actions[b.state.action] =
        (record.actions[b.state.action] || 0) + 1;
      if (f.fear > 0.25) alarmed++;
      zones.add(Math.floor(b.pos.x / 2) * 100 + Math.floor(b.pos.z / 2));
      flee[i] = b.state.action === "escape" ? flee[i] + 0.2 : 0;
      record.longestEscape = Math.max(flee[i], record.longestEscape);
      if (b.pos.distanceToSquared(last[i]) < 0.000025) stationary[i] += 0.2;
      else {
        stationary[i] = 0;
        last[i].copy(b.pos);
      }
      if (stationary[i] > record.maxStill) {
        record.maxStill = stationary[i];
        record.slowest = f.id;
      }
      for (let j = 0; j <= 12; j++) {
        b.point(0.5 - j / 12, 0, 0, p);
        const radius = f.radius * (j < 2 || j > 9 ? 0.52 : 0.86);
        if (basin.distance(p.x, p.z) < 0) record.land++;
        if (p.y + radius > level + 0.001) record.surface++;
        if (p.y - radius < basin.floor(p.x, p.z) - 0.001) {
          record.ground++;
          record.faults[f.id] = (record.faults[f.id] || 0) + 1;
        }
        record.checks++;
      }
    }
    record.minZones = Math.min(zones.size, record.minZones);
    record.maxFear = Math.max(record.maxFear, alarmed);
  }
  record.elapsed = performance.now() - t;
  record.end = {
    ids: w.ids.size,
    positions: w.fish.map((f) => [f.id, ...f.body.pos.toArray(), f.fear]),
  };
  results.push(record);
  console.log({ ...record, end: record.end.ids });
}
writeFileSync(
  "artifacts/04-C/" + (process.argv[4] || "simulation") + ".json",
  JSON.stringify(results),
);
