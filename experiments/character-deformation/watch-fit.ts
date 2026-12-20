import * as T from "three";
import { skinPoint, type SkinRows } from "./palette";

const V = T.Vector3;
const directions = 64;
const normal = Array.from({ length: directions }, (_, i) => {
  const a = (i * 2 * Math.PI) / directions;
  return [Math.sin(a), Math.cos(a)] as const;
});

// 预选左前臂的稀疏切片，保留跨越表带边缘的三角形。在当帧腕轴坐标里量实际蒙皮表面。
export function wristSection(
  rest: Float32Array,
  skin: SkinRows,
  triangles: ArrayLike<number>,
  hand: T.Vector3,
  fore: T.Vector3,
) {
  const axis = hand.clone().sub(fore).normalize();
  const p = new V(),
    ids = new Map<number, number>();
  const points: T.Vector3[] = [];
  const edges: number[] = [],
    seen = new Set<number>();
  const near = new Uint8Array(rest.length / 3);
  for (let i = 0; i < near.length; i++) {
    p.fromArray(rest, i * 3).sub(hand);
    const t = -p.dot(axis);
    if (t > 0.003 && t < 0.082 && p.lengthSq() - t * t < 0.062 ** 2)
      near[i] = 1;
  }
  function add(i: number) {
    if (!ids.has(i)) ids.set(i, points.push(new V()) - 1);
    return ids.get(i)!;
  }
  for (let i = 0; i < triangles.length; i += 3) {
    if (
      !near[triangles[i]] &&
      !near[triangles[i + 1]] &&
      !near[triangles[i + 2]]
    )
      continue;
    for (let j = 0; j < 3; j++) {
      const a = add(triangles[i + j]),
        b = add(triangles[i + ((j + 1) % 3)]);
      const k = Math.min(a, b) * near.length + Math.max(a, b);
      if (!seen.has(k)) {
        edges.push(a, b);
        seen.add(k);
      }
    }
  }
  const slice: T.Vector3[] = [];
  return (band: T.Group, m: Float32Array, k: number) => {
    const turn = band.quaternion.clone().invert();
    let n = 0;
    function put(a: T.Vector3, b = a, t = 0) {
      (slice[n++] ??= new V()).lerpVectors(a, b, t);
    }
    for (const [i, j] of ids) {
      const v = skinPoint(points[j], rest, skin, i, m, k)
        .sub(band.position)
        .applyQuaternion(turn)
        .multiplyScalar(1000);
      if (Math.abs(v.x) < 22.5) put(v);
    }
    for (let i = 0; i < edges.length; i += 2) {
      const a = points[edges[i]],
        b = points[edges[i + 1]];
      if (Math.abs(a.x - b.x) < 1e-7) continue;
      for (const x of [-22.5, -11.8, 11.8, 22.5]) {
        const t = (x - a.x) / (b.x - a.x);
        if (t > 0 && t < 1) put(a, b, t);
      }
    }
    return slice.slice(0, n);
  };
}

