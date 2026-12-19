import * as T from "three";
import {
  Q,
  V,
  up,
  X,
  down,
  front,
  palm,
  frame,
  axis,
  rad,
} from "../../character-core/rig";
import { poses } from "../../life/poses";
import { pole } from "../../rod/physics";
export type Goal = { at: V; q: Q; id: number };
export type Grips = { R?: Goal; L?: Goal };
export const stroke = (p: number, t: number) =>
  (1 + (p === 8 ? -1 : 1) * Math.cos((t * Math.PI) / 3)) * 0.5;
// 右手物件在指骨坐标中镜像一次。关节目标由物件空间反算，不依赖相机朝向。
function right(a: V, z: V) {
  return frame(a, z.negate()).multiply(palm.clone().invert());
}
export function objectPose(kind: keyof typeof poses, center: V, q: Q) {
  const a = poses[kind];
  const rot = q
    .clone()
    .multiply(
      new Q().setFromEuler(
        new T.Euler(a[4] * rad, a[3] * rad, a[5] * rad, "YXZ"),
      ),
    );
  return {
    at: new V()
      .fromArray(a)
      .multiplyScalar(0.001)
      .applyQuaternion(q)
      .add(center),
    q: right(
      new V(0, 0, -1).applyQuaternion(rot),
      X.clone().applyQuaternion(rot),
    ),
    id: kind === "cup" ? 6 : 7,
  };
}
export function targets(p: number, t: number, corner?: V): Grips {
  const k = 0.5 + 0.5 * Math.cos((t * Math.PI) / 3);
  if (p === 24)
    return {
      R: objectPose("pot", new V(-0.1, 1.04 + 0.125 * k, 0.356), axis(up, 180)),
    };
  if (p === 19) {
    const turn = axis(up, 207);
    return {
      R: objectPose("cup", new V(-0.015, 1.155 + 0.165 * k, 0.354), turn),
    };
  }
  if (p === 20)
    return {
      R: objectPose(
        "next",
        corner ?? new V(-0.165, 1.14, 0.335),
        axis(up, 180).multiply(axis(front, 12)),
      ),
    };
  if (p === 21) {
    const u = axis(up, 160).multiply(axis(X, -17));
    const rot = new Q().setFromEuler(
      new T.Euler(173.796 * rad, 9.106 * rad, 25.3 * rad, "ZYX"),
    );
    const reflect = (v: V) =>
      v
        .applyQuaternion(rot)
        .multiply(new V(-1, 1, 1))
        .applyQuaternion(u);
    return {
      R: {
        at: new V(0.07772, -0.10161, -0.02537)
          .applyQuaternion(u)
          .add(new V(-0.066, 1.413, 0.358)),
        q: right(reflect(X.clone()), reflect(front.clone())),
        id: 8,
      },
    };
  }
  if (p === 18)
    return {
      L: {
        at: new V(0.194, 1.31, 0.345),
        q: frame(new V(-0.36, 0.66, 0.86), new V(1, 0.21, 0.12)).multiply(
          palm.clone().invert(),
        ),
        id: 4,
      },
    };
  if (p < 7 || p > 10) return {};
  const dual = p === 8 || p === 10,
    pull = stroke(p, t);
  const world = dual
    ? new V(0.963 + 0.012 * pull, 0.234 - 0.033 * pull, 0.131 - 0.033 * pull)
    : p === 7
      ? new V(-0.125, -0.24, 0.98)
      : new V(0.24, 0.48 + 0.065 * k, 1);
  world.normalize();
  const grip = dual
    ? new V(-0.257 - 0.028 * pull, 1.215 + 0.025 * pull, 0.298 - 0.005 * pull)
    : p === 7
      ? new V(-0.256, 0.917, 0.106)
      : new V(-0.156, 0.811 + 0.012 * k, 0.514);
  const q = frame(world, dual ? new V(0.25, -0.89, -0.38) : X).multiply(
    frame(rodLocal(p), X).invert(),
  );
  const R = {
    at: grip.clone().sub(offset(p).applyQuaternion(q)),
    q,
    id: p === 9 ? 2 : 1,
  };
  if (!dual) return { R };
  const left = frame(
    world,
    new V(0.26, -0.865, -0.424 - 0.085 * pull),
  ).multiply(frame(new V(0.54, -0.66, 1), X).invert());
  const at = grip
    .clone()
    .addScaledVector(world, 1.002 - pole.grip + 0.072 * pull)
    .sub(pinch().applyQuaternion(left));
  return { R, L: { at, q: left, id: 4 } };
}
export const offset = (p: number) =>
  p !== 9 ? new V(0.048392, -0.081228, 0) : new V(0.048091, -0.07733, 0);
export const rodLocal = (p: number) =>
  (p !== 9
    ? new V(0.06251, -0.64319, 1)
    : new V(0.1077, -1.19224, 1)
  ).normalize();
export const pinch = () => new V(-0.069, -0.095, 0.034);
