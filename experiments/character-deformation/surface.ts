import type { Character, Side } from "../../src/character-core";
import { V, X, axis, rad } from "../../src/character-core/rig";
// 对膝上的真实蒙皮三角形做竖直方向相交检查。保留正负号，擦过膝盖侧面的手指单独计数。
export function legSurface(a: Character, s: Side, clay: boolean) {
  const sign = s === "L" ? 1 : -1;
  const skin = a.meshes.find((m) => m.name === (clay ? "Legs" : "Pants"))!;
  const q = skin.geometry.attributes.position,
    indices = skin.geometry.index!;
  const knee = a.rig.rest["Shin" + s].y;
  const points: (V | undefined)[] = [];
  for (let i = 0; i < q.count; i++) {
    if (
      q.getX(i) * sign <= 0 ||
      q.getY(i) < knee - 0.093 ||
      q.getY(i) > knee + 0.25
    )
      continue;
    points[i] = skin.getVertexPosition(i, new V());
  }
  const cells = new Map<number, V[]>();
  const cell = (x: number) => Math.floor(x / 0.013);
  for (let i = 0; i < indices.count; i += 3) {
    const p = points[indices.getX(i)],
      b = points[indices.getX(i + 1)],
      c = points[indices.getX(i + 2)];
    if (!p || !b || !c) continue;
    for (
      let x = cell(Math.min(p.x, b.x, c.x));
      x <= cell(Math.max(p.x, b.x, c.x));
      x++
    )
      for (
        let z = cell(Math.min(p.z, b.z, c.z));
        z <= cell(Math.max(p.z, b.z, c.z));
        z++
      ) {
        const key = x + 256 * z;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key)!.push(p, b, c);
      }
  }
  return (v: V) => {
    let max = -Infinity;
    const tris = cells.get(cell(v.x) + 256 * cell(v.z));
    if (!tris) return max;
    for (let i = 0; i < tris.length; i += 3) {
      const p = tris[i],
        b = tris[i + 1],
        c = tris[i + 2];
      const x = b.x - p.x,
        z = b.z - p.z,
        dx = c.x - p.x,
        dz = c.z - p.z;
      const det = x * dz - z * dx;
      if (Math.abs(det) < 1e-12) continue;
      const f = ((v.x - p.x) * dz - (v.z - p.z) * dx) / det;
      const g = (x * (v.z - p.z) - z * (v.x - p.x)) / det;
      if (f >= 0 && g >= 0 && f + g <= 1)
        max = Math.max(max, p.y + f * (b.y - p.y) + g * (c.y - p.y));
    }
    return max;
  };
}

// 按每个手指骨节的包围方向选取支撑点。完整验收另用所有掌指顶点，避免仅检查求解点。
const palmSets = new WeakMap<Character, Map<Side, number[]>>();
function candidates(a: Character, s: Side) {
  const saved = palmSets.get(a) ?? new Map<Side, number[]>();
  palmSets.set(a, saved);
  if (saved.has(s)) return saved.get(s)!;
  const skin = a.meshes.find((m) => m.name === "Arms")!;
  const g = skin.geometry.attributes;
  const dirs: V[] = [];
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -1; z <= 1; z++) if (x || y || z) dirs.push(new V(x, y, z));
  const groups = new Map<number, { k: number; dot: number }[]>();
  const point = new V();
  for (let i = 0; i < g.position.count; i++) {
    const id = g.skinIndex.getX(i);
    if (
      !/^(D\d\d|Hand|Palm\d?)$/.test(
        skin.skeleton.bones[id].name.slice(0, -1),
      ) ||
      !skin.skeleton.bones[id].name.endsWith(s)
    )
      continue;
    if (!groups.has(id))
      groups.set(
        id,
        dirs.map(() => ({ k: -1, dot: -Infinity })),
      );
    const row = groups.get(id)!;
    point.fromBufferAttribute(g.position, i);
    for (let j = 0; j < dirs.length; j++) {
      const value = point.dot(dirs[j]);
      if (value > row[j].dot) {
        row[j].dot = value;
        row[j].k = i;
      }
    }
  }
  const ids = [
    ...new Set([...groups.values()].flatMap((x) => x.map((t) => t.k))),
  ];
  saved.set(s, ids);
  return ids;
}
const tables = new WeakMap<
  Character,
  Map<Side, { key: string; top: ReturnType<typeof legSurface> }>
