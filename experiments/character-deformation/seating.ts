import { legSurface } from "./surface";
import { V } from "../../src/character-core/rig";
import type { Character, Side } from "../../src/character-core";
import { defaults, type State, seat } from "./pose";
import type { Studio } from "./studio";

const mm = (n: number) => (isFinite(n) ? +(n * 1000).toFixed(2) : null);
function palmGap(a: Character, s: Side, clay: boolean) {
  const top = legSurface(a, s, clay);
  const arms = a.meshes.find((m) => m.name === "Arms")!;
  const g = arms.geometry.attributes;
  const p = new V();
  let low = Infinity,
    minPalm = Infinity,
    count = 0,
    nearest = "";
  for (let i = 0; i < g.position.count; i++) {
    if (
      g.position.getX(i) * (s === "L" ? 1 : -1) < 0 ||
      g.position.getY(i) > a.rig.rest["Hand" + s].y + 0.024
    )
      continue;
    arms.getVertexPosition(i, p);
    const name = arms.skeleton.bones[g.skinIndex.getX(i)].name;
    const diff = p.y - top(p);
    if (diff < low) {
      low = diff;
      nearest = name;
    }
    if (/^(Hand|Palm|D.1)/.test(name)) minPalm = Math.min(minPalm, diff);
    if (diff < -0.001) count++;
  }
  return { min: mm(low), palm: mm(minPalm), nearest, below1mm: count };
}
// 取大腿纵向截面，区分左右腿投影和裤口。仅计算同侧，坐垫另按整体支撑区统计。
function section(a: Character, s: Side, clay: boolean) {
  const sign = s === "L" ? 1 : -1;
  const from = a.rig.pos("Thigh" + s),
    to = a.rig.pos("Shin" + s);
  const along = to.clone().sub(from).normalize();
  const across = new V(along.z, 0, -along.x).normalize();
  const normal = along.clone().cross(across).normalize();
  const samples = [0.1, 0.17, 0.235, 0.295, 0.345, 0.395, 0.435].map((t) => ({
    t,
    v: [] as number[],
    w: [] as number[],
  }));
  const p = new V();
  for (const m of a.meshes) {
    if (!(clay ? ["Legs", "TrainingShorts"] : ["Pants"]).includes(m.name))
      continue;
    const q = m.geometry.attributes.position;
    const edges = m.geometry.index!;
    const coords: (V | undefined)[] = [];
    for (let i = 0; i < q.count; i++) {
      if (sign * q.getX(i) <= 0 || q.getY(i) < a.rig.rest["Shin" + s].y - 0.07)
        continue;
      m.getVertexPosition(i, p).sub(from);
      coords[i] = new V(p.dot(across), p.dot(normal), p.dot(along));
    }
    // 从网格边与指定截面的交点取上下缘。稀疏布片不能用最近的一圈顶点替代。
    for (let j = 0; j < edges.count; j++) {
      const u = coords[edges.getX(j)],
        v = coords[edges.getX(j % 3 === 2 ? j - 2 : j + 1)];
      if (!u || !v || u.z === v.z) continue;
      for (const row of samples) {
        const k = (row.t - u.z) / (v.z - u.z);
        if (k >= 0 && k <= 1) {
          row.v.push(u.y + k * (v.y - u.y));
          row.w.push(u.x + k * (v.x - u.x));
        }
      }
    }
  }
  return samples.map((r) => [
    Math.round(r.t * 1000),
    mm(Math.max(...r.v)),
    mm(Math.min(...r.v)),
    mm(Math.max(...r.w) - Math.min(...r.w)),
  ]);
}
function footY(a: Character, s: Side) {
  const meshes = a.meshes.filter(
    (m) => m.visible && /^(Feet|ShoeSole)/.test(m.name),
  );
  let y = Infinity;
  const p = new V();
  for (const m of meshes) {
    const q = m.geometry.attributes.position;
    for (let i = 0; i < q.count; i++)
      if (q.getX(i) * (s === "L" ? 1 : -1) > 0)
        y = Math.min(y, m.getVertexPosition(i, p).y);
  }
  return mm(y);
}
export async function seating(lab: Studio, fast = false) {
  const out: Record<string, unknown> = {};
  for (const height of fast ? [185] : [185, 180])
    for (const style of ["clay", "cloth"]) {
      const clay = style === "clay";
      for (const mode of (fast
        ? ["seatPhone", "lap", "extend"]
        : [
            "seatPhone",
            "lap",
            "relax",
            "seatWatch",
            "rod",
            "settle",
            "extend",
          ]) as State["mode"][]) {
        await lab.update({
          ...defaults,
          scheme: fast ? "E" : "DE",
          mode,
          height,
          side: "L",
          style,
          view: "left",
          focus: "legs",
          t: mode === "extend" ? 2.5 : 1.2,
        });
        for (const [id, a] of lab.models) {
          if (id === "A") continue;
          const key = [height, id, style, mode].join("-");
          const sides: Side[] =
            mode === "seatPhone" || mode === "rod"
              ? ["L"]
              : mode === "seatWatch"
                ? ["R"]
                : ["L", "R"];
          const hands = () =>
            Object.fromEntries(sides.map((s) => [s, palmGap(a, s, clay)]));
          const sample = () => ({
            left: footY(a, "L"),
            right: footY(a, "R"),
            seat: mm(seat(a, clay)),
            hands: hands(),
          });
          if (!fast && (mode === "extend" || mode === "settle")) {
            const frames = [];
            for (let i = 0; i <= 60; i++) {
              lab.state.t = i / 10;
              lab.draw();
              frames.push({
                t: i / 10,
                left: footY(a, "L"),
                right: footY(a, "R"),
                seat: mm(seat(a, clay)),
                ...(i % 10 === 0 ? { hands: hands() } : {}),
              });
            }
            out[key] = frames;
          } else out[key] = { ...sample(), section: section(a, "L", clay) };
        }
      }
    }
  return out;
}
