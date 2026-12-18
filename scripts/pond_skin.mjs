// 读取池塘实用的远景二进制网格，按鱼体着色器重建顶点与可动鳍的位置。
import { createServer } from "vite";
import { Vector3 } from "three";
import { readFileSync, writeFileSync } from "node:fs";
globalThis.location = new URL("http://127.0.0.1/");
const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});
const { Basin, level } = await server.ssrLoadModule("/src/pond/basin.ts");
const { Wild } = await server.ssrLoadModule("/src/pond/wild.ts");
const { FishResources } = await server.ssrLoadModule("/src/fish/resources.ts");
await server.close();
globalThis.fetch = async (url) => new Response(readFileSync("public" + url));
globalThis.createImageBitmap = async () => ({ close() {} });
const lod = Number(process.argv[3] ?? 2);
const pool = new FishResources(),
  basin = new Basin(),
  wild = new Wild(basin);
const batch = {};
for (const kind of new Set(wild.fish.map((f) => f.kind))) {
  const lease = await pool.acquire(kind, lod);
  batch[kind] = lease.asset.geometry.attributes.position.data.array;
}
const { sin, cos, sign, min, max } = Math;
function vertex(b, a, i, p) {
  let x = a[i],
    y = a[i + 1],
    z = a[i + 2];
  const part = a[i + 8],
    w = a[i + 9],
    hx = a[i + 12],
    hy = a[i + 13],
    hz = a[i + 14],
    side = sign(hz),
    r = b.row;
  if (part === 0 || part >= 8) {
    const angle = -r[136] * a[i + 11],
      u = x - hx,
      v = y - hy;
    x = hx + cos(angle) * u - sin(angle) * v;
    y = hy + sin(angle) * u + cos(angle) * v;
    if (part === 8) y += 0.004 * w * w * sin(r[135] - w * 2);
  } else if (part === 7) {
    x += w * (1 - cos(r[137]));
    z += sign(z) * w * sin(r[137]);
  } else if (part === 4) {
    const beat = r[132] - 0.92 * w + side * (0.31 + r[133] * 0.46);
    const open =
      0.18 +
      0.27 * r[134] +
      (0.26 + 0.21 * r[134]) * (0.5 - 0.5 * cos(beat)) +
      0.19 * r[133] * side;
    const scull = -side * w * min(1.21, max(0.08, open)),
      lift = (0.12 + 0.22 * r[134]) * w * sin(beat - 0.85);
    const scale = 1 + (r[139] - 1) * w,
      dx = (x - hx) * scale,
      dy = (y - hy) * scale,
      dz = (z - hz) * scale;
    const right = cos(scull) * dx - sin(scull) * dz;
    z = hz + sin(scull) * dx + cos(scull) * dz;
    x = hx + cos(lift) * right - sin(lift) * dy;
    y = hy + sin(lift) * right + cos(lift) * dy;
  } else if (part === 5) {
    z += side * w * 0.012 * sin(r[132] * 0.83 + side);
    y += w * (0.008 * cos(r[132] * 0.81 + side) + 0.014 * (1 - r[139]));
  } else if (part === 1 || part === 2) {
    const dir = part === 1 ? 1 : -1;
    z += w * w * 0.009 * sin(r[135] * 0.76 + 5 * x + dir);
    y +=
      dir *
      w *
      (0.043 * (r[139] - 1) +
        0.003 * sin(r[132] * 0.5 + dir) -
        0.017 * max(0, r[138] - 0.8));
  }
  return b.point(x, y, z, p);
}
const cam = new Vector3(2, 1, -2),
  v = new Vector3(),
  res = { checked: 0, fail: {}, max: 0, cases: [], lod, closest: {} };
for (let i = 0; i < 30 * 90; i++) {
  if (i % 390 === 0) wild.stimulate(2, -3.55, 2.25, 0.9);
  wild.tick(1 / 30, cam);
  if (i % (lod === 2 ? 8 : 45)) continue;
  for (const f of wild.fish) {
    const a = batch[f.kind],
      b = f.body;
    for (let j = 0; j < a.length; j += 18) {
      vertex(b, a, j, v);
      const gap = min(
        level - v.y,
        v.y - basin.floor(v.x, v.z),
        basin.distance(v.x, v.z),
      );
      const k = f.kind + "-" + a[j + 8];
      res.checked++;
      res.closest[k] = min(res.closest[k] ?? 1, gap);
      if (gap < -0.00001) {
        res.fail[k] = (res.fail[k] ?? 0) + 1;
        if (-gap > res.max) {
          res.max = -gap;
          res.cases.push([
            i,
            f.id,
            a[j + 8],
            gap,
            b.state.action,
            ...v.toArray(),
          ]);
        }
      }
    }
  }
}
pool.dispose();
writeFileSync(
  "artifacts/04-C/" + (process.argv[2] || "skin") + ".json",
  JSON.stringify(res),
);
console.log(res.checked, res.fail, res.max, res.cases.at(-1));