>();
function surface(a: Character, s: Side, clay: boolean) {
  const saved = tables.get(a) ?? new Map();
  tables.set(a, saved);
  const r = a.rig;
  const key = [
    +clay,
    ...(a.meshes.find((m) => m.name === (clay ? "Legs" : "Pants"))
      ?.morphTargetInfluences ?? []),
    ...r.pos("Thigh" + s).toArray(),
    ...["Thigh", "Knee", "Shin"].flatMap((k) => r.delta[k + s].toArray()),
  ]
    .map((x) => Math.round(x * 100000))
    .join();
  if (saved.get(s)?.key !== key)
    saved.set(s, { key, top: legSurface(a, s, clay) });
  return saved.get(s)!.top;
}

// 静态承托时只有胸廓在呼吸。手型、腕向、腿面和目标未变时复用上一次求交结果，
// 保留每只手最后一个解。变更装束、形态和支撑平面后在同一帧重新测量。
const rests = new WeakMap<
  Character,
  Map<
    Side,
    {
      surface: ReturnType<typeof legSurface>;
      key: string;
      height: number;
      angle: number;
    }
  >
>();
function handShape(a: Character, s: Side, wrist: V, goal: V, share: number) {
  const values = [
    share,
    ...wrist.toArray(),
    ...goal.toArray(),
    ...a.rig.delta["Hand" + s].toArray(),
    ...a.rig.delta["Roll3" + s].toArray(),
  ];
  for (let i = 1; i <= 5; i++)
    for (let j = 1; j <= 3; j++) {
      const b = a.bones["D" + i + j + s];
      if (b) values.push(...b.quaternion.toArray());
    }
  return values.map((v) => Math.round(v * 100000)).join();
}

export function fitPalm(
  a: Character,
  s: Side,
  clay: boolean,
  wrist: V,
  goal: V,
  share: number,
) {
  a.root.updateMatrixWorld(true);
  const mesh = a.meshes.find((m) => m.name === "Arms")!;
  const top = surface(a, s, clay);
  const cache = rests.get(a) ?? new Map();
  rests.set(a, cache);
  const key = handShape(a, s, wrist, goal, share);
  const hit = cache.get(s);
  if (hit?.surface === top && hit.key === key) {
    goal.y = hit.height;
    return axis(X, hit.angle);
  }
  const points = candidates(a, s).map((i) => {
    const bone =
      mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(i)].name;
    return {
      p: mesh.getVertexPosition(i, new V()).sub(wrist),
      distal: /^D[2345][23]/.test(bone),
    };
  });
  const pt = new V();
  const test = (angle: number) => {
    const q = axis(X, angle);
    let palm = Infinity,
      finger = Infinity;
    for (const { p, distal } of points) {
      pt.copy(p).applyQuaternion(q).add(goal);
      const gap = pt.y - top(pt);
      if (distal) finger = Math.min(finger, gap);
      else palm = Math.min(palm, gap);
    }
    return { palm, finger };
  };
  // 用掌指关节和指腹分别确定腕角、整体高度。离开膝面时逐渐交回手部控制器。
  let tilt = -5 * share;
  const { palm, finger } = test(tilt);
  if (isFinite(finger - palm))
    tilt +=
      share *
      Math.min(5, Math.max(-15, Math.atan2(finger - palm, 0.075) / rad));
  // 指节和掌根并不在一个平面。用真实接触区反求局部斜率，限制离手过程中的腕角变化。
  if (!clay && a.bones.HumerusL && share > 0.08) {
    const loss = (v: ReturnType<typeof test>) => v.finger - v.palm;
    for (let i = 0; i < 3; i++) {
      const current = loss(test(tilt));
      if (!isFinite(current) || Math.abs(current) < 0.0005) break;
      const slope = (loss(test(tilt + 1.8)) - current) / 1.8;
      if (!isFinite(slope) || slope > -0.00023) break;
      const next = Math.max(
        -26 * share,
        Math.min(
          5 * share,
          tilt - share * Math.max(-6, Math.min(6, current / slope)),
        ),
      );
      if (Math.abs(loss(test(next))) >= Math.abs(current)) break;
      tilt = next;
    }
  }
  const final = test(tilt);
  const gap = Math.min(final.palm, final.finger);
  if (isFinite(gap))
    goal.y += share * Math.max(-0.018, Math.min(0.029, 0.00085 - gap));
  cache.set(s, { surface: top, key, height: goal.y, angle: tilt });
  return axis(X, tilt);
}