// 原表的金属表壳、表针和表耳保持毫米尺寸。只有皮革、缝线和背侧扣件随腕面变化。
export function watchFit(root: T.Group) {
  const originalScale = root.scale.clone();
  const patches: {
    attr: T.BufferAttribute;
    original: Float32Array;
    indices: number[];
    samples: number[];
  }[] = [];
  const count = 160,
    radius = new Float32Array(2 * count + 1),
    reference = new Float32Array(count + 1);
  const support = new Float32Array(directions);
  // 把原皮带内侧的参数曲线按极角重采样一次，包含表耳处上翘的部分。
  for (let i = 0; i <= count; i++) {
    const theta = (Math.PI * i) / count;
    let a = 0.82,
      b = Math.PI;
    for (let j = 0; j < 18; j++) {
      const t = (a + b) / 2,
        y = 28.14 * Math.sin(t),
        z =
          21.15 * Math.cos(t) +
          5.1 * (1 - T.MathUtils.smoothstep(t, 0.82, 1.23));
      if (Math.atan2(y, z) < theta) a = t;
      else b = t;
      reference[i] = Math.hypot(y, z);
    }
  }
  const caseRoot = root.getObjectByName("case")!;
  for (const child of caseRoot.children) {
    if (!(child instanceof T.Mesh)) continue;
    const attr = child.geometry.attributes.position as T.BufferAttribute;
    const indices: number[] = [],
      samples: number[] = [];
    const leather = child.material.map && child.material.bumpMap;
    for (let i = 0; i < attr.count; i++) {
      const y = attr.getY(i),
        z = attr.getZ(i) + child.position.z;
      // 生耳、金属表耳及指针轴不变。顶端的两排线迹只在弯带处小幅变化。
      if (
        z < 0 ||
        (z < 19.35 &&
          Math.abs(y) > 18 &&
          (leather || child.material.color.getHex() === 0xd8b688))
      ) {
        indices.push(i);
        samples.push((Math.atan2(y, z) / Math.PI + 1) * count);
      }
    }
    if (indices.length) {
      attr.setUsage(T.DynamicDrawUsage);
      patches.push({
        attr,
        original: attr.array.slice() as Float32Array,
        indices,
        samples,
      });
    }
  }
  let applied = false;
  function reset() {
    if (!applied) return;
    for (const { attr, original } of patches) {
      attr.copyArray(original);
      attr.needsUpdate = true;
    }
    root.scale.copy(originalScale);
    root.position.setScalar(0);
    applied = false;
  }
  function fit(slice: T.Vector3[]) {
    if (slice.length < 8) {
      reset();
      return;
    }
    let lo = Infinity,
      hi = -Infinity,
      top = -Infinity;
    for (const p of slice) {
      if (Math.abs(p.x) < 11.81) {
        lo = Math.min(lo, p.y);
        hi = Math.max(hi, p.y);
      }
      top = Math.max(top, p.z);
    }
    const cy = (lo + hi) / 2,
      cz = top - 20.8 + 0.95;
    root.position.set(0, cy * 0.001, cz * 0.001);
    root.scale.setScalar(0.001);
    applied = true;
    // 对前臂横截面求凸包支撑距离。表带从两侧生耳沿切线包住腕部，留约 0.9 mm 松量。
    for (let j = 0; j < directions; j++) {
      const [y, z] = normal[j];
      let h = 20.55 * Math.abs(y) + 19.55 * z;
      for (const p of slice)
        if (Math.abs(p.x) < 11.81)
          h = Math.max(h, (p.y - cy) * y + (p.z - cz) * z + 0.95);
      support[j] = h;
    }
    for (let i = 0; i <= 2 * count; i++) {
      const a = (i / count - 1) * Math.PI,
        y = Math.sin(a),
        z = Math.cos(a);
      let r = 100;
      for (let j = 0; j < directions; j++) {
        const dot = y * normal[j][0] + z * normal[j][1];
        if (dot > 0.01) r = Math.min(r, support[j] / dot);
      }
      radius[i] =
        (r - reference[Math.abs(i - count)]) *
        T.MathUtils.smoothstep(Math.abs(a), 0.721, 0.816);
    }
    for (const { attr, original, indices, samples } of patches) {
      for (let i = 0; i < indices.length; i++) {
        const idx = indices[i],
          f = samples[i],
          slot = Math.min(Math.floor(f), count * 2 - 1);
        const y = original[3 * idx + 1],
          z = original[3 * idx + 2];
        const scale =
          1 +
          T.MathUtils.lerp(radius[slot], radius[slot + 1], f - slot) /
            Math.hypot(y, z);
        attr.setY(idx, y * scale);
        attr.setZ(idx, z * scale);
      }
      attr.needsUpdate = true;
    }
  }
  return { fit, reset };
}
