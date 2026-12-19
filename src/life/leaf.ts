import * as T from "three";
import type { pages } from "./paper";
import { release } from "../characters/game/timing";
const Z = new T.Vector3(0, 0, 1),
  X = new T.Vector3(1, 0, 0);
const ease = T.MathUtils.smoothstep;
// 纯采样，不推进页码。拖动时间轴时也从同一张书页的几何差分恢复夹点与放手速度。
export function leafMotion(paper: ReturnType<typeof pages>, book: T.Group) {
  const point = new T.Vector3(),
    turn = new T.Quaternion(),
    q = new T.Quaternion(),
    pin = new T.Vector3(),
    vel = new T.Vector3(),
    spin = new T.Quaternion();
  let cached = 0;
  function at(from: number, dir: number, u: number) {
    if (!u) paper.atRest(dir);
    else paper.turn(from, dir, u, true);
    const { corner, tangent, normal } = paper.contact;
    point
      .copy(corner)
      .addScaledVector(
        normal,
        dir === 1 ? -0.00015 : 0.00057 + 0.00014 * ease(u, 0.22, 0.54),
      );
    const angle = Math.atan2(tangent.y, tangent.x);
    book.getWorldQuaternion(turn);
    turn.multiply(q.setFromAxisAngle(Z, 0.9 * Math.tanh(angle * 0.86)));
    turn.multiply(
      q.setFromAxisAngle(
        X,
        0.58 * Math.asin(T.MathUtils.clamp(normal.z, -1, 1)),
      ),
    );
  }
  function sample(kind: "next" | "prev", t: number, from: number) {
    const dir = kind === "next" ? 1 : -1;
    const u = ease(t - 1, 0, 1),
      gate = release[kind];
    if (u <= gate) at(from, dir, u);
    else {
      if (cached !== dir) {
        at(from, dir, gate - 0.001);
        vel.copy(point);
        at(from, dir, gate);
        vel.subVectors(point, vel).multiplyScalar(1000);
        pin.copy(point);
        spin.copy(turn);
        cached = dir;
      }
      paper.turn(from, dir, u, true);
      const du = u - gate;
      point.copy(pin).addScaledVector(vel, du * Math.exp(-6 * du));
      point.z += 0.048 * ease(du, 0, 0.23);
      turn.copy(spin);
    }
    return { point, turn, free: ease(u, gate, 1) };
  }
  return { sample };
}
