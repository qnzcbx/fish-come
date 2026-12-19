import { type Character, type Side } from "../../src/character-core";
import {
  V,
  Q,
  X,
  down,
  front,
  up,
  hinge,
  axis,
  swing,
  step,
  rad,
} from "../../src/character-core/rig";
import { actions } from "../../src/lab/figure/session";

export const modes = {
  ...actions,
  lap: "双手搭膝",
  rod: "坐姿持竿",
  joint: "关节量角",
  cycle: "连续屈伸",
};
export const limits = {
  elbow: ["屈肘", 0, 140],
  knee: ["屈膝", 0, 120],
  roll: ["旋前后", -90, 90],
  wrist: ["屈腕", -55, 55],
  open: ["外展", 0, 120],
  forward: ["前举", 0, 120],
  turn: ["上臂旋转", -60, 60],
} as const;
export const neutral = {
  elbow: 90,
  knee: 0,
  roll: 0,
  wrist: 0,
  open: 9,
  forward: 0,
  turn: 0,
};
export const defaults = {
  scheme: "AC",
  height: 185,
  mode: "next" as keyof typeof modes,
  view: "left",
  focus: "seat",
  style: "clay",
  side: "L" as Side,
  bone: "Elbow",
  helper: true,
  shape: true,
  ground: true,
  t: 1.64,
  L: { ...neutral },
  R: { ...neutral },
  layout: "normal",
  zoom: 1,
};
export type State = typeof defaults;
export function sync(src: Character, dst: Character) {
  if (src === dst) return;
  dst.rig.begin();
  for (const [n, b] of Object.entries(src.bones)) {
    const d = dst.bones[n];
    d.position.copy(b.position);
    d.quaternion.copy(b.quaternion);
    d.scale.copy(b.scale);
    dst.rig.delta[n].copy(src.rig.delta[n]);
  }
  for (const m of dst.meshes) {
    if (!m.morphTargetInfluences) continue;
    const ref = src.meshes.find((x) => x.name === m.name)!;
    for (const [key, i] of Object.entries(m.morphTargetDictionary!))
      m.morphTargetInfluences[i] =
        ref.morphTargetInfluences?.[ref.morphTargetDictionary?.[key] ?? -1] ??
        0;
  }
}
export function angle(a: Character, s: Side, knee = false) {
  const [a0, b, c] = (
    knee ? ["Thigh", "Shin", "Foot"] : ["Upper", "Fore", "Hand"]
  ).map((n) => a.rig.pos(n + s));
  return b.clone().sub(a0).angleTo(c.sub(b)) / rad;
}
function manual(a: Character, s: Side, o: State) {
  const r = a.rig,
    d = s === "L" ? 1 : -1;
  const { forward, turn, roll, wrist, open, elbow, knee } = o[s];
  const f = o.mode === "cycle" ? 0.5 - 0.5 * Math.cos((o.t * Math.PI) / 3) : 1;
  const ab = open * f,
    fw = forward * f;
  const clav = axis(front, d * (ab * 0.08 + step(ab, 85, 120) * 5)).multiply(
    axis(up, -d * fw * 0.1),
  );
  r.turn("Clav" + s, clav);
  r.turn("Scapula" + s, clav);
  const swingArm = axis(front, d * ab)
    .multiply(axis(X, -fw))
    .multiply(axis(down, d * turn))
    .multiply(swing(r.link("Upper" + s, "Fore" + s), down));
  r.turn("Upper" + s, swingArm);
  const fore = axis(front, d * ab)
    .multiply(axis(X, -fw))
    .multiply(axis(down, d * turn))
    .multiply(axis(X, -elbow * f));
  r.turn("Fore" + s, fore);
  r.turn("Elbow" + s, swingArm.clone().slerp(fore, 0.5));
  const twist = (k: number) => fore.clone().multiply(axis(down, d * roll * k));
  for (let j = 1; j <= 3; j++) r.turn("Roll" + j + s, twist(j / 3));
  r.turn("Hand" + s, twist(1).multiply(axis(front, -d * wrist)));
  const hip = axis(X, (-knee * f) / 2).multiply(
      swing(r.link("Thigh" + s, "Shin" + s), down),
    ),
    shin = axis(X, (knee * f) / 2).multiply(
      swing(r.link("Shin" + s, "Foot" + s), down),
    );
  r.turn("Thigh" + s, hip);
  r.turn("Shin" + s, shin);
  r.turn("Knee" + s, hip.clone().slerp(shin, 0.5));
  r.turn("Foot" + s, new Q());
}
// 坐垫中央的受力区。只在坐姿读取臀下布片，不把垂落的裤管误当成座面接触点。
const regions = new WeakMap<Character, Map<string, number[]>>();
export function seat(a: Character, clay: boolean) {
  const name = clay ? "TrainingShorts" : "Pants";
  const mesh = a.meshes.find((m) => m.name === name)!;
  const region = regions.get(a) ?? new Map<string, number[]>();
  regions.set(a, region);
  let ids = region.get(name);
  if (!ids) {
    ids = [];
    const attr = mesh.geometry.attributes.position;
    const h = a.rig.rest.Hips.y;
    for (let i = 0; i < attr.count; i++)
      if (attr.getZ(i) < 0.012 && Math.abs(attr.getY(i) - h) < 0.17)
        ids.push(i);
    region.set(name, ids);
  }
  let y = Infinity;
  const p = new V();
  for (const i of ids) {
    mesh.getVertexPosition(i, p);
    if (p.z > -0.055 && p.z < 0.165 && Math.abs(p.x) < 0.175)
      y = Math.min(y, p.y);
  }
  return y - 0.45;
}
export function pose(
  a: Character,
  id: string,
  o: State,
  clay: boolean,
  seated: boolean,
) {
  const r = a.rig;
  r.begin();
  const fk = o.mode === "joint" || o.mode === "cycle";
  // 白模改用裸足支撑。站姿整体下移，坐姿固定骨盆，只解算腿链。
  if (clay && o.ground && !seated && !fk)
    r.move("Hips", r.pos("Hips").addScaledVector(up, -0.022));
  const adjust = seated && id === "C" && o.shape;
  const feet = [r.pos("FootL"), r.pos("FootR")];
  if (adjust) {
    a.root.updateMatrixWorld(true);
    const dy = Math.max(-0.019, Math.min(0.007, -seat(a, clay) - 0.001));
    const spine = r.pos("Spine");
    r.move("Hips", r.pos("Hips").addScaledVector(up, dy));
    r.move("Spine", spine);
  }
  for (const s of ["L", "R"] as const) {
    if (fk) manual(a, s, o);
    if ((clay && o.ground && seated) || adjust) {
      const start = r.pos("Thigh" + s),
        foot = feet[s === "L" ? 0 : 1],
        b = r.link("Thigh" + s, "Shin" + s),
        c = r.link("Shin" + s, "Foot" + s);
      if (clay && o.ground) foot.y = r.rest["Foot" + s].y + 0.00027;
      const mid = hinge(
        start,
        foot,
        b.length(),
        c.length(),
        r.pos("Shin" + s).sub(start),
      );
      const qa = swing(b, mid.clone().sub(start)),
        qb = swing(c, foot.clone().sub(mid));
      r.turn("Thigh" + s, qa);
      r.turn("Shin" + s, qb);
      r.turn("Knee" + s, qa.clone().slerp(qb, 0.5));
      r.turn("Foot" + s, r.delta["Foot" + s].clone());
    }
    const el = "Elbow" + s,
      fore = "Fore" + s,
      upper = "Upper" + s;
    const flex = angle(a, s),
      knee = angle(a, s, true);
    if (!o.helper) {
      for (const [name, target] of [
        [el, fore],
        ["Knee" + s, "Shin" + s],
        ...["Roll1", "Roll2", "Roll3"].map((n) => [n + s, fore]),
      ]) {
        r.bones[name].position.copy(r.local[name]);
        r.turn(name, r.delta[target]);
      }
    } else if (id !== "A") {
      // 把辅助骨的平移按实际弯曲平面分配，避免沿用某个道具的固定肘窝偏移。
      const pivot = r.pos(fore),
        u = pivot.clone().sub(r.pos(upper)).normalize(),
        v = r
          .pos("Hand" + s)
          .sub(pivot)
          .normalize();
      const half = swing(u, u.clone().add(v)).multiply(r.delta[upper]);
      r.turn(el, r.delta[el].clone().slerp(half, 0.35 * step(flex, 25, 100)));
      r.move(
        el,
        pivot.addScaledVector(
          v.sub(u).normalize(),
          0.004 * step(flex, 28, 115),
        ),
      );
      const q = r.delta[fore],
        end = r.delta["Roll3" + s];
      for (let j = 1; j <= 2; j++)
        r.turn("Roll" + j + s, q.clone().slerp(end, j === 1 ? 0.27 : 0.64));
    }
    for (const m of a.meshes) {
      const w = m.morphTargetInfluences,
        d = m.morphTargetDictionary;
      if (!w || !d) continue;
      if (!o.shape) {
        w.fill(0);
        continue;
      }
      const set = (key: string, x: number) => {
        if (d[key] != null) w[d[key]] = x;
      };
      if (fk || id !== "A") {
        set("Bend" + s, Math.min(1, flex / 130));
        set(
          "Radial" + s,
          step(flex, 8, 34) *
            (1 - step(flex, 47, 88)) *
            (id === "A" ? 1 : 0.76),
        );
      }
      if (fk) {
        const ab =
          Math.min(o.L.open, o.R.open) *
          (o.mode === "cycle" ? 0.5 - 0.5 * Math.cos((o.t * Math.PI) / 3) : 1);
        set("Raise45", step(ab, 9, 45) - step(ab, 45, 90));
        set("Raise", step(ab, 45, 90) - step(ab, 90, 120));
        set("Raise120", step(ab, 90, 120));
        set(
          "Reach" + s,
          step(o[s].forward, 15, 85) *
            (o.mode === "cycle"
              ? 0.5 - 0.5 * Math.cos((o.t * Math.PI) / 3)
              : 1),
        );
      }
      for (const [name, x] of [
        ["Elbow", flex],
        ["Knee", knee],
      ] as const) {
        const deep = step(x, 90, 135);
        set(name + "90" + s, step(x, name === "Knee" ? 25 : 32, 90) - deep);
        set(name + "135" + s, deep);
      }
    }
  }
  a.root.updateMatrixWorld(true);
}
