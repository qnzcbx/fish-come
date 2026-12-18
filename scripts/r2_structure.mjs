// 检查正式生成的归一化权重和父子连接。位置摘要来自修改前的 05.A-R1。
import { createServer } from "vite";
import { createHash } from "node:crypto";
import { writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import * as T from "three";
globalThis.location = new URL("http://localhost/");
const v = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});
const { grow } = await v.ssrLoadModule("/src/world/grove/tree.ts");
await v.close();
const prior = [
  "d2488377078873079831c1f0ee1368d6c4c4eb3b0a1d8cfb553f9ffa4940ab20",
  "41ef1678812a32bc5c5317e35bc276a2bbdbe39403ec110586ea438523e119eb",
];
const results = [];
for (const [species, hero] of [
  ["alder", true],
  ["alder", false],
  ["willow", false],
  ["oak", false],
]) {
  const seed = hero ? 948 : 419 + species.length;
  const tree = grow(
    { bark: new T.MeshBasicMaterial(), leaves: new T.MeshBasicMaterial() },
    species,
    seed,
    hero,
    !hero,
  );
  const [wood, leaves] = tree.children.map((m) => m.geometry.attributes);
  const hash = [wood, leaves].map((a) =>
    createHash("sha256").update(a.position.array).digest("hex"),
  );
  if (hero) assert.deepEqual(hash, prior);
  const weights = (a, i) => [
    ...a.flex.array.subarray(i * 4, i * 4 + 3),
    ...a.phasePair.array.subarray(i * 4, i * 4 + 4),
  ];
  let cursor = 0,
    rings = 0,
    links = 0,
    maxError = 0;
  function branch(sides, steps) {
    const start = cursor;
    for (let k = 0; k <= steps; k++) {
      const ref = weights(wood, cursor++);
      if (!start && k === 0) assert(ref.every((x) => x === 0));
      assert(ref.slice(0, 3).every((x) => x >= 0));
      for (let i = 0; i < sides; i++)
        assert.deepEqual(weights(wood, cursor++), ref);
      rings++;
    }
    return (t) => {
      const a = Math.min(steps - 1, Math.floor(t * steps)),
        i = start + a * (sides + 1);
      const from = weights(wood, i),
        to = weights(wood, i + sides + 1),
        child = weights(wood, cursor);
      for (let j = 0; j < 7; j++)
        maxError = Math.max(
          maxError,
          Math.abs(from[j] + (to[j] - from[j]) * (t * steps - a) - child[j]),
        );
      links++;
    };
  }
  const trunk = branch(hero ? 32 : 12, hero ? 50 : 26);
  for (let j = 0; j < 8; j++) branch(hero ? 8 : 5, hero ? 9 : 4);
  for (let i = hero ? -1 : 0; i < 12; i++) {
    trunk(i < 0 ? 0.324 : 0.36 + 0.63 * (i / 12));
    branch(hero ? 12 : 7, hero ? 16 : 9);
    for (let j = 0; j < 6; j++) {
      const sub = branch(hero ? 7 : 4, hero ? 7 : 3);
      for (let k = 0; k < 6; k++) {
        sub(0.21 + k * 0.156);
        const twig = branch(hero ? 4 : 3, hero ? 3 : 1);
        if (i < 0)
          for (let l = 0; l < 3; l++) {
            twig(0.52 + l * 0.21);
            branch(3, 4);
          }
      }
    }
  }
  assert.equal(cursor, wood.position.count);
  assert(maxError <= 1.00001);
  const stride = hero ? 6 : 4;
  for (let i = 0; i < leaves.position.count; i += stride) {
    for (let j = 0; j < stride; j++) {
      assert.deepEqual(weights(leaves, i), weights(leaves, i + j));
      assert(
        Math.abs(
          leaves.flex.getW(i + j) - Math.floor(j / 2) / (stride / 2 - 1),
        ) < 0.00002,
      );
    }
  }
  const bytes = cursor * 4 + leaves.position.count * 13;
  results.push({
    species,
    seed,
    rings,
    links,
    maxErrorMm: (maxError * 64) / 32767,
    leaves: leaves.position.count / stride,
    bytes,
    hash,
  });
  for (const m of tree.children) {
    m.material.dispose();
    m.geometry.dispose();
  }
}
console.table(results.map(({ hash, ...row }) => row));
mkdirSync("artifacts/05-A-R2", { recursive: true });
writeFileSync(
  "artifacts/05-A-R2/structure.json",
  JSON.stringify(results, null, 2),
);
