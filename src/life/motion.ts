import * as T from "three";
import { anchor } from "../body/frame";
import type { Hold } from "../phone/hold";
import type { Kit } from "../rendering/palette";
import { journal } from "../objects/journal";
import { tea } from "../objects/tea";
import { pages } from "./paper";
import { brew, sipAngle, pourAngle } from "./brew";
import { controls, type Dial } from "./radio";
import { journalShift, teaSeat } from "./layout";
import { leafMotion } from "./leaf";
import { seconds, release } from "../characters/game/timing";
import { posture } from "./posture";
import { poses as current, r1Poses } from "./poses";
const V = T.Vector3,
  Q = T.Quaternion,
  M = T.Matrix4,
  rad = Math.PI / 180;
export type Task = "cup" | "pot" | "next" | "prev" | Dial;
export const isDial = (id: Task): id is Dial =>
  id === "power" || id === "volume" || id === "tune";
export const reachTime = (id: Task) =>
  id === "pot" ? 1.18 : id === "cup" ? 0.97 : 0.86;
export const returnTime = (id: Task) =>
  id === "pot" ? 1.08 : id === "cup" ? 0.89 : 0.77;
export const smooth = (t: number) => T.MathUtils.smoothstep(t, 0, 1);
export function props(root: T.Object3D, k: Kit, body: T.Object3D) {
  const set = tea(root, k),
    book = journal(root, k);
  return {
    root,
    ...set,
    ...book,
    paper: pages(book),
    drink: brew(root, set.cup),
    radio: controls(body, k),
  };
}
export type Props = ReturnType<typeof props>;
const reflection = new M().makeScale(-1, 1, 1);
const basis = new M().set(0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1);
const neutral = [7, 6, 8, 6, 0, 0, 8, -5, 1];
const yAxis = new V(0, 1, 0),
  xAxis = new V(1, 0, 0),
  zAxis = new V(0, 0, 1);
