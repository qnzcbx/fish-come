// 使用正式竿线与池底，独立于浏览器帧调度压测。
import { createServer } from "vite";
import { writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { MathUtils } from "three";
globalThis.location = new URL("http://localhost/");
const v = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});
const { Tackle, pole } = await v.ssrLoadModule("/src/rod/physics.ts");
const { Basin, level } = await v.ssrLoadModule("/src/pond/basin.ts");
const { bench } = await v.ssrLoadModule("/src/walk/site.ts");
await v.close();
const basin = new Basin(),
  out = "artifacts/05-A";
mkdirSync(out, { recursive: true });
function build() {
  const t = new Tackle();
  t.basin = basin;
  t.wind.x = 0.72;
  t.wind.z = -0.65;
  t.extension = 1;
  return t;
}
const pose = (t, k) => {
  const b = 1.04 - (1.04 - 0.285) * k,
    a = 0.186;
  t.axis.set(
    -Math.sin(a) * Math.cos(b),
    Math.sin(b),
    -Math.cos(a) * Math.cos(b),
  );
  t.side.set(Math.cos(a), 0, -Math.sin(a));
  t.base
    .set(
      bench.x + 0.188,
      bench.y + bench.eye - 0.259 - 0.1 * k,
      bench.z - 0.575,
    )
    .addScaledVector(t.axis, -pole.grip);
};
function run(fps, stall = false, steps = 2) {
  const t = build(),
    row = { fps, stall, steps },
    time = [],
    points = [];
  let error = 0,
    segment = 0,
    avg = 0,
    drift = 0,
    count = 0,
    clearance = Infinity,
    low = Infinity,
    connection = 0,
    contact,
    stable;
  t.cfg.steps = steps;
  t.contact = (p, type, s) => {
    if (type === "float" && s > 0) contact ??= t.elapsed;
  };
  for (let i = 0; i < fps * 16; i++) {
    t.advance(stall && i === fps * 5 ? 4 : 1 / fps, () => {
      const s = t.elapsed;
      pose(
        t,
        MathUtils.smoothstep(s, 2, 4.22) *
          (1 - MathUtils.smoothstep(s, 12, 14.22)),
      );
      t.release = MathUtils.smoothstep(s, 0.1, 1.05);
    });
    if (t.release < 1) continue;
    time.push(t.cpu);
    const e = t.errors();
    assert(Number.isFinite(e.angle + e.rod + e.len + e.tension));
    error = Math.max(error, Math.abs(e.rod - 3.6));
    segment = Math.max(segment, e.max);
    drift = Math.max(drift, Math.abs(e.len - t.line));
    avg += e.avg;
    count++;
    clearance = Math.min(clearance, e.clearance);
    low = Math.min(low, e.hook);
    connection = Math.max(connection, e.connection);
    if (
      t.elapsed < 11 &&
      (!contact || e.angle > 5 || e.immersion < 0.15 || e.immersion > 0.27)
    )
      stable = t.elapsed;
    if (i % fps === fps - 1)
      points.push({
        ...e,
        t: t.elapsed,
        tip: t.tip.toArray(),
        float: t.float.toArray(),
      });
  }
  time.sort((a, b) => a - b);
  return {
    ...row,
    error,
    segment,
    avg: avg / count,
    drift,
    connection,
    clearance,
    low,
    contact,
    stable: stable - contact,
    cpu50: time[time.length >> 1],
    cpu95: time[Math.floor(time.length * 0.95)],
    points,
  };
}
const rates = [10, 15, 30, 60, 120].map((f) => run(f));
rates.push(run(10, true), run(30, false, 1), run(60, false, 4));
const t = build();
t.cfg.wind = 0;
t.wind.setScalar(0);
pose(t, 0);
t.step(1 / 120);
t.release = 1;
for (let j = 0; j < 900; j++) t.step(1 / 120);
let worst = 0,
  peak = 0,
  trace = [];
for (let i = 0; i < 100; i++) {
  const home = t.tip.clone();
  let restore = 0;
  for (let j = 0; j < 480; j++) {
    const f = j < 120 ? 0.5 : 0;
    t.force.set(f * Math.cos(i * 2), -f, f * Math.sin(i * 2));
    t.step(1 / 120);
    const d = home.distanceTo(t.tip);
    if (!i && j % 3 === 0) trace.push([j / 120, d, ...t.tip.toArray()]);
    if (j >= 120 && d > 0.017) restore = (j - 120) / 120;
    assert(Number.isFinite(d) && d < 1.6);
    peak = Math.max(peak, d);
  }
  worst = Math.max(worst, restore);
}
const results = {
  rates,
  load: { worst, peak, cycles: 100, trace },
  pole,
  level,
};
writeFileSync(out + "/sim.json", JSON.stringify(results, null, 1));
console.table(
  rates.map(
    ({ fps, steps, segment, drift, clearance, stable, cpu50, points }) => [
      fps,
      steps,
      ...[
        segment * 1000,
        drift * 1000,
        clearance,
        stable,
        cpu50,
        points[8].angle,
        points[8].immersion,
      ].map((x) => +x.toFixed(4)),
    ],
  ),
);
console.log({ peak, worst });
