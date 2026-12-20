import { painted } from "./body-paint";
import { fishing } from "./angling";
import {
  balance,
  restPalm,
  seatProgress,
  standingHeight,
  standingShare,
} from "./support";
import { coordinate } from "./motion";
import { fingers } from "../../src/character-core/digits";
import { type Character, type Side } from "../../src/character-core";
import {
  V,
  Q,
  X,
  down,
  front,
  up,
  axis,
  swing,
  step,
  rad,
} from "../../src/character-core/rig";
import { actions } from "../../src/lab/figure/session";

export const modes = {
  ...actions,
  ...fishing,
  across: "交叉伸手",
  write: "取笔与三指握笔",
  seatSwipe: "坐姿持机与滑动",
  readLap: "近读与单手搭腿",
  readingTea: "读书、倒茶、喝茶与翻页",
  pot: "提壶与倒茶",
  cup: "举杯与饮茶",
  twist: "定角翻掌与松拳",
  pole: "固定手掌换肘平面",
  sweep: "屈肘 145° 加旋转",
  arc: "抬臂前伸与侧展",
  settle: "站立至落座与起身",
  extend: "坐姿伸腿与屈膝",
  lap: "双手搭膝",
  rod: "坐姿持竿",
  joint: "关节量角",
  cycle: "连续屈伸",
};
export const limits = {
  elbow: ["屈肘", 0, 145],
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
  scheme: "DE",
  light: "soft",
  match: "joint",
  height: 185,
  mode: "rodWatch" as keyof typeof modes,
  view: "rodFront",
  focus: "torso",
  style: "clay",
  side: "R" as Side,
  bone: "Elbow",
  helper: true,
  shape: true,
  shoulder: true,
  joint: true,
  knee: true,
  twist: true,
  motion: false,
  ground: true,
  targets: false,
  influences: "12",
  handLayer: "refine",
  t: 1.2,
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
        ref.morphTargetInfluences?.[
          ref.morphTargetDictionary?.[key.replace(/^(Raise\d*)[LR]$/, "$1")] ??
            -1
        ] ?? 0;
  }
}
export function angle(a: Character, s: Side, knee = false) {
  const [a0, b, c] = (
    knee ? ["Thigh", "Shin", "Foot"] : ["Upper", "Fore", "Hand"]
  ).map((n) => a.rig.pos(n + s));
  return b.clone().sub(a0).angleTo(c.sub(b)) / rad;
}
// 用实际弯曲平面平行传送前臂坐标系。手和表带仍由原接触解决定。
function align(a: Character, s: Side, flex: number) {
  const r = a.rig,
    upper = "Upper" + s,
    fore = "Fore" + s,
    hand = "Hand" + s;
  const u = r.pos(fore).sub(r.pos(upper)).normalize(),
    v = r.pos(hand).sub(r.pos(fore)).normalize();
  const map = swing(r.link(upper, fore), down);
  const base = r.delta[upper].clone().multiply(map.clone().invert());
  const local = v.clone().applyQuaternion(base.clone().invert());
  const plane =
    (Math.atan2(local.x, Math.max(0.07, local.z)) / rad) * step(flex, 5, 38);
  base.multiply(axis(up, plane));
  const rot = base.clone().multiply(map);
  const transport = swing(u, v)
    .multiply(base)
    .multiply(swing(r.link(fore, hand), down));
  const end = r.delta["Roll3" + s].clone();
  const rel = transport.clone().invert().multiply(end);
  const delta = 2 * Math.atan2(rel.y, rel.w);
  const twist = Math.atan2(Math.sin(delta), Math.cos(delta)) / rad;
  const spin = (k: number) => transport.clone().multiply(axis(up, twist * k));
  const q = spin(0.09);
  r.turn(upper, rot);
  r.turn(fore, q);
  r.bones["Elbow" + s].position.copy(r.local["Elbow" + s]);
  r.turn("Elbow" + s, rot.clone().slerp(q, 0.5));
  r.turn("Roll1" + s, spin(0.34));
  r.turn("Roll2" + s, spin(0.67));
  r.turn("Roll3" + s, end);
  r.turn(hand, r.delta[hand]);
  return twist * (s === "L" ? 1 : -1);
}
export const tests = ["joint", "cycle", "twist", "pole", "sweep", "arc"];
function testAngles(o: State, s: Side) {
  const base = o[s],
    t = (o.t * Math.PI) / 3,
    f = (1 - Math.cos(t)) / 2,
    wave = Math.sin(t);
  if (o.mode === "cycle")
    return {
      ...base,
      elbow: base.elbow * f,
      knee: base.knee * f,
      open: base.open * f,
      forward: base.forward * f,
      roll: base.roll * f,
    };
  if (o.mode === "joint") return base;
  if (o.side !== s)
    return {
      ...neutral,
      elbow: 11,
      open:
        o.mode === "arc" && (o.style === "cloth" || painted(o.style))
          ? 20
          : neutral.open,
    };
  switch (o.mode) {
    case "twist":
      return { ...base, roll: -81 + 162 * f, wrist: base.wrist + 5 * wave };
    case "pole":
      return { ...base, elbow: 90, forward: 19, open: 13 };
    case "sweep":
      return { ...base, elbow: 145 * f, roll: 73 * wave };
    case "arc": {
      // 手从身前抬起，经斜上方转到体侧后放回。最高点不让前举和外展简单相加。
      const lateral = step(o.t, 1.5, 3.15);
      return {
        ...base,
        elbow: 14 + 31 * f,
        open: 8 + 112 * lateral * (1 - step(o.t, 3.2, 6)),
        forward: 94 * step(o.t, 0.08, 1.7) * (1 - lateral),
        turn: 23 * wave,
        roll: -54 * wave,
      };
    }
    default:
      return base;
  }
}
function manual(a: Character, s: Side, o: State) {
  const r = a.rig,
    d = s === "L" ? 1 : -1;
  const {
    forward: fw,
    turn,
    roll,
    wrist,
    open: ab,
    elbow,
    knee,
  } = testAngles(o, s);
  const clav = axis(front, d * (ab * 0.067 + step(ab, 85, 120) * 4)).multiply(
    axis(up, -d * fw * 0.1),
  );
  r.turn("Clav" + s, clav);
  r.turn(
    "Scapula" + s,
    axis(
      front,
      d * (13 * step(ab, 11, 99) + 5 * step(ab, 72, 131) + fw * 0.061),
    ).multiply(axis(up, -d * fw * 0.18)),
  );
  const basis = axis(front, d * ab)
    .multiply(axis(X, -fw))
    .multiply(axis(down, d * turn));
  const swingArm = basis
    .clone()
    .multiply(swing(r.link("Upper" + s, "Fore" + s), down));
  const fore = basis.multiply(axis(X, -elbow));
  if (
    o.mode === "arc" &&
    (o.style === "cloth" || painted(o.style)) &&
    s !== o.side
  )
    fore.premultiply(axis(front, -d * 16));
  const twist = (k: number) => fore.clone().multiply(axis(down, d * roll * k));
  const palm = twist(1).multiply(axis(front, -d * wrist));
  const rolls = [1, 2, 3].map((j) => twist(j / 3));
  if (o.mode === "pole" && o.side === s) {
    // 以肩腕连线为轴旋转上、下臂，掌心及掌根位置始终不变。
    const chord = r
      .link("Upper" + s, "Fore" + s)
      .applyQuaternion(swingArm)
      .add(r.link("Fore" + s, "Hand" + s).applyQuaternion(fore))
      .normalize();
    const around = axis(chord, d * 33 * Math.sin((o.t * Math.PI) / 3));
    swingArm.premultiply(around);
    fore.premultiply(around);
    for (let j = 0; j < 3; j++)
      rolls[j].premultiply(around.clone().slerp(new Q(), (j + 1) / 3));
  }
  r.turn("Upper" + s, swingArm);
  r.turn("Fore" + s, fore);
  r.turn("Elbow" + s, swingArm.clone().slerp(fore, 0.5));
  rolls.forEach((q, j) => r.turn("Roll" + (j + 1) + s, q));
  r.turn("Hand" + s, palm);
  if (o.mode === "twist" && o.side === s) {
    // 翻掌先释放拇指，再松开尺侧指列，留一点末节屈曲。
    const f = 0.5 - 0.5 * Math.cos((o.t * Math.PI) / 3);
    const relax = (a: number, b: number, i: number) =>
      a + (b - a) * step(f, 0.28 + i * 0.035, 0.72 + i * 0.045);
    const t = step(f, 0.15, 0.62);
    fingers(r, s, palm, 0, 1, {
      thumb: [
        24 - 18 * t,
        17 - 11 * t,
        30 - 18 * t,
        0,
        0,
        34 - 24 * t,
        0,
        0,
        27 - 21 * t,
      ],
      curl: [0, 1, 2, 3].map((i) => [
        relax(64 + i * 3, 5 + i * 2, i),
        relax(147 + i * 3, 13 + i * 3, i),
        relax(206 + i * 2, 22 + i * 4, i),
        (-4 + i * 2.9) * t,
      ]),
    });
  }
  const hip = axis(X, -knee / 2).multiply(
      swing(r.link("Thigh" + s, "Shin" + s), down),
    ),
    shin = axis(X, knee / 2).multiply(
      swing(r.link("Shin" + s, "Foot" + s), down),
    );
  // 着衣抬臂时，两脚平分体重。左右髋同时外展，测试侧的肩肘量角保持原值。
  if (o.mode === "arc" && (o.style === "cloth" || painted(o.style))) {
    const wide = axis(front, d * 8);
    hip.premultiply(wide);
    shin.premultiply(wide);
  }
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
// 只复用同一实例上一帧的承重解。支撑骨、鞋型或坐姿形态任一变化即重测。
const supportCache = new WeakMap<Character, { key: string; dy: number }>();
function loadKey(a: Character, clay: boolean, load: number) {
  const r = a.rig;
  const values = [
    +clay,
    load,
    ...r.pos("Hips").toArray(),
    ...r.pos("Spine").toArray(),
    ...["Hips", "ThighL", "ThighR", "ShinL", "ShinR", "KneeL", "KneeR"].flatMap(
      (n) => r.delta[n].toArray(),
    ),
    ...(a.meshes.find((m) => m.name === (clay ? "TrainingShorts" : "Pants"))
      ?.morphTargetInfluences ?? []),
  ];
  return values.map((v) => Math.round(v * 1000000)).join();
}

// 在胸廓坐标中测量前举、外展和肱骨绕长轴的旋转。手部目标不参与近端骨的摆动。
function shoulderField(
  a: Character,
  s: Side,
  flex: number,
  spin: number,
  o: State,
) {
  const r = a.rig,
    upper = "Upper" + s,
    near = "Humerus" + s;
  const q = r.delta[upper],
    d = r.link(upper, "Fore" + s).normalize();
  const shaft = d.clone().applyQuaternion(q);
  const clav = r.delta["Clav" + s];
  const carry = swing(d.clone().applyQuaternion(clav), shaft).multiply(clav);
  const turn = q.angleTo(carry);
  r.bones[near].position.copy(r.bones[upper].position);
  r.turn(near, o.twist && o.helper ? carry.slerp(q, 0.18) : q);
  const local = shaft.applyQuaternion(r.delta.Thorax.clone().invert());
  const pitch = Math.atan2(local.z, Math.max(0.08, -local.y)) / rad;
  const spread =
    Math.atan2((s === "L" ? 1 : -1) * local.x, Math.max(0.08, -local.y)) / rad;
  const reach = step(pitch, 6, 84) * (1 - 0.44 * step(spread, 28, 85));
  const lift = step(spread, 14, 92);
  const rotation = step(turn / rad, 3, 68);
  const load = step(flex, 12, 102) * (1 - 0.27 * step(flex, 112, 145));
  return {
    reach,
    axilla: Math.min(1, 0.76 * reach + 0.31 * lift + 0.38 * rotation),
    muscle:
      load *
      (0.64 + 0.15 * Math.cos(spin * rad) + 0.13 * reach + 0.08 * rotation),
  };
}

export function pose(
  a: Character,
  id: string,
  o: State,
  clay: boolean,
  seated: boolean,
  clearance?: V,
) {
  const r = a.rig;
  r.begin();
  const fk = tests.includes(o.mode);
  if (o.motion && !fk) coordinate(a, o, seated, clearance);
  // 白模改用裸足支撑。站姿整体下移，坐姿固定骨盆，只解算腿链。
  if (clay && o.ground && !seated && !fk)
    r.move("Hips", r.pos("Hips").addScaledVector(up, -0.022));
  const progress = seatProgress(o, seated);
  const adjust = seated && id !== "A" && o.shape && o.knee;
  const anatomical = id === "D" || id === "E";
  const fitted = adjust && anatomical;
  const feet = { L: r.pos("FootL"), R: r.pos("FootR") };
  const turns = { L: r.delta.FootL.clone(), R: r.delta.FootR.clone() };
  if (o.mode === "settle" && clay && o.ground)
    r.move(
      "Hips",
      r.pos("Hips").addScaledVector(up, -0.022 * (1 - progress.amount)),
    );
  const stand =
    !fk && anatomical ? standingShare(o, seated, progress.amount) : 0;
  if (stand) {
    const hips = r.pos("Hips");
    const center = (r.pos("ThighL").x + r.pos("ThighR").x) * 0.5;
    hips.x += ((feet.L.x + feet.R.x) * 0.5 - center) * stand;
    r.move("Hips", hips);
    const lift = Math.min(
      ...(["L", "R"] as const).map((s) => {
        const hip = r.pos("Thigh" + s),
          foot = feet[s];
        if (clay) foot.y = r.rest["Foot" + s].y + 0.00027;
        return (
          standingHeight(
            hip,
            foot,
            r.link("Thigh" + s, "Shin" + s),
            r.link("Shin" + s, "Foot" + s),
          ) - hip.y
        );
      }),
    );
    r.move("Hips", r.pos("Hips").addScaledVector(up, lift * stand));
  }
  // 求承重高度时可能重试多次。各次共用初始屈膝方向，防止修正次数改变膝上手掌的位置。
  const kneeDirections: Partial<Record<Side, V>> = {};
  const solveLegs = () => {
    for (const s of ["L", "R"] as const) {
      const foot = feet[s].clone();
      if (clay && o.ground) foot.y = r.rest["Foot" + s].y + 0.00027;
      r.turn("Foot" + s, turns[s]);
      const hip = r.pos("Thigh" + s);
      kneeDirections[s] ??= r.pos("Shin" + s).sub(hip);
      balance(
        a,
        s,
        o,
        progress,
        foot,
        hip,
        kneeDirections[s].clone(),
        r.link("Thigh" + s, "Shin" + s),
        r.link("Shin" + s, "Foot" + s),
        fitted,
      );
    }
  };
  // 先按支撑面安排骨盆倾角与双脚，再取衣片最低点校准高度。胸椎及道具保留原来的世界坐标。
  if (fitted) {
    const spine = r.pos("Spine");
    r.turn("Hips", axis(X, -3.25 * progress.load).multiply(r.delta.Hips));
    r.turn("Spine", r.delta.Spine.clone());
    r.move("Spine", spine);
    if (progress.load > 0) solveLegs();
  }
  if (adjust && progress.load > 0) {
    const spine = r.pos("Spine"),
      hips = r.pos("Hips");
    const settle = (dy: number) => {
      r.move("Hips", hips.clone().addScaledVector(up, dy));
      r.move("Spine", spine);
      solveLegs();
    };
    const key = fitted ? loadKey(a, clay, progress.load) : "";
    const last = supportCache.get(a);
    if (fitted && key === last?.key) settle(last.dy);
    else {
      a.root.updateMatrixWorld(true);
      const from = seat(a, clay);
      const clamp = (dy: number) => Math.max(-0.019, Math.min(0.007, dy));
      let dy = clamp(-from - (fitted ? 0.00045 : 0.001)) * progress.load;
      settle(dy);
      if (fitted) {
        // 固定脚底之后，骨盆每下降一毫米，混合蒙皮的裤片并不会等量下降。
        // 用两次实际测量的高度求斜率，沿原支撑方向修正剩余间隙。
        if (Number.isFinite(from) && Math.abs(dy) > 0.0003) {
          a.root.updateMatrixWorld(true);
          const to = seat(a, clay);
          const slope = (to - from) / dy;
          if (Number.isFinite(to) && slope > 0.45 && slope < 1.5) {
            dy = clamp(dy - ((to + 0.00025) * progress.load) / slope);
            settle(dy);
          }
        }
        supportCache.set(a, { key, dy });
      }
    }
  } else if (
    stand ||
    (clay && o.ground && seated) ||
    adjust ||
    o.mode === "extend"
  )
    solveLegs();
  for (const s of ["L", "R"] as const) {
    if (fk) manual(a, s, o);
    if (fitted) {
      const k = angle(a, s, true),
        deep = step(k, 90, 135);
      for (const mesh of a.meshes) {
        const keys = mesh.morphTargetDictionary;
        if (!keys || keys["Knee90" + s] == null) continue;
        mesh.morphTargetInfluences![keys["Knee90" + s]] =
          step(k, 25, 90) - deep;
        mesh.morphTargetInfluences![keys["Knee135" + s]] = deep;
      }
      restPalm(a, s, o, clay, progress);
    }
    const el = "Elbow" + s,
      fore = "Fore" + s,
      upper = "Upper" + s;
    const flex = angle(a, s),
      knee = angle(a, s, true);
    let spin = 0;
    if (!o.helper) {
      for (const [name, target] of [
        [el, fore],
        ["Knee" + s, "Shin" + s],
        ...["Roll1", "Roll2", "Roll3"].map((n) => [n + s, fore]),
      ]) {
        r.bones[name].position.copy(r.local[name]);
        r.turn(name, r.delta[target]);
      }
    } else if (anatomical && o.twist) {
      spin = align(a, s, flex);
    } else if (id === "C") {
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
    const field = id === "E" ? shoulderField(a, s, flex, spin, o) : null;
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
      if (fk || !o.shoulder) {
        const { open, forward, turn } = testAngles(o, s);
        const ab = !o.shoulder
          ? 0
          : anatomical
            ? open
            : Math.min(testAngles(o, "L").open, testAngles(o, "R").open);
        const side = anatomical ? s : "";
        set("Raise45" + side, step(ab, 9, 45) - step(ab, 45, 90));
        set(
          "Raise" + side,
          (step(ab, 45, 90) - step(ab, 90, 120)) * (anatomical ? 0.91 : 1),
        );
        // 旧双侧样本含固定外旋。复合姿态偏离该方向时降低其贡献，避免锁骨外侧向内折叠。
        const gain = m.name.startsWith("Shirt")
          ? 0.72
          : 0.52 - 0.14 * step(turn, -12, 36) - 0.07 * step(forward, 15, 72);
        set("Raise120" + side, step(ab, 90, 120) * (anatomical ? gain : 1));
        set("Reach" + s, o.shoulder ? step(forward, 15, 85) : 0);
        if (anatomical)
          for (const key of ["Raise", "Raise45", "Raise120"]) set(key, 0);
      }
      if (!fk && anatomical && o.shoulder && d["Raise120" + s] != null) {
        w[d["Raise120" + s]] *= m.name.startsWith("Shirt") ? 0.76 : 0.64;
      }
      if (anatomical && d["Deep" + s] != null) {
        const high = step(flex, 90, 135);
        set("Bend" + s, step(flex, 28, 90) - high);
        set("Deep" + s, high);
      }
      if (!o.joint)
        for (const n of ["Bend" + s, "Deep" + s, "Radial" + s, "Flex", "Check"])
          set(n, 0);
      if (anatomical) {
        const rel = r.delta["Roll3" + s].angleTo(r.delta["Hand" + s]) / rad;
        set(
          "Spin" + s,
          o.twist
            ? Math.sin(spin * rad) *
                (0.52 + 0.39 * step(flex, 12, 95) + 0.09 * step(rel, 5, 40))
            : 0,
        );
      }
      if (field) {
        set("Brachial" + s, o.joint ? field.muscle : 0);
        set("Axilla" + s, o.shoulder ? field.axilla : 0);
        set("Reach" + s, o.shoulder ? field.reach : 0);
      }
      for (const [name, x] of [
        ["Elbow", flex],
        ["Knee", knee],
      ] as const) {
        const enabled = name === "Knee" ? o.knee : o.joint;
        const gain = !enabled
          ? 0
          : name === "Elbow" && anatomical
            ? 1 - 0.07 * step(Math.abs(spin), 30, 108)
            : 1;
        const deep = gain * step(x, 90, 135);
        set(
          name + "90" + s,
          gain * step(x, name === "Knee" ? 25 : 32, 90) - deep,
        );
        set(name + "135" + s, deep);
      }
    }
  }
  a.root.updateMatrixWorld(true);
}
