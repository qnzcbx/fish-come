import { deskChairPull } from "./desk-cycle";
import * as T from "three";
import { chairSeat, occupiedZ, seatedRootZ } from "../../src/plan";
import { skinPoint, type SkinRows } from "./palette";

const step = T.MathUtils.smoothstep;
const center = seatedRootZ - occupiedZ;
// 木凳是圆面。书桌椅的垫面是 430 × 361 mm 的圆角矩形。
export function seatEdge(p: T.Vector3, desk: boolean) {
  const z = p.z - center + (desk ? deskChairPull : 0);
  if (!desk) return Math.hypot(p.x, z) - 0.21;
  const u = Math.abs(p.x) - 0.195,
    v = Math.abs(z) - 0.1605;
  return (
    Math.hypot(Math.max(0, u), Math.max(0, v)) +
    Math.min(0, Math.max(u, v)) -
    0.02
  );
}

// 在实际蒙皮之后才知道哪些点坐上了椅面。臀部受压时向外、向后展宽少许，
// 接近边缘逐渐释放。衣服使用同一支撑面，预留压实的布料厚度。
export function seatSurface(
  points: ArrayLike<number>,
  skin: SkinRows,
  offset: T.BufferAttribute,
  cloth = false,
) {
  const indices: number[] = [];
  for (let i = 0; i < points.length / 3; i++) {
    const y = points[i * 3 + 1];
    if (y > 0.59 && y < 1.11 && Math.abs(points[3 * i]) < 0.26) indices.push(i);
  }
  const p = new T.Vector3(),
    v = new T.Vector3();
  let used = false;
  return (m: Float32Array, k: number, load: number, desk: boolean) => {
    if (!load && !used) return;
    const floor = chairSeat.height + (cloth ? 0.000025 : 0.00058);
    for (const i of indices) {
      if (!cloth) offset.setXYZ(i, 0, 0, 0);
      if (!load) continue;
      skinPoint(p, points, skin, i, m, k);
      v.fromBufferAttribute(offset, i);
      p.add(v);
      if (p.y > floor + 0.055) continue;
      const w = load * (1 - step(seatEdge(p, desk), 0.014, 0.046));
      if (!w) continue;
      const depth = floor - p.y;
      const spread = w * (1 - step(-depth, 0.002, 0.053));
      v.x += 0.0028 * spread * Math.tanh(p.x / 0.051);
      v.z -= 0.0022 * spread * (1 - step(p.z, 0.008, 0.138));
      // 平滑接到未受压的侧面，避免座面在臀褶处留下硬折线。
      const band = 0.004;
      v.y +=
        w *
        (depth >= band ? depth : Math.max(0, depth + band) ** 2 / (4 * band));
      offset.setXYZ(i, v.x, v.y, v.z);
    }
    used = !!load;
    offset.needsUpdate = true;
  };
}
