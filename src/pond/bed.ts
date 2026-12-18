import * as T from "three";
import { type Basin, cols, rows, dx, dz, level, weeds, cover } from "./basin";

// 整个池底共享同一组顶点。按空间块压紧可见索引，避免每块单独产生一次绘制。
export async function riverbed(basin: Basin, pause: () => Promise<void>) {
  const count = basin.heights.length;
  const geometry = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(count * 3), 3);
  const colors = new T.BufferAttribute(new Float32Array(count * 3), 3);
  const zone = new T.BufferAttribute(new Float32Array(count * 3), 3);
  const sand = new T.Color(0xb99560),
    mud = new T.Color(0x514b32),
    grass = new T.Color(0x39401e),
    color = new T.Color();
  for (let j = 0; j <= rows; j++) {
    if (j % 24 === 0) await pause();
    for (let i = 0; i <= cols; i++) {
      const k = j * (cols + 1) + i,
        x = -26 + i * dx,
        z = -2 - j * dz,
        y = basin.heights[k],
        d = level - y;
      pos.setXYZ(k, x, y, z);
      const density = weeds(x, z, d),
        shade = cover(x, z);
      zone.setXYZ(k, density, shade, basin.distance(x, z));
      color
        .copy(sand)
        .lerp(
          mud,
          T.MathUtils.smoothstep(d + 0.24 * Math.sin(4 * x + z), 0.15, 1.56),
        );
      color.lerp(grass, density * 0.72).multiplyScalar(1 - 0.6 * shade);
      colors.setXYZ(k, color.r, color.g, color.b);
    }
  }
  await pause();
  geometry.setAttribute("position", pos);
  geometry.setAttribute("color", colors);
  geometry.setAttribute("zone", zone);
  const tiles: { box: T.Box3; indices: Uint16Array; visible: boolean }[] = [];
  const all = new Uint16Array(cols * rows * 6);
  let n = 0;
  for (let v = 0; v < rows; v += 10)
    for (let u = 0; u < cols; u += 12) {
      const start = n,
        box = new T.Box3();
      let low = Infinity,
        high = -Infinity;
      for (let j = v; j <= v + 10; j++)
        for (let i = u; i <= u + 12; i++) {
          const k = j * (cols + 1) + i,
            y = basin.heights[k];
          low = Math.min(low, y);
          high = Math.max(high, y);
          if (i === u + 12 || j === v + 10) continue;
          all[n++] = k;
          all[n++] = k + 1;
          all[n++] = k + cols + 2;
          all[n++] = k;
          all[n++] = k + cols + 2;
          all[n++] = k + cols + 1;
        }
      box.min.set(-26 + u * dx, low, -2 - (v + 10) * dz);
      box.max.set(-26 + (u + 12) * dx, high, -2 - v * dz);
      tiles.push({ box, indices: all.subarray(start, n), visible: true });
    }
  const index = new T.BufferAttribute(all.slice(), 1).setUsage(
    T.DynamicDrawUsage,
  );
  geometry.setIndex(index);
  await pause();
  geometry.computeVertexNormals();
  const floor = new T.Mesh<T.BufferGeometry, T.Material>(
    geometry,
    new T.MeshBasicMaterial({ vertexColors: true }),
  );
  const frustum = new T.Frustum(),
    previous = new T.Matrix4(),
    vp = new T.Matrix4();
  function cull(cam: T.Camera) {
    vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    if (vp.equals(previous)) return;
    previous.copy(vp);
    frustum.setFromProjectionMatrix(vp);
    let changed = false;
    for (const tile of tiles) {
      const visible = frustum.intersectsBox(tile.box);
      if (tile.visible !== visible) {
        tile.visible = visible;
        changed = true;
      }
    }
    if (!changed) return;
    let total = 0;
    for (const tile of tiles)
      if (tile.visible) {
        index.array.set(tile.indices, total);
        total += tile.indices.length;
      }
    geometry.setDrawRange(0, total);
    index.clearUpdateRanges();
    if (total) {
      index.addUpdateRange(0, total);
      index.needsUpdate = true;
    }
  }
  return { floor, cull };
}
