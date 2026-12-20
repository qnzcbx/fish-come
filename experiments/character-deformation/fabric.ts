import * as T from "three";
import { linen } from "./linen";
import { seatSurface } from "./seat-surface";
import { skinPoint } from "./palette";
import type { RuntimeMesh } from "./runtime";

const V = T.Vector3,
  step = T.MathUtils.smoothstep;
export const dynamicCloth = (name: string) => /^(Pants|Shirt)/.test(name);
const cell = 0.017;
// 只在靠近关节和下摆的窄片重放蒙皮。GPU 继续负责整衣，局部修正量保留在变形后坐标中。
export function fabric(
  body: RuntimeMesh,
  parts: RuntimeMesh[],
  meshes: T.Object3D[],
  height: number,
) {
  const ratio = 185 / height;
  const source: number[] = [],
    points: T.Vector3[] = [],
    normals: T.Vector3[] = [];
  const p = new V(),
    q = new V(),
    v = new V();
  for (let i = 0; i < body.positions.length / 3; i++) {
    p.fromArray(body.positions, i * 3).multiplyScalar(ratio);
    const x = Math.abs(p.x);
    if (
      (p.y > 0.65 && p.y < 1.15 && x < 0.18) ||
      (p.y > 1.095 && p.y < 1.54 && x > 0.081 && x < 0.49)
    ) {
      source.push(i);
      points.push(new V());
      normals.push(new V());
    }
  }
  const head = new Int32Array(65536),
    next = new Int32Array(source.length);
  const mask = head.length - 1;
  const key = (x: number, y: number, z: number) =>
    Math.floor(x / cell) +
    Math.floor(y / cell) * 67 +
    Math.floor(z / cell) * 2917;
  const offsets: number[] = [];
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -1; z <= 1; z++) offsets.push(x + 67 * y + 2917 * z);
  function build(m: Float32Array, k: number, bodyEase: T.BufferAttribute) {
    head.fill(-1);
    for (let j = 0; j < source.length; j++) {
      const i = source[j],
        a = skinPoint(points[j], body.positions, body.skin, i, m, k);
      a.add(v.fromBufferAttribute(bodyEase, i));
      const b = normals[j].setScalar(0),
        s = body.skin;
      const x = body.normals[3 * i],
        y = body.normals[3 * i + 1],
        z = body.normals[3 * i + 2];
      for (
        let u = s.offsets[i], end = Math.min(s.offsets[i + 1], u + k);
        u < end;
        u++
      ) {
        const h = s.jointIds[u] * 12,
          w = s.weights[u];
        b.x += w * (m[h] * x + m[h + 1] * y + m[h + 2] * z);
        b.y += w * (m[h + 4] * x + m[h + 5] * y + m[h + 6] * z);
        b.z += w * (m[h + 8] * x + m[h + 9] * y + m[h + 10] * z);
      }
      b.normalize();
      const h = key(a.x, a.y, a.z) & mask;
      next[j] = head[h];
      head[h] = j;
    }
  }
  function project(p: T.Vector3, out: T.Vector3, pad: number) {
    const h = key(p.x, p.y, p.z);
    let near = -1,
      best = 0.043 ** 2;
    for (let k = 0; k < offsets.length; k++) {
      for (let j = head[(h + offsets[k]) & mask]; j >= 0; j = next[j]) {
        const d = points[j].distanceToSquared(p);
        if (d < best) {
          near = j;
          best = d;
        }
      }
    }
    if (near >= 0) pushOut(p, out, pad, near);
    return near;
  }
  function pushOut(p: T.Vector3, out: T.Vector3, pad: number, near: number) {
    const n = normals[near],
      d = v.subVectors(p, points[near]).dot(n);
    if (d < pad) out.addScaledVector(n, Math.min(0.024, pad - d));
  }
  // 肘部内折时，布料不能一面依附小臂、另一面钻进上臂。取两段肢体的角平分线，跨过肘窝留褶。
  function elbow(pose: Record<string, T.Vector3>, s: string) {
    const center = pose["Fore" + s];
    const arm = pose["Upper" + s].clone().sub(center).normalize();
    const fore = pose["Hand" + s].clone().sub(center).normalize();
    const lift = arm.clone().add(fore).normalize(),
      along = arm.clone().sub(fore).normalize();
    const axis = lift.clone().cross(along),
      sin = Math.max(0.36, along.dot(arm));
    if (sin > 0.74) return;
    return (a: T.Vector3, out: T.Vector3) => {
      v.subVectors(a, center);
      const h = v.dot(lift),
        t = Math.abs(v.dot(axis)),
        b = Math.abs(v.dot(along));
      if (h < 0.012 || t > 0.056 || b > 0.082) return;
      const min = (Math.sqrt(0.059 ** 2 - t * t) + b * lift.dot(arm)) / sin;
      const amount =
        step(h, 0.012, 0.052) *
        (1 - step(b, 0.028, 0.082)) *
        (1 - step(sin, 0.52, 0.74));
      out.addScaledVector(lift, Math.min(0.052, Math.max(0, min - h)) * amount);
    };
  }
  function bind(part: RuntimeMesh, mesh: T.Mesh) {
    const pants = part.name.startsWith("Pants");
    const seam = part.name.endsWith("Seams");
    const cuff: number[] = [];
    const indices: number[] = [],
      fixed: T.Vector3[] = [],
      lift: T.Vector3[] = [],
      work: T.Vector3[] = [],
      pads: number[] = [];
    const surface = part.name === "Shirt" || seam;
    const active = new Int32Array(part.positions.length / 3).fill(-1);
    const shift = new T.BufferAttribute(
      new Float32Array(part.positions.length),
      3,
    ).setUsage(T.DynamicDrawUsage);
    mesh.geometry.setAttribute("fEase", shift);
    const drape = !pants ? linen(part, ratio, shift) : undefined;
    const press = pants
      ? seatSurface(part.positions, part.skin, shift, true)
      : undefined;
    for (let i = 0; i < active.length; i++) {
      p.fromArray(part.positions, i * 3).multiplyScalar(ratio);
      const x = Math.abs(p.x),
        y = p.y,
        z = p.z;
      if (pants) {
        if (seam || x > 0.094 || y < 0.675 || y > 1.012) continue;
      } else if (
        !surface ||
        !(
          (x > 0.135 &&
            x < 0.273 &&
            y > 1.276 &&
            y < 1.479 &&
            z > -0.115 &&
            z < 0.101) ||
          (x > 0.29 && y > 1.164 && y < 1.354 && z > 0.002) ||
          (x < 0.128 && y < 1.135 && z > 0.125)
        )
      )
        continue;
      active[i] = indices.length;
      cuff.push(x > 0.28 && y < 1.355 ? Math.sign(p.x) : 0);
      indices.push(i);
      fixed.push(new V());
      lift.push(new V());
      work.push(new V());
      pads.push(seam ? 0.008 : pants ? 0.011 : x < 0.275 ? 0.008 : 0.007);
    }
    // 只在同一帧的平滑迭代中复用接触面。大幅移动时重新查询，最后仍用新坐标复查。
    const nearest = new Int32Array(indices.length);
    const origin = indices.map(() => new V());
    const neighbours = indices.map(() => new Set<number>());
    const tris = part.triangles;
    for (let i = 0; i < tris.length; i += 3)
      for (let t = 0; t < 3; t++) {
        const a = active[tris[i + t]],
          b = active[tris[i + ((t + 1) % 3)]];
        if (a >= 0 && b >= 0) {
          neighbours[a].add(b);
          neighbours[b].add(a);
        }
      }
    const adjacent = neighbours.map((row) => Array.from(row));
    // 对变形后被拉长的衣片边沿边补采样，防止两端都在体外而中间切入皮肤。
    function edges() {
      const push = new V(),
        sample = new V();
      for (let i = 0; i < indices.length; i++) {
        const a = p.addVectors(fixed[i], lift[i]);
        for (const j of adjacent[i]) {
          if (i >= j) continue;
          const b = q.addVectors(fixed[j], lift[j]);
          const distance = a.distanceToSquared(b);
          if (
            distance < 0.008 ** 2 ||
            (distance < 0.022 ** 2 &&
              lift[i].lengthSq() + lift[j].lengthSq() < 0.000001)
          )
            continue;
          const count =
            distance > 0.025 ** 2 ? Math.ceil(Math.sqrt(distance) / 0.012) : 2;
          for (let k = 1; k < count; k++) {
            const t = k / count;
            project(sample.lerpVectors(a, b, t), push.setScalar(0), 0.0055);
            lift[i].addScaledVector(push, 1.25 * (1 - t));
            lift[j].addScaledVector(push, 1.25 * t);
          }
        }
      }
    }
    function relax() {
      for (let i = 0; i < indices.length; i++) {
        const row = adjacent[i],
          out = work[i].setScalar(0);
        for (let j = 0; j < row.length; j++) out.add(lift[row[j]]);
        out.multiplyScalar(1 / Math.max(1, row.length)).lerp(lift[i], 0.42);
      }
      for (let i = 0; i < indices.length; i++) lift[i].copy(work[i]);
    }
    return (
      m: Float32Array,
      k: number,
      elbows: ReturnType<typeof elbow>[],
      load: number,
      desk: boolean,
      sit: number,
      thigh: number,
    ) => {
      shift.array.fill(0);
      for (let i = 0; i < indices.length; i++) {
        const a = skinPoint(
          fixed[i],
          part.positions,
          part.skin,
          indices[i],
          m,
          k,
        );
        const delta = lift[i].setScalar(0);
        if (cuff[i]) elbows[cuff[i] + 1]?.(a, delta);
        nearest[i] = project(origin[i].addVectors(a, delta), delta, pads[i]);
      }
      for (let pass = 0; pass < 4; pass++) {
        relax();
        for (let i = 0; i < indices.length; i++) {
          if (lift[i].lengthSq() < 1e-9) continue;
          q.addVectors(fixed[i], lift[i]);
          const pad = pass > 1 && !pants && cuff[i] === 0 ? 0.004 : pads[i];
          if (!pants && q.distanceToSquared(origin[i]) < 0.003 ** 2) {
            if (nearest[i] >= 0) pushOut(q, lift[i], pad, nearest[i]);
          } else {
            nearest[i] = project(origin[i].copy(q), lift[i], pad);
          }
        }
      }
      if (!pants) edges();
      relax();
      if (!pants) {
        for (let i = 0; i < indices.length; i++) {
          if (lift[i].lengthSq() > 0.000001)
            project(q.addVectors(fixed[i], lift[i]), lift[i], 0.0027);
        }
      }
      for (let i = 0; i < indices.length; i++) {
        const a = lift[i].clampLength(0, cuff[i] ? 0.058 : 0.043);
        shift.setXYZ(indices[i], a.x, a.y, a.z);
      }
      if (pants && !seam) {
        for (const i of indices) {
          const x = Math.abs(part.positions[i * 3]) * ratio,
            y = part.positions[i * 3 + 1] * ratio;
          const panel =
            (1 - step(x, 0.008, 0.048)) *
            (1 - step(y, 0.89, 0.963)) *
            step(y, 0.75, 0.837);
          if (panel && sit < 1) {
            // 站直后大腿内侧的间隙变窄。裆缝两侧沿人物中线收拢，保持原有左右次序。
            const w = panel * (1 - sit);
            skinPoint(p, part.positions, part.skin, i, m, k);
            const edge = Math.sign(part.positions[i * 3]) * 0.0007;
            shift.setX(i, shift.getX(i) + (edge - p.x - shift.getX(i)) * w);
            shift.setY(i, shift.getY(i) - 0.014 * w);
          }
          if (sit > 0 && load < 1 && y < 0.94) {
            const lap =
              step(part.positions[i * 3 + 2] * ratio, 0.085, 0.124) *
              (1 - step(x, 0.054, 0.105));
            shift.setY(i, shift.getY(i) + 0.005 * lap * sit * (1 - load));
          }
        }
      }
      drape?.(m, k, sit, load, thigh);
      press?.(m, k, load, desk);
      shift.needsUpdate = true;
    };
  }
  const updates = parts.flatMap((part, i) =>
    dynamicCloth(part.name) ? [bind(part, meshes[i] as T.Mesh)] : [],
  );
  // 同一帧切换机位时，骨矩阵、权重上限、支撑面与局部受压相同时才能复用衣片。
  let previous: Float32Array | undefined,
    lastLimit = 0,
    lastLoad = -1,
    lastDesk = false,
    lastPressure = -1;
  return (
    m: Float32Array,
    k: number,
    pose: Record<string, T.Vector3>,
    load: number,
    desk: boolean,
    bodyEase: T.BufferAttribute,
    pressure: number,
  ) => {
    if (
      lastLimit === k &&
      lastLoad === load &&
      lastDesk === desk &&
      lastPressure === pressure &&
      previous &&
      previous.every((v, i) => v === m[i])
    )
      return;
    previous ??= new Float32Array(m.length);
    previous.set(m);
    lastLimit = k;
    lastLoad = load;
    lastDesk = desk;
    lastPressure = pressure;
    const elbows = [elbow(pose, "R"), undefined, elbow(pose, "L")];
    build(m, k, bodyEase);
    const sit = step(
      (pose.ShinL.z + pose.ShinR.z - pose.ThighL.z - pose.ThighR.z) *
        0.5 *
        ratio,
      0.068,
      0.436,
    );
    for (const update of updates)
      update(
        m,
        k,
        elbows,
        load,
        desk,
        sit,
        (pose.ThighL.y + pose.ThighR.y) * 0.5,
      );
  };
}
