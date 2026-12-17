import * as T from "three";
import type { Hold } from "../phone/hold";
import type { Kit } from "../rendering/palette";
import { journal } from "../objects/journal";
import { tea } from "../objects/tea";
import { pages } from "./paper";
import { brew, sipAngle } from "./brew";
import { controls, type Dial } from "./radio";
import { poses } from "./poses";
const V = T.Vector3,
  Q = T.Quaternion,
  M = T.Matrix4,
  rad = Math.PI / 180;
export type Task = "cup" | "pot" | "next" | "prev" | Dial;
export const isDial = (id: Task): id is Dial =>
  id === "power" || id === "volume" || id === "tune";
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
export function motion(h: Hold, p: Props) {
  const { cup, pot, root, book, paper, radio, drink } = p,
    arm = h.hand;
  const home = { cup: cup.position.clone(), pot: pot.position.clone() };
  const rest = { cup: cup.quaternion.clone(), pot: pot.quaternion.clone() };
  const mount = new T.Group();
  mount.name = "worldGrip";
  mount.scale.set(-1000, 1000, 1000);
  arm.wrist.add(mount);
  const point = new V(),
    turn = new Q(),
    wrist = new V(),
    target = new V(),
    elbow = new V(),
    shoulder = new V();
  const frame = new M(),
    local = new M(),
    rot = new Q(),
    e = new T.Euler(),
    q = new Q(),
    tmp = new V();
  const thumb = Object.values(poses).map((a) => a.slice(22));
  const ids = Object.keys(poses) as (keyof typeof poses)[];
  const finger = [0, 0, 0];
  const out = new V();
  function fingers(kind: keyof typeof poses, k: number) {
    const a = poses[kind];
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 3; j++)
        finger[j] = T.MathUtils.lerp(
          [19, 40, 54][j] + 5 * i,
          a[6 + i * 3 + j],
          k,
        );
      arm.fingerPose(i, finger, T.MathUtils.lerp((i - 1.5) * 5, a[18 + i], k));
    }
    arm.thumbPose(neutral, thumb[ids.indexOf(kind)], k);
  }
  // 将物件局部腕位及掌骨基向量映射到世界，再消去右臂镜像。肩随上身前探，肘朝外。
  function hand(
    kind: keyof typeof poses,
    reaching: number,
    eye: T.Vector3,
    heading: number,
  ) {
    const a = poses[kind],
      radio = kind === "radio",
      paper = kind === "paper";
    const k = smooth(reaching),
      retreat = 1 - k;
    wrist.fromArray(a).multiplyScalar(0.001).applyQuaternion(turn).add(point);
    local
      .makeRotationFromEuler(e.set(a[4] * rad, a[3] * rad, a[5] * rad, "YXZ"))
      .multiply(basis);
    local
      .premultiply(frame.makeRotationFromQuaternion(turn))
      .premultiply(reflection);
    rot.setFromRotationMatrix(local);
    const yaw = q.setFromAxisAngle(yAxis, heading);
    tmp.set(0.31, -0.297, -0.06).applyQuaternion(yaw).add(eye);
    const far = smooth(retreat * 1.45);
    wrist.lerp(tmp, far);
    tmp
      .set(
        radio ? 0 : paper ? 0 : 0.065,
        radio ? 0.055 * smooth(retreat * 20) : 0.055,
        radio ? 0.124 : paper ? 0.085 : 0.03,
      )
      .applyQuaternion(yaw);
    // 把手末段沿柄的外法线靠近，避开指腹扫过细小的弧形瓷耳。
    if (!radio && !paper)
      tmp.lerp(
        target.set(0.089, 0.002, -0.009).applyQuaternion(turn),
        1 - smooth(retreat * 25),
      );
    wrist.addScaledVector(tmp, Math.sin(Math.PI * Math.sqrt(retreat)));
    const reach = 1 - smooth((retreat - (radio ? 0.047 : 0)) * 2.3);
    fingers(kind, reach);
    // 由前臂引导方向选取肘平面，双骨链仍由统一解析解算器驱动。
    elbow
      .set(radio ? -0.06 : 0.51, radio ? 0.42 : paper ? 0.25 : 0.09, 1)
      .applyQuaternion(yaw)
      .setLength(0.25);
    elbow.add(wrist);
    shoulder.set(0.19, -0.18, 0.06).applyQuaternion(yaw).add(eye).sub(elbow);
    // 俯身越过书脊或探向另一侧旋钮时，肩保持在肘后，避免上臂折回视野。
    if (paper || radio) {
      tmp.set(0, 0, 1).applyQuaternion(yaw);
      shoulder.addScaledVector(tmp, Math.max(0, 0.145 - shoulder.dot(tmp)));
    }
    if (shoulder.lengthSq() < 0.00001) shoulder.set(0, 0.16, 0.21);
    shoulder.setLength(0.298).add(elbow);
    arm.root.position.copy(shoulder).add(tmp.set(-0.183, 0.163, -0.035));
    target.subVectors(wrist, arm.root.position).multiplyScalar(1000);
    target.x *= -1;
    elbow.sub(shoulder);
    elbow.x *= -1;
    arm.place(target, rot, true, elbow);
    arm.root.updateWorldMatrix(true, true);
  }
  function transfer(id: "cup" | "pot", take: boolean) {
    const o = p[id],
      holder = take ? mount : root;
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
  function pose(
    id: Task,
    t: number,
    eye: T.Vector3,
    heading: number,
    sip = 0,
    from = 0,
    dialAngle = 0,
  ) {
    const reach = Math.min(t, 1),
      lift = smooth(t - 1);
    let tilt = 0;
    if (id === "cup") {
      const yaw = q.setFromAxisAngle(yAxis, heading);
      const sipT = smooth(sip);
      tilt = sipT ? sipT * sipAngle(drink.state.cup) : 0;
      const dest = tmp.set(0.055, -0.177, -0.319).applyQuaternion(yaw).add(eye);
      point.copy(home.cup).lerp(dest, lift);
      point.y += 0.078 * Math.sin(Math.PI * lift);
      turn.copy(rest.cup).slerp(yaw, lift);
      if (sipT) {
        const mouth = tmp.set(0, -0.081, -0.048).applyQuaternion(yaw).add(eye);
        turn.multiply(rot.setFromAxisAngle(xAxis, tilt));
        mouth.sub(out.set(0, 0.072, 0.045).applyQuaternion(turn));
        point.lerp(mouth, sipT);
      }
      turn.multiply(rot.setFromAxisAngle(yAxis, -0.28));
      hand("cup", reach, eye, heading);
    } else if (id === "pot") {
      const tip = smooth(t - 2);
      turn.copy(rest.pot).multiply(rot.setFromAxisAngle(zAxis, 0.98 * tip));
      const top = tmp
        .copy(home.cup)
        .add(out.set(0.021, 0.177, 0.001))
        .sub(out.copy(lip).applyQuaternion(turn));
      point.copy(home.pot).lerp(top, lift);
      point.y += 0.076 * Math.sin(Math.PI * lift);
      hand("pot", reach, eye, heading);
      out.copy(lip).applyQuaternion(turn).add(point);
    } else if (isDial(id)) {
      const knob = radio[id];
      knob.getWorldPosition(point);
      radio.body.getWorldQuaternion(turn);
      turn.multiply(rot.setFromAxisAngle(zAxis, dialAngle));
      if (id === "power")
        point.add(tmp.set(-0.022, 0.034, 0.02865).applyQuaternion(turn));
      hand("radio", reach, eye, heading);
    } else {
      const dir = id === "next" ? 1 : -1;
      point.copy(t <= 1 ? paper.atRest(dir) : paper.turn(from, dir, lift));
      point.y += 0.0003;
      point.z += 0.0006;
      book.getWorldQuaternion(turn);
      hand("paper", reach, eye, heading);
    }
    return tilt;
  }
  return { pose, transfer, home, rest, out, mount, point, wrist, arm };
}
