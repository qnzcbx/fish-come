import {
  V,
  Q,
  axis,
  down,
  up,
  X,
  front,
  swing,
  step,
  hinge,
  frame,
  palm,
  type Rig,
} from "./rig";
import { fingers, type Grip } from "./digits";
export type Side = "L" | "R";
export type Contact = {
  at: V;
  q?: Q;
  id?: number;
  pole?: V;
  grip?: Grip;
  weight?: number;
  arc?: V;
  curl?: number;
  rollCenter?: number;
  via?: Q;
  throughFront?: boolean;
  elbowPlane?: number;
  // 支撑时只使用前伸动作的上臂，手腕与肘弯平面仍受外部接触约束。
  supportReach?: number;
  // 允许肩带先启动，掌向在腕点进入行程之后再跟进。
  restGrip?: number;
  shoulder?: number;
  orientWeight?: number;
  // 沿双臂前伸的骨长轨迹接近。需要精确握持时在末段交给接触目标。
  extension?: {
    phase: number;
    flex: number;
    converge: number;
    lock: number;
    foreLocal?: Q;
    handLocal?: Q;
  };
  axial?: { back: V; amount: number; deviation: number; from?: number };
};
export type Contacts = Partial<Record<Side, Contact>>;
export const clips = {
  idle: 0,
  reach: 1,
  abduct: 2,
  shrug: 3,
  rotate: 4,
  relax: 5,
  seated: 9,
  sit: 11,
  transition: 12,
  extend: 13,
  bend: 14,
  flex: 15,
  wrist: 16,
  cross: 17,
  inspect: 18,
  bind: 22,
} as const;
export type Clip = keyof typeof clips;
// 外部运动层只传入局部支撑点、躯干姿势与摆臂量。距离用米，角度用度。
export type Support = {
  sit: number;
  height: number;
  lean: number;
  twist: number;
  bank: number;
  offset: V;
  pelvis: number;
  stride: number;
  advance: number;
  feet: Record<Side, { point: V; pitch: number; yaw: number; toe: number }>;
};
export type Settings = {
  support?: Support;
  pose: (typeof clips)[Clip];
  seatHeight: number;
  gaze?: V;
  wrist?: number;
  yaw?: number;
  pitch?: number;
  hand?: Partial<Record<Side, number>>;
  seatFit?: { base: number; lean: number };
  supportOffset?: number;
  t: number;
  ik: boolean;
  correct: boolean;
  turn: number;
  bend: number;
  roll: number;
  shoes: boolean;
  pants: boolean;
  side: string;
};
export type Limb = {
  hand: V;
  q: Q;
  shape: number;
  goal: V;
  bend: number;
  elbow: V;
  pole: V;
};
export function solve(r: Rig, o: Settings, grips: Contacts = {}) {
  r.begin();
  const { pose: p, t, correct } = o;
  const { turn, move, pos, rest, link, delta } = r;
  const phase = Math.cos((t * Math.PI) / 3),
    k = 0.5 + 0.5 * phase;
  // 从垂臂到最高点再收回。保留历史链接在第零秒打开水平外展。
  const angle = p === 2 ? 60 * (1 - Math.cos(((t - 2) * Math.PI) / 3)) : 0;
  const liftRatio = angle / 90;
  const relaxed = step(angle, 0, 88);
  const check = o.wrist ?? (p === 16 ? step(k, 0.13, 0.92) : 0);
  const body = o.support;
  const sit =
    body?.sit ?? (p === 12 ? step(1 - k, 0.055, 0.7) : +[5, 9, 11].includes(p));
  const bend = p === 12 ? Math.sin(sit * Math.PI) : 0;
  const breath =
    0.7 * Math.sin((t * Math.PI) / 3) +
    0.21 * Math.sin((t * Math.PI * 2) / 3 - 0.63) +
    0.09 * Math.sin(t * Math.PI + 0.72);
  const lean =
    body?.lean ?? sit * (p === 5 ? 17 : p === 11 ? 8 : 11) + bend * 27;
  const lift = o.shoes ? 0.022 : 0;
  const hip = rest.Hips.clone();
  const baseZ = p === 12 ? 0.36 : 0;
  const stand = hip.y - (p === 12 || o.shoes ? 0.005 : 0.0027) + lift;
  hip.z = baseZ * (1 - sit) + 0.02 * sit + 0.055 * bend;
  const fit = o.seatFit;
  const offset = fit ? fit.base + fit.lean * (lean - 8) : 0;
  hip.y =
    stand + ((body?.height ?? o.seatHeight) + 0.089 + offset - stand) * sit;
  hip.x += 0.004 * (1 - sit);
  if (body) hip.add(body.offset);
  move("Hips", hip);
  const trunk = (angle: number, k: number) => {
    const q = axis(X, angle);
    if (body)
      q.premultiply(axis(front, body.bank * k)).premultiply(
        axis(up, body.pelvis * (1 - k) + body.twist * k),
      );
    return q;
  };
  turn("Hips", trunk(lean * 0.25, 0));
  turn("Spine", trunk(lean * 0.64 + 0.28 * breath, 0.46));
  turn("Chest", trunk(lean - 0.5 * breath, 1));
  turn(
    "Thorax",
    trunk(lean - 0.5 * breath, 1).multiply(axis(front, 0.8 * (1 - sit))),
  );
  turn(
    "Neck",
    trunk(lean * 0.6 + check * 12, 0.83).multiply(axis(up, o.turn * 0.24)),
  );
  let pitch = lean * 0.45 + (o.pitch ?? 28 * check + (p === 18 ? 12 : 0));
  let yaw = o.turn + (o.yaw ?? 9 * check);
  if (o.gaze) {
    const v = o.gaze.clone().sub(pos("Head"));
    yaw = Math.max(-70, Math.min(70, (Math.atan2(v.x, v.z) * 180) / Math.PI));
    pitch = Math.max(
      -40,
      Math.min(50, (-Math.atan2(v.y, Math.hypot(v.x, v.z)) * 180) / Math.PI),
    );
    turn("Head", axis(up, yaw).multiply(axis(X, pitch)));
  } else turn("Head", axis(X, pitch).multiply(axis(up, yaw)));

  const limbs: Record<string, Limb> = {};
  const extension: Record<string, number> = {};
  const radial: Record<string, number> = {};
  let cost = 0;
  for (const s of [1, -1]) {
    const side = s > 0 ? "L" : "R",
      n = (key: string) => key + side;
    const thigh = n("Thigh"),
      shin = n("Shin"),
      foot = n("Foot");
    const A = pos(thigh),
      B = link(thigh, shin),
      C = link(shin, foot);
    const ankle = new V(
      s *
        (p === 12
          ? 0.174
          : (o.shoes ? 0.116 : 0.101) * (1 - sit) + 0.182 * sit),
      rest[foot].y + lift,
      (p === 12 ? 0.36 : 0.355 * sit) +
        s * (o.shoes || p === 12 ? 0.014 : 0.006 + 0.008 * sit),
    );
    const contact = body?.feet[side as Side];
    if (contact) ankle.copy(contact.point);
    const knee = hinge(
      A,
      ankle,
      B.length(),
      C.length(),
      new V(s * (0.13 + 0.18 * sit), 0, 1),
    );
    const qa = swing(B, knee.clone().sub(A)),
      qb = swing(C, ankle.clone().sub(knee));
    turn(thigh, qa);
    turn(shin, qb);
    turn(n("Knee"), correct ? qa.clone().slerp(qb, 0.5) : qb);
    if (contact) {
      const base = axis(up, contact.yaw);
      turn(foot, base.clone().multiply(axis(X, contact.pitch)));
      turn(n("Toe"), base.multiply(axis(X, contact.toe)));
    } else turn(foot, axis(up, s * (p === 12 ? 11 : 6 + 7 * sit)));
    const cl = n("Clav"),
      arm = n("Upper"),
      fore = n("Fore"),
      hand = n("Hand");
    const liftArm = s > 0 ? check : 0;
    const contactArm = grips[side];
    // 托腿与持竿沿用前伸时的肱骨方向。腕点仍由膝盖、竿柄约束。
    const seatedArm =
      (p === 5 || p === 9 || (sit && contactArm?.id === 2)) && !liftArm;
    const supported = contactArm?.supportReach;
    const guide =
      contactArm?.extension ??
      (seatedArm
        ? {
            phase: contactArm?.id === 2 ? 0.48 : 0.19,
            flex: 0,
            converge: 0,
            lock: 1,
          }
        : undefined);
    const reach =
      supported ??
      guide?.phase ??
      +(p === 1 || (p === 13 && s < 0)) * step(k, 0.04, 0.93);
    extension[side] = guide ? reach : reach + liftArm * 0.53;
    const wristLift = guide ? 0 : liftArm;
    const raise = liftRatio;
    const elevation = 5.8 * raise + 6 * step(angle, 85, 125);
    const open = step(angle, 8, 108);
    const shrug = +(p === 3 && s > 0) * k;
    const rotate = axis(
      front,
      s *
        (elevation +
          shrug * 19 -
          1 +
          breath * 0.45 -
          reach * 2 -
          wristLift * 2),
    ).multiply(
      axis(up, -s * (reach * 8.6 + sit * 4 + wristLift * 6 - 2.4 * open)),
    );
    if (body && s < 0)
      rotate
        .premultiply(axis(up, body.advance * 19))
        .premultiply(axis(front, -body.advance * 9));
    const send = grips[side]?.shoulder ?? 0;
    if (send)
      rotate
        .premultiply(axis(up, -s * send * 11))
        .premultiply(axis(front, s * send * 3));
    turn(cl, delta.Thorax.clone().multiply(rotate));
    const shoulder = pos(arm),
      a = link(arm, fore),
      b = link(fore, hand);
    const manual = o.side === side;
    const alpha =
      (p === 15 ? 128 : p === 14 || p === 4 ? 90 : 12 + s * 2) +
      (manual ? o.bend : 0);
    const forward =
      reach * (60.6 - 0.42 * s) - 5 + (body ? s * body.stride : 0);
    let upper = axis(X, -forward).multiply(
      axis(
        front,
        s * (9 + angle - 9 * step(angle, 0, 30) + 0.4 * breath * (1 - relaxed)),
      ),
    );
    let lower = axis(X, -forward - alpha).multiply(
      axis(
        front,
        s *
          ((o.pants ? 5.75 : 4.85) * (1 - Math.max(reach, relaxed, sit)) -
            1 +
            angle -
            14 * relaxed -
            5 * step(angle, 92, 120)),
      ),
    );
    if (body) {
      upper.premultiply(axis(up, body.twist));
      lower.premultiply(axis(up, body.twist));
    }
    if (angle > 0) {
      // 肱骨向外旋，前臂从肘部微向前，手背顺重力下垂。
      upper.multiply(axis(down, -s * (5 * open + 13 * step(angle, 88, 120))));
      lower.premultiply(axis(up, -s * (7 + s * 0.6) * relaxed));
    }
    // 抬臂随锁骨前送，肘略低于掌。转腕与抬臂分别控制。
    let foreEnd: Q | undefined;
    if (reach) {
      const convergence = 9.15 + 0.38 * s + (guide?.converge ?? 0);
      const slope = 96.7 + 0.36 * s + (guide?.flex ?? 0);
      if (!guide)
        foreEnd = axis(up, -s * convergence).multiply(axis(X, -slope));
      upper = axis(up, -s * reach * 8.3)
        .multiply(upper)
        .multiply(axis(down, s * reach * 4));
      // 在手指越过裤腿之前保留垂臂的侧向余量，之后再让两掌相向。
      const clear = 1 - step(reach, 0.08, 0.39);
      const outward =
        (o.pants ? 4.75 : 3.85) * clear +
        2 * Math.sin(Math.PI * step(reach, 0, 0.32));
      lower = axis(up, -s * reach * convergence)
        .multiply(
          axis(
            X,
            -forward -
              alpha -
              reach * (slope - 55.6 + 0.42 * s - 12 - s * 2) -
              4 * Math.sin(Math.PI * reach),
          ),
        )
        .multiply(axis(front, s * outward));
    }
    if (liftArm && !grips.L?.q) {
      upper.slerp(
        swing(down, new V(0.18 + 0.19 * sit, -0.83 + 0.17 * sit, 0.53)),
        liftArm,
      );
      // 先向前屈肘留出躯干净空，再内收。腕部在局部轴中旋前。
      foreEnd = swing(down, new V(-0.91, 0.149 + 0.36 * sit, 0.39));
      const arc = down.clone().applyQuaternion(lower.slerp(foreEnd, liftArm));
      const clear = Math.sin(Math.PI * liftArm);
      arc.z += 0.68 * clear;
      arc.x += 0.3 * clear;
      lower = swing(down, arc).multiply(axis(down, 76 * liftArm));
    }
    let twist = (p === 4 ? phase * 78 : 14) + (manual ? o.roll : 0);
    let shape = guide ? 0 : liftArm ? 9 : reach ? 10 : angle > 0 ? 11 : 0;
    const pole = new V(s * 0.39, -1, -0.75);
    let elbow = down
      .clone()
      .applyQuaternion(upper)
      .multiplyScalar(a.length())
      .add(shoulder);
    let goal = down
      .clone()
      .applyQuaternion(lower)
      .multiplyScalar(b.length())
      .add(elbow);
    // 在坐姿支撑和道具约束覆盖目标前，保留前伸骨链给出的腕点、肘弯平面。
    const forwardGoal = guide ? goal.clone() : undefined;
    const forwardPole = guide
      ? elbow.clone().sub(shoulder).normalize()
      : undefined;
    let orient: Q | undefined;
    let blend = 0;
    const target = (
      x: number,
      y: number,
      z: number,
      q: Q | undefined,
      id: number,
      w = 1,
    ) => {
      goal.lerp(new V(x, y, z), w);
      orient = q;
      shape = id;
      blend = w;
    };
    const facing = (x: number, y: number, z: number, back: V) =>
      frame(new V(x, y, z), back.multiplyScalar(s)).multiply(
        palm.clone().invert(),
      );
    if (sit > 0 && (!liftArm || body)) {
      const loose = p === 5 && s === 1;
      const at = knee
        .clone()
        .add(
          new V(
            s * 0.006,
            0.116 +
              (o.supportOffset ?? 0) +
              (loose ? 0.0081 : 0.00725) +
              (o.shoes ? 0.009 : 0),
            loose ? -0.128 : -0.106,
          ),
        );
      target(
        at.x,
        at.y,
        at.z,
        facing(
          -s * 0.16,
          loose ? -0.015 : -0.071,
          1,
          new V(s * (loose ? 0.045 : s > 0 ? 0.108 : 0.084), 1, 0.1),
        ),
        5,
        sit * (body && !grips.L?.q ? 1 - step(liftArm, 0, 0.74) : 1),
      );
    }
    if (p === 12) {
      goal.y += 0.185 * bend;
      goal.z += 0.065 * bend;
      goal.x += s * 0.06 * bend;
    }

    if (p === 17 && s < 0)
      target(0.174, 1.275, 0.254, facing(1, 0.14, 0.22, new V(0.2, 0.2, 1)), 0);
    const item = grips[side as "L" | "R"];
    if (item) {
      const w = item.weight ?? 1;
      if (guide && forwardGoal)
        goal.lerp(forwardGoal.lerp(item.at, guide.lock), w);
      else goal.lerp(item.at, w);
      if (item.arc) goal.addScaledVector(item.arc, Math.sin(Math.PI * w));
      if (item.q)
        orient = orient ? orient.slerp(item.q, item.orientWeight ?? w) : item.q;
      if (w > 0.001) shape = item.id ?? 0;
      blend += w * (1 - blend);
      if (item.pole) pole.lerp(item.pole, w);
      if (guide && forwardPole)
        pole.lerp(forwardPole, step(w, 0.38, 1) * (1 - 0.25 * guide.lock));
    }
    if (!o.ik && blend > 0) {
      blend = 0;
      shape = 0;
      orient = undefined;
    }
    if (blend > 0) {
      const start = performance.now();
      const direction = goal.clone().sub(shoulder).normalize();
      const initial = elbow.clone().sub(shoulder);
      initial.addScaledVector(direction, -direction.dot(initial)).normalize();
      if (seatedArm && forwardPole && !item) pole.lerp(forwardPole, 0.42);
      const e = hinge(
        shoulder,
        goal,
        a.length(),
        b.length(),
        initial.lerp(pole, step(blend, 0, 0.25)),
      );
      elbow.copy(e);
      const solved = elbow.clone().sub(shoulder);
      // 将前伸的上臂局部坐标系转到解出的肱骨轴，保留二头肌朝向。
      upper =
        seatedArm || supported !== undefined
          ? swing(down.clone().applyQuaternion(upper), solved).multiply(upper)
          : swing(down, solved);
      const forearm = goal.clone().sub(elbow);
      lower = swing(down, forearm);
      // 前臂的弯曲平面同时决定肱骨内旋和肘窝方向。让袖管随关节屈伸，避免在肘尖拧成两段。
      if (item?.elbowPlane) {
        const local = forearm
          .clone()
          .normalize()
          .applyQuaternion(upper.clone().invert());
        const amount = item.elbowPlane * step(1 + local.y, 0.02, 0.19);
        const turn = Math.atan2(local.x, local.z);
        upper.multiply(new Q().setFromAxisAngle(up, turn * amount));
        const aligned = swing(solved, forearm).multiply(upper);
        lower.slerp(aligned, amount);
        extension[side] =
          supported ?? 0.54 * amount * step(solved.z / a.length(), 0.08, 0.92);
      }
      // 前臂接近竖直向上时改经前方建立旋转基，避开上下反向的奇点。
      if (item?.throughFront) {
        const via = swing(front, forearm).multiply(axis(X, -90));
        lower.slerp(via, step(item.weight ?? 1, 0, 0.27));
      }
      cost += performance.now() - start;
    }
    // 肩胛贴胸廓滑行。前伸时外移，外展时下角向外上旋，收回沿原路径复位。
    const direction = down.clone().applyQuaternion(upper);
    const protract = step(direction.z, 0.02, 0.86);
    const upward =
      p === 2
        ? 0.78 * step(angle, 11, 99) + 0.62 * step(angle, 72, 131)
        : step(s * direction.x, 0.21, 1);
    const blade = axis(up, -s * (11 * protract + 3.5 * reach + 2.5 * upward))
      .multiply(axis(front, s * (13 * upward + 5 * protract + 10 * shrug)))
      .multiply(axis(X, -3 * upward + 1.8 * protract));
    turn(n("Scapula"), delta.Thorax.clone().multiply(blade));
    const qaArm = upper.clone().multiply(swing(a, down));
    turn(arm, qaArm);
    // 掌朝向分解成绕前臂的扭转与腕部摆动，扭转逐段传给尺桡骨。
    const qHand = lower.clone().multiply(axis(down, -s * twist));
    if (angle > 0)
      qHand.premultiply(
        axis(front, -s * (9 * relaxed + 4 * step(angle, 90, 120))),
      );
    if (foreEnd) {
      const desired = reach
        ? facing(-0.126 * s, 0.062, 1, new V(s, 0.066 + s * 0.024, 0.16))
        : facing(-0.93, 0.022, 0.33, new V(-0.03, 1, -0.46));
      const local = foreEnd.invert().multiply(desired);
      if (liftArm) {
        // 用抬起过程中的掌背方向约束旋前，避免从掌心向上的路径绕行。
        const dir = down.clone().applyQuaternion(lower);
        const back = new V(1 - liftArm, liftArm, -0.46 * liftArm);
        qHand.slerp(facing(dir.x, dir.y, dir.z, back), step(liftArm, 0, 0.34));
        qHand.slerp(desired, step(liftArm, 0.8, 1));
      } else qHand.slerp(lower.clone().multiply(local), reach);
    }
    if (item?.via && item.q && o.ik) {
      // 对于大角度旋前动作先到达中间掌向，避免动态起始姿态越过最短弧分界。
      const w = item.orientWeight ?? item.weight ?? 1;
      qHand.slerp(item.via, step(w, 0, 0.58)).slerp(item.q, step(w, 0.34, 1));
    } else if (orient)
      qHand.slerp(
        orient,
        p === 12
          ? step(blend, 0.34, 1)
          : sit
            ? blend
            : (item?.orientWeight ?? blend),
      );
    if (body && liftArm && sit && !item) shape = 9;
    if (item?.axial && o.ik) {
      // 用求解后的前臂和手背法线建立局部基。扣除绑定时第三掌骨的自然倾角。
      const { back, amount, from } = item.axial;
      const base = r.link(hand, n("D31")).normalize();
      const local = back.clone().applyQuaternion(lower.clone().invert());
      const pivot = ((item.rollCenter ?? 0) * Math.PI) / 180;
      const theta = Math.atan2(-local.z, local.x) - pivot;
      const angle = pivot + Math.atan2(Math.sin(theta), Math.cos(theta));
      // 垂臂时手背投影会越过最短弧的分界。按有符号旋前角走同一条路径。
      const spin =
        from === undefined
          ? angle
          : ((from * Math.PI) / 180) * (1 - amount) + angle * amount;
      const neutral = lower
        .clone()
        .multiply(new Q().setFromAxisAngle(up, spin));
      neutral.multiply(
        axis(X, item.axial.deviation * (from === undefined ? 1 : amount)),
      );
      neutral.multiply(
        new Q().slerp(
          swing(base, down),
          0.78 * (from === undefined ? 1 : amount),
        ),
      );
      if (from === undefined) qHand.slerp(neutral, amount);
      else qHand.copy(neutral);
    }
    const rel = lower.clone().invert().multiply(qHand);
    const roll = 2 * Math.atan2(rel.y, rel.w);
    // 按握持任务选择连续的旋前区间，避免翻过半圈时中间扭转骨反向跳变。
    const center = ((item?.rollCenter ?? 0) * Math.PI) / 180;
    const spin =
      center + Math.atan2(Math.sin(roll - center), Math.cos(roll - center));
    const align = r.study
      ? frame(down, X.clone().multiplyScalar(s)).multiply(
          frame(new V(s, 0, 0), up).invert(),
        )
      : swing(b, down);
    // 深屈肘时，前臂的基准旋转也随肘部变化。限制相邻扭转段的夹角，末段和腕骨仍取完整握姿。
    const proximal = body ? spin - Math.max(-2.25, Math.min(2.25, spin)) : 0;
    const rot = (k: number) =>
      lower
        .clone()
        .multiply(
          new Q().setFromAxisAngle(up, proximal + (spin - proximal) * k),
        )
        .multiply(align);
    // 以求解完成的骨骼局部轴微调自由前伸。让扭转骨、腕点和掌向一起绕肘转动。
    const trim = item?.extension;
    if (o.ik && trim?.lock === 0) {
      if (trim.foreLocal) {
        const basis = rot(0).multiply(r.rot[fore]);
        const offset = basis
          .clone()
          .multiply(trim.foreLocal)
          .multiply(basis.invert());
        lower.premultiply(offset);
        qHand.premultiply(offset);
        goal.sub(elbow).applyQuaternion(offset).add(elbow);
      }
      if (trim.handLocal)
        qHand
          .multiply(r.rot[hand])
          .multiply(trim.handLocal)
          .multiply(r.rot[hand].clone().invert());
    }
    // 只按骨段夹角驱动屈肘，旋前和旋后不应让衣袖额外压缩。
    const elbowBend = direction.angleTo(down.clone().applyQuaternion(lower));
    const flex = (elbowBend * 180) / Math.PI;
    radial[side] = p === 22 ? 0 : step(flex, 8, 33) * (1 - step(flex, 44, 83));
    turn(fore, rot(0));
    turn(n("Elbow"), correct ? qaArm.clone().slerp(rot(0), 0.5) : rot(0));
    const assist = n("Elbow");
    if (r.bones[assist]) {
      r.bones[assist].position.copy(r.local[assist]);
      r.bones[assist].scale.setScalar(1);
      if (correct && (seatedArm || item?.elbowPlane)) {
        const inner = down
          .clone()
          .applyQuaternion(lower)
          .sub(direction)
          .normalize();
        const amount = step(flex, 30, 96) * (item?.elbowPlane ?? 1);
        // 肘尖沿用两段的角平分姿态。只移动内襞中心，保留绑定截面与袖片弯曲键。
        move(assist, elbow.clone().addScaledVector(inner, 0.009 * amount));
      }
    }
    for (let i = 1; i <= 3; i++) turn(n("Roll" + i), rot(correct ? i / 3 : 0));
    const h = r.study ? qHand.clone().multiply(align) : qHand;
    turn(hand, h);
    shape = o.hand?.[side] ?? shape;
    fingers(
      r,
      side,
      h,
      shape,
      item?.curl ??
        (body && !item && sit && !liftArm
          ? sit
          : p === 12
            ? step(sit, 0.28, 0.91)
            : angle > 0
              ? relaxed
              : liftArm || reach || 1),
      o.ik && o.hand?.[side] === undefined ? item?.grip : undefined,
      item?.restGrip,
    );
    limbs[side] = {
      hand: pos(hand),
      q: qHand,
      shape,
      goal,
      bend: elbowBend,
      elbow: pos(fore),
      pole,
    };
  }
  if (p === 22) {
    for (const [name, b] of Object.entries(r.bones)) {
      b.position.copy(r.local[name]);
      turn(name, new Q());
    }
  }
  return {
    limbs,
    hip,
    sit,
    breath,
    cost,
    check,
    reach: extension,
    radial,
    angle,
    raise: step(angle, 45, 90) - step(angle, 90, 120),
    low: step(angle, 0, 45) - step(angle, 45, 90),
    high: step(angle, 90, 120),
  };
}