const lip = new V(-0.12, 0.122, 0);
export interface ReachDriver {
  wrist: T.Bone;
  hold: () => T.Vector3;
  reach: (
    kind: keyof typeof current,
    point: T.Vector3,
    turn: T.Quaternion,
    progress: number,
    free: number,
    body: ReturnType<typeof posture>,
    time: number,
    reading: boolean,
    done: boolean,
    continued?: boolean,
  ) => T.Vector3;
}
export function motion<H extends Hold | undefined>(
  h: H,
  p: Props,
  driver?: ReachDriver,
) {
  const { cup, pot, root, book, paper, radio, drink } = p,
    arm = h?.hand;
  const home = { cup: cup.position.clone(), pot: pot.position.clone() };
  const rest = { cup: cup.quaternion.clone(), pot: pot.quaternion.clone() };
  const homeYaw = cup.rotation.y;
  const mount = new T.Group();
  mount.name = "worldGrip";
  if (driver) driver.wrist.add(mount);
  else {
    mount.scale.set(-1000, 1000, 1000);
    arm!.wrist.add(mount);
  }
  const parents = { cup: cup.parent!, pot: pot.parent! };
  let contextTime = 0,
    readingNow = false,
    finished = false,
    continued = false;
  function transfer(id: "cup" | "pot", take: boolean) {
    const o = p[id];
    if (take) {
      parents[id] = o.parent!;
      home[id].copy(o.position);
      rest[id].copy(o.quaternion);
    }
    const holder = take ? mount : parents[id];
    o.updateWorldMatrix(true, false);
    const prior = o.matrixWorld.clone();
    holder.attach(o);
    if (!take) {
      o.position.copy(home[id]);
      o.quaternion.copy(rest[id]);
      o.scale.setScalar(1);
    }
    o.updateWorldMatrix(true, false);
    return Math.max(
      ...prior.elements.map((x, i) => Math.abs(x - o.matrixWorld.elements[i])),
    );
  }
  const body = posture(),
    point = new V(),
    wrist = new V(),
    out = new V(),
    target = new V(),
    guide = new V();
  const turn = new Q(),
    rot = new Q(),
    restRot = new Q(),
    tmp = new V(),
    q = new Q(),
    e = new T.Euler();
  const frame = new M(),
    local = new M(),
    approach = new V(),
    contact = new V();
  const finger = [0, 0, 0];
  let prior = false,
    poses = current;
  type Grasp = keyof typeof current;
  const thumbSet = (poses: typeof current) =>
    Object.fromEntries(
      Object.entries(poses).map(([key, a]) => [key, a.slice(22)]),
    ) as Record<Grasp, number[]>;
  const now = thumbSet(current),
    before = thumbSet(r1Poses);
  let closure = 0;
  const open = [12, 30, 42],
    relaxed = [22, 49, 60];
  // 各握法的四指开始收拢、拇指对掌时刻。壶柄先穿指再扣住，杯耳留出后两指。
  const timing: Record<Grasp, [number, number]> = {
    cup: [0.65, 0.61],
    pot: [0.856, 0.56],
    radio: [0.39, 0.47],
    next: [0.64, 0.56],
    prev: [0.64, 0.56],
  };
  const ends = [0.993, 0.97, 0.95, 0.95];
  function fingers(kind: Grasp, t: number) {
    const pose = poses[kind],
      [curl, thumb] = timing[kind];
    const ready = smooth(t / 0.52);
    closure = smooth((t - 0.78) / 0.22);
    for (let i = 0; i < 4; i++) {
      const free = kind === "cup" && i >= 2;
      const start = free ? 0.5 : curl;
      const end = kind === "pot" && i < 3 ? 1 : free ? 0.93 : ends[i];
      const amount = smooth((t - start) / (end - start));
      for (let j = 0; j < 3; j++) {
        const rest = relaxed[j] + i * 6;
        const spread = open[j] + i * 7;
        finger[j] = T.MathUtils.lerp(
          T.MathUtils.lerp(rest, spread, ready),
          pose[6 + 3 * i + j],
          amount,
        );
      }
      arm!.fingerPose(
        i,
        finger,
        T.MathUtils.lerp((i - 1.5) * (2 + 3 * ready), pose[18 + i], amount),
      );
    }
    arm!.thumbPose(
      neutral,
      (prior ? before : now)[kind],
      smooth((t - thumb) / (1 - thumb)),
    );
  }
  // 绑定 +X 沿指尖，+Z 朝手背，右臂的镜像只在世界与骨骼交界处消去一次。
  function orientation(a: number[], turn: T.Quaternion, result: T.Quaternion) {
    local
      .makeRotationFromEuler(e.set(a[4] * rad, a[3] * rad, a[5] * rad, "YXZ"))
      .multiply(basis);
    local
      .premultiply(frame.makeRotationFromQuaternion(turn))
      .premultiply(reflection);
    result.setFromRotationMatrix(local);
  }
  const relax = [0, 0, 0, 14, -2, 32];
  const coast = new V(),
    coasting = [0, 0, 0, 24, 17, 61],
    rotRest = new Q();
  function hand(kind: Grasp, t: number, free = 0) {
    if (driver) {
      wrist.copy(
        driver.reach(
          kind,
          point,
          turn,
          t,
          free,
          body,
          contextTime,
          readingNow,
          finished,
          continued,
        ),
      );
      return;
    }
    const a = poses[kind];
    wrist.fromArray(a).multiplyScalar(0.001).applyQuaternion(turn).add(point);
    orientation(a, turn, rot);
    orientation(relax, body.yaw, restRot);
    // 先送腕再转掌，末段按局部接近向量作短行程，指腹最后合拢。
    const k = smooth(t / (kind === "pot" ? 0.85 : 0.89)),
      close = smooth((t - 0.68) / 0.32);
    wrist.lerp(body.relaxed, 1 - k);
    wrist.addScaledVector(approach, (1 - close) * k);
    // 壶柄开口窄，掌根先绕到外侧，指尖越过外弧后才从远侧扣入。
    if (kind === "pot")
      wrist.z += 0.054 * Math.sin(Math.PI * smooth((t - 0.45) / 0.455));
    wrist.y += (kind === "pot" ? 0.107 : 0.08) * Math.sin(Math.PI * k);
    rot.slerp(restRot, 1 - smooth((t - 0.08) / 0.72));
    if (free) {
      rotRest.copy(restRot);
      wrist.lerp(coast, free);
      orientation(coasting, body.yaw, restRot);
      restRot.slerp(rotRest, 1 - smooth(t));
      rot.slerp(restRot, free);
    }
    fingers(kind, t * (1 - free));
    anchor(arm!, body.shoulder, true);
    target.subVectors(wrist, arm!.root.position).multiplyScalar(1000);
    target.x *= -1;
    guide.copy(body.pole);
    guide.x *= -1;
    arm!.place(target, rot, true, guide, true);
    h!.clothFit?.update(prior ? "r1" : "corrected");
    arm!.root.updateWorldMatrix(true, true);
  }
  function begin(
    id: Task,
    origin: T.Vector3,
    view: T.Quaternion,
    seated: boolean,
    r1 = false,
  ) {
    table = !!driver && seated && !r1 && (id === "next" || id === "prev");
    prior = r1;
    poses = prior ? r1Poses : current;
    arm?.resetPlane();
    const ok = body.begin(id, origin, view, seated, radio.body, r1);
    if (driver && ok && id === "cup") body.hold.copy(driver.hold());
    // 站位可绕到桌侧。用实际骨长试算握持端点，拒绝够不到的物件，避免在空中挂接。
    if (driver && ok && !seated && !isDial(id)) {
      const saved = origin.clone(),
        rotation = view.clone();
      pose(id, 1, 0, paper.spread);
      const miss = driver.wrist.getWorldPosition(contact).distanceTo(wrist);
      origin.copy(saved);
      view.copy(rotation);
      if (miss > 0.002) return false;
    }
    return ok;
  }
  const edgeRot = new Q(),
    pinch = new V(),
    velocity = new V();
  function pageGrip(from: number, dir: number, t: number) {
    // 纸面在松开后继续落下。接触区的局部方向由两条差分切线决定。
    if (t === 0) paper.atRest(dir);
    else paper.turn(from, dir, t);
    const { normal, tangent, corner } = paper.contact;
    point.copy(corner);
    const roll = Math.atan2(tangent.y, tangent.x);
    const edge = Math.atan2(normal.z, Math.hypot(normal.y, normal.x));
    book.getWorldQuaternion(turn);
    turn.multiply(
      edgeRot.setFromAxisAngle(zAxis, Math.tanh(roll * 0.86) * 0.854),
    );
    turn.multiply(edgeRot.setFromAxisAngle(xAxis, edge * 0.52));
    point.addScaledVector(normal, -0.000035);
  }
  const leaf = leafMotion(paper, book);
  let table = false;
  const releaseAt = (id: Task) =>
    table && (id === "next" || id === "prev")
      ? release[id]
      : id === "prev"
        ? 0.417
        : 0.27;
  const releaseRotation = new Q();
  let cachedDir = 0;
  function pose(
    id: Task,
    t: number,
    sip = 0,
    from = 0,
    dialAngle = 0,
    done = false,
    reading = false,
    repeat = false,
  ) {
    continued = repeat;
    contextTime = t;
    readingNow = reading;
    finished = done;
    body.update(t, sip, reading, done);
    const letGo = releaseAt(id);
    const reach = Math.min(t, 1),
      lift = smooth(t - 1);
    let tilt = 0;
    if (id === "cup") {
      const s = smooth(sip);
      tilt = s ? s * sipAngle(drink.state.cup) : 0;
      point
        .copy(home.cup)
        .lerp(
          tmp
            .set(
              prior ? 0.02 : 0.04,
              prior ? -0.19 : -0.193,
              prior ? -0.304 : -0.327,
            )
            .add(body.hold),
          lift,
        );
      point.y += (prior ? 0.06 : 0.036) * Math.sin(Math.PI * lift);
      const yaw = prior
        ? lift * (0.82 + 0.31 * s)
        : T.MathUtils.lerp(homeYaw, 0.71 + 0.35 * s, lift);
      drink.liquid.rotation.y = -yaw;
      turn.setFromAxisAngle(yAxis, yaw);
      if (s) {
        turn.premultiply(q.setFromAxisAngle(xAxis, tilt));
        const mouth = tmp.set(0, -0.081, -0.048).add(body.hold);
        mouth.sub(out.set(0, 0.072, 0.045).applyAxisAngle(xAxis, tilt));
        point.lerp(mouth, s);
      }
      turn.multiply(q.setFromAxisAngle(yAxis, -0.28));
      approach.set(0.082, 0.022, 0.016).applyQuaternion(turn);
      hand("cup", reach);
    } else if (id === "pot") {
      const tip = smooth(t - 2);
      if (prior)
        turn.copy(rest.pot).multiply(q.setFromAxisAngle(zAxis, 0.98 * tip));
      else {
        // 提起先转向杯沿，随后前臂旋转与壶身侧倾配合。水少时再加深向壶嘴的倾斜。
        const angle = pourAngle(drink.state.pot) * tip;
        turn
          .setFromAxisAngle(
            yAxis,
            T.MathUtils.lerp(teaSeat.pot.yaw, -0.52, lift) + 0.08 * tip,
          )
          .multiply(q.setFromAxisAngle(zAxis, angle))
          .multiply(
            q.setFromAxisAngle(xAxis, 0.405 * Math.min(1, angle / 0.72)),
          );
      }
      const top = tmp
        .copy(home.cup)
        .add(out.set(0.021, prior ? 0.177 : 0.184 - 0.042 * tip, 0.001))
        .sub(out.copy(lip).applyQuaternion(turn));
      point.copy(home.pot).lerp(top, lift);
      point.y += (prior ? 0.067 : 0.05) * Math.sin(Math.PI * lift);
      approach.set(0.092, 0.046, -0.012).applyQuaternion(turn);
      hand("pot", reach);
      out.copy(lip).applyQuaternion(turn).add(point);
    } else if (isDial(id)) {
      radio[id].getWorldPosition(point);
      radio.body.getWorldQuaternion(turn);
      turn.multiply(q.setFromAxisAngle(zAxis, dialAngle));
      if (id === "power")
        point.add(tmp.set(-0.022, 0.034, 0.02865).applyQuaternion(turn));
      approach.set(0, 0, 0.126).applyQuaternion(body.yaw);
      hand("radio", reach);
    } else if (table) {
      const target = leaf.sample(id, done ? 0 : t, from);
      point.copy(target.point);
      turn.copy(target.turn);
      hand(id, reach, done ? 1 : target.free);
    } else {
      const dir = id === "next" ? 1 : -1;
      const u = done ? 1 : lift;
      const released = smooth((u - letGo) / (1 - letGo));
      if (!done) {
        if (u <= letGo) pageGrip(from, dir, u);
        else {
          if (cachedDir !== dir) {
            // 用松开瞬间的页角速度延续指尖轨迹，避免纸动而手突然停住。
            pageGrip(from, dir, letGo - 0.01);
            velocity.copy(point);
            pageGrip(from, dir, letGo);
            velocity.subVectors(point, velocity).multiplyScalar(100);
            pinch.copy(point);
            releaseRotation.copy(turn);
            cachedDir = dir;
          }
          turn.copy(releaseRotation);
          paper.turn(from, dir, u);
          point
            .copy(pinch)
            .addScaledVector(
              velocity,
              (u - letGo) * Math.exp(-9 * (u - letGo)),
            );
          // 松手后向近侧撤出页边，给继续弯折的纸张留出空间。
          point.z += 0.046 * smooth((u - letGo) / 0.13);
        }
      }
      approach.set(0.009, 0.023, 0.088);
      coast.set(1.97 - dir * 0.087, 0.914, 0.735 + (prior ? 0 : journalShift));
      if (done) coast.lerp(body.relaxed, 1 - smooth(t));
      hand(id, reach, released);
    }
    return tilt;
  }
  const metrics = () => ({
    ...arm?.report,
    closure,
    goal: wrist.toArray(),
    error: (driver?.wrist ?? arm!.wrist)
      .getWorldPosition(contact)
      .distanceTo(wrist),
    pole: body.pole.toArray(),
  });
  return {
    pose,
    transfer,
    begin,
    home,
    rest,
    out,
    mount,
    point,
    wrist,
    arm: arm as H extends Hold ? Hold["hand"] : undefined,
    body,
    turn,
    metrics,
    releaseAt,
    approachTime: (id: Task) => (table ? seconds.approach : reachTime(id)),
  };
}
