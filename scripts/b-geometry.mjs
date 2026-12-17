// 在 Node 中复用游戏碰撞函数，遍历可达区域并导出地图数据。
import { createServer } from "vite";
import { writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  cacheDir: ".cache/test-vite",
});
try {
  const site = await server.ssrLoadModule("/src/walk/site.ts");
  const { fixed, moving, move, clear } = await server.ssrLoadModule(
    "/src/walk/collision.ts",
  );
  const open = moving(1, 0, 0),
    closed = moving(0, 0, 0);
  const tests = {};
  function attempt(name, x, z, dx, dz, parts, expect) {
    const p = { x, z };
    assert(clear(p, [...fixed, ...parts]), name + " 初始点");
    move(p, dx, dz, parts);
    tests[name] = p;
    assert(
      clear(p, [...fixed, ...parts]) && expect(p),
      name + JSON.stringify(p),
    );
  }
  attempt(
    "wall",
    3.36,
    2.16,
    1.13,
    -4,
    closed,
    (p) => p.x > 3.5 && p.z >= 0.28,
  );
  attempt(
    "corner",
    4.62,
    3.1,
    3,
    3,
    closed,
    (p) =>
      p.z <= 4.7 &&
      p.x < 5.47 &&
      Math.hypot(p.x - 5.47, p.z - 4.45) >= 0.26 - 1e-6,
  );
  attempt(
    "desk",
    1.27,
    1.6,
    -0.51,
    -1.2,
    closed,
    (p) => p.x <= 0.74 && p.z > 0.4,
  );
  attempt("chair", 2.47, 1.39, -0.7, 0.52, closed, (p) => p.z > 1.85);
  attempt("bed", 3.6, 1.38, 1, 0.52, closed, (p) => p.x < 3.8 && p.z > 1.75);
  attempt("doorClosed", 1.17, 3.4, 0, 3.7, closed, (p) => p.z < 4.76);
  attempt("doorOpen", 1.17, 3.4, 0, 3.7, open, (p) => p.z > 7);
  attempt("doorReturn", 1.17, 6.65, 0, -3.2, open, (p) => p.z < 3.5);
  attempt("doorHalf", 1.17, 3.4, 0, 3.7, moving(0.48, 0, 0), (p) => p.z < 5);
  attempt("sash", 0.53, -1.32, 0, 1.2, moving(0, 1, 0), (p) => p.z < -1);
  attempt(
    "water",
    2.02,
    -1.68,
    0,
    -8,
    open,
    (p) => p.z > site.shore(p.x) + 0.25,
  );
  attempt(
    "hedge",
    3,
    6.63,
    0.4,
    7,
    open,
    (p) => p.z < 9 && site.distance(p.x, p.z, site.hedge) >= 0.64 - 1e-6,
  );
  attempt("tree", -3.62, 3, -2, 0, open, (p) => p.x > -4.3);
  attempt("rock", -3.64, 4, 0, 3, open, (p) => p.z < 5.2);
  const parts = [...open, ...fixed],
    width = 360,
    height = 300,
    scale = 0.05;
  const cell = (i) => ({
    x: (i % width) * scale - 7,
    z: Math.floor(i / width) * scale - 4,
  });
  const grid = new Uint8Array(width * height);
  const seed = 204 + 120 * width,
    queue = [seed];
  grid[seed] = 1;
  let minWet = Infinity,
    maxRise = 0;
  for (let n = 0; n < queue.length; n++) {
    const i = queue[n],
      p = cell(i);
    const inside = p.x >= 0 && p.x <= 6 && p.z >= 0 && p.z <= 5.2;
    if (!inside) minWet = Math.min(minWet, site.ground(p.x, p.z) - site.level);
    for (const j of [i - 1, i + 1, i - width, i + width]) {
      assert(j > 0 && j < grid.length && j % width > 0, "边界泄漏");
      if (grid[j]) continue;
      const q = cell(j);
      if (!clear(q, parts)) {
        grid[j] = 2;
        continue;
      }
      maxRise = Math.max(
        maxRise,
        Math.abs(site.floor(p.x, p.z) - site.floor(q.x, q.z)),
      );
      grid[j] = 1;
      queue.push(j);
    }
  }
  assert(minWet > 0 && maxRise < 0.16, JSON.stringify({ minWet, maxRise }));
  function reachable(x, z) {
    return (
      grid[
        Math.round((x + 7) / scale) + width * Math.round((z + 4) / scale)
      ] === 1
    );
  }
  for (const [x, z] of [site.seatExit, site.fishing, ...site.trail])
    assert(reachable(x, z), [x, z].toString());
  const start = performance.now(),
    steps = 50000;
  const body = { x: 2.7, z: 3.5 };
  for (let i = 0; i < steps; i++)
    move(body, 0.022 * Math.cos(i * 0.017), 0.022 * Math.sin(i * 0.017), open);
  const ms = (performance.now() - start) / steps;
  // 将玩家放在门扇扫过的区域，确认碰撞先于开合提交，退后可恢复。
  const { interactions } = await server.ssrLoadModule(
    "/src/walk/interactions.ts",
  );
  globalThis.window = new EventTarget();
  const { PerspectiveCamera } = await import("three");
  const camera = new PerspectiveCamera();
  let angle = 0;
  const api = interactions(camera, (kind, v) => {
    if (kind === "door") angle = v;
  });
  const door = api.targets.find((item) => item.id === "door"),
    p = { x: 1.21, z: 4.45 };
  api.run(door);
  for (let j = 0; j < 48; j++) {
    api.tick(1 / 60, p, false);
    assert(clear(p, api.parts));
  }
  assert.equal(api.events.at(-1).stage, "cancel");
  assert.equal(api.closing(door), false);
  const stoppedAt = angle;
  assert(stoppedAt > 0 && stoppedAt < 0.5);
  p.z = 3.36;
  api.run(door);
  for (let j = 0; j < 48; j++) api.tick(1 / 60, p, false);
  assert.equal(angle, 1);
  assert.equal(api.closing(door), true);
  // 关门受阻后仍应提示关门，并从中途继续。
  p.z = 4.45;
  api.run(door);
  for (let j = 0; j < 48; j++) api.tick(1 / 60, p, false);
  assert.equal(api.events.at(-1).stage, "cancel");
  assert.equal(api.closing(door), true);
  p.z = 3.36;
  api.run(door);
  for (let j = 0; j < 48; j++) api.tick(1 / 60, p, false);
  assert.equal(angle, 0);
  assert.equal(api.closing(door), false);
  api.run(door);
  for (let j = 0; j < 48; j++) api.tick(1 / 60, p, false);
  camera.position.set(2.14, 1.21, 5.72);
  camera.lookAt(...door.anchor);
  assert.notEqual(api.find(false, { x: 2.14, z: 5.72 }), door);
  const summary = {
    stoppedAt,
    events: api.events,
    tests,
    minWet,
    maxRise,
    area: queue.length * scale ** 2,
    gridStep: scale,
    steps,
    ms,
  };
  console.log(summary);
  const runs = [];
  for (let i = 0; i < grid.length; i++)
    if (grid[i] === 1) {
      const a = i;
      while (grid[i + 1] === 1) i++;
      const { x, z } = cell(a);
      runs.push([
        +x.toFixed(2),
        +z.toFixed(2),
        +((i - a + 1) * scale).toFixed(2),
      ]);
    }
  const output = process.env.B_OUT ?? "artifacts/01-B";
  mkdirSync(output, { recursive: true });
  writeFileSync(output + "/collision.json", JSON.stringify(summary, null, 2));
  writeFileSync(output + "/plan.json", JSON.stringify({ site, parts, runs }));
} finally {
  await server.close();
}
