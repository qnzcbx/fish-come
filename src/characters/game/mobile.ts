import * as T from "three";
import type { Character, Contact } from "../../character-core";
import { palm, rad, X, front, up, frame } from "../../character-core/rig";
import type { Tap } from "../../phone/hold";
import { face, height, width, type Phone } from "../../phone/model";
import { W, H } from "../../phone/display";
import { ease } from "./locomotion";
const V = T.Vector3,
  Q = T.Quaternion;
export type Press = { tap: Tap; t: number };
// 先在机身局部坐标保存掌根和握姿，再用腕骨的真实变换驱动唯一一台手机。
const offset = new V(0.07772, -0.10161, -0.02537);
const grip = new Q().setFromEuler(
  new T.Euler(173.796 * rad, 9.106 * rad, 25.3 * rad, "ZYX"),
);
const reflect = (v: T.Vector3) =>
  v.applyQuaternion(grip).multiply(new V(-1, 1, 1));
const hand = frame(
  reflect(X.clone()),
  reflect(front.clone()).negate(),
).multiply(palm.clone().invert());
const point = new Q()
  .setFromEuler(new T.Euler(0, 19 * rad, 36 * rad, "ZYX"))
  .multiply(palm.clone().invert());
const ready = frame(
  new V(-0.42, 0.46, 0.76),
  new V(0.83, 0.48, -0.13),
).multiply(palm.clone().invert());
// 按倒角机身拟合四指包覆与拇指对掌，保留中指和无名指的长度差。
const holding = {
  curl: [
    [9.44, 13, 82.79, 4.75],
    [-4.5, 50.85, 130.32, -0.65],
    [-4.12, 48.92, 126.8, -3.91],
    [-12, 70.57, 143.71, -1.05],
  ],
  thumb: [-0.02, 0.79, -10.2, -2.87, 6, -1.14, 3.71, -9.84, -0.77],
};
const finger = {
  curl: [
    [27, 43, 57, -4],
    [74, 149, 198, -3],
    [72, 145, 196, -3],
    [70, 145, 199, -3],
  ],
  thumb: [-1.42, 8.26, 4.43, 18.81, -9.29, 3.55, 20.1, -20.02, 5.06],
};
export function mobile(actor: Character, device: Phone) {
  const socket = new T.Group();
  socket.name = "phoneGripSocket";
  const bone = actor.bones.HandR;
  socket.quaternion
    .copy(actor.rig.rot.HandR)
    .invert()
    .multiply(hand.clone().invert());
  socket.position.copy(offset).negate().applyQuaternion(socket.quaternion);
  actor.attachAccessory("phone", "HandR", socket);
  const tip = new V(),
    target = new V(),
    end = new V(),
    rot = new Q(),
    center = new V();
  const skin = actor.meshes.find((m) => m.name === "Arms")!;
  let pad = 0;
  // 从食指末节蒙皮选取靠近屏幕的一点。缓存相对腕点的偏移用于反求腕部目标。
  actor.sample(
    {
      clip: "idle",
      hands: { L: { at: new V(0.17, 1.22, 0.31), q: point, grip: finger } },
    },
    0,
  );
  const attrs = skin.geometry.attributes,
    id = skin.skeleton.bones.indexOf(actor.bones.D23L);
  let depth = Infinity;
  for (let i = 0; i < attrs.position.count; i++) {
    if (attrs.skinIndex.getX(i) !== id || attrs.skinWeight.getX(i) < 0.75)
      continue;
    skin
      .getVertexPosition(i, end)
      .applyMatrix4(skin.matrixWorld)
      .sub(actor.state.limbs.L.hand);
    if (end.z < depth) {
      depth = end.z;
      tip.copy(end);
      pad = i;
    }
  }
  if (!Number.isFinite(depth)) throw Error("食指末节缺少绑定");
  function mount() {
    socket.add(device.root);
    device.root.position.setScalar(0);
    device.root.quaternion.identity();
    device.root.scale.setScalar(0.001);
    device.root.visible = false;
  }
  const eye = new V();
  const axis = new Q()
    .setFromAxisAngle(X, 0.241)
    .multiply(new Q().setFromAxisAngle(up, Math.PI));
  const tilt = new T.Euler();
  let distance = 0.28;
  function pose(k: number, eyeY: number, seated: boolean, press?: Press) {
    // 以人物局部眼点为参考，先绕过腿侧，再抬肘向内合拢。
    const raised = ease(k, seated ? 0.065 : 0.11, 0.982),
      rest = 1 - raised;
    const w = ease(k, 0.018, seated ? 0.565 : 0.645);
    eye.set(0, eyeY - (seated ? 0.114 : 0.013), seated ? 0.189 : 0.157);
    center
      .set(
        0.025 + (seated ? 0.135 : 0.193) * rest,
        -0.008 - (seated ? 0.359 : 0.445) * rest,
        -distance +
          (distance - 0.13) * rest -
          0.045 * Math.sin(raised * Math.PI),
      )
      .applyQuaternion(axis)
      .add(eye);
    rot
      .setFromEuler(
        tilt.set(
          -0.048 + 0.22 * rest,
          0.08 - 0.57 * rest,
          0.06 + 0.47 * rest,
          "ZYX",
        ),
      )
      .premultiply(axis);
    const R: Contact = {
      at: offset.clone().applyQuaternion(rot).add(center),
      q: rot.clone().multiply(hand),
      weight: w,
      curl: ease(w, 0.13, 0.84),
      shoulder: ease(k, 0, 0.82) * 0.21,
      extension: {
        phase: ease(k, 0.015, 0.85) * 0.96,
        flex: seated ? 36 : 34,
        converge: 11,
        lock: 0.6 + 0.4 * ease(w, 0.1, 0.99),
      },
      orientWeight: ease(k, 0.065, 0.615),
      restGrip: seated ? 5 : 0,
      id: 8,
      grip: holding,
      arc: seated ? new V(-0.023, 0.049, 0.041) : new V(-0.034, 0.021, 0.081),
    };
    device.root.visible = k > 0.205;
    let L: Contact | undefined;
    if (press) {
      const { tap, t } = press,
        h = ease(t, 0, 0.46) * (1 - ease(t, 0.55, 1));
      target
        .set((tap.x / W - 0.5) * width, (0.5 - tap.y / H) * height, face + 0.27)
        .multiplyScalar(0.001);
      const q = rot.clone().multiply(point);
      L = {
        at: target.clone().sub(tip).applyQuaternion(rot).add(center),
        q,
        weight: h,
        curl: ease(h, 0.075, 0.87),
        shoulder: 0.77 * ease(t, 0, 0.39) * (1 - ease(t, 0.64, 1)),
        restGrip: seated ? 5 : 0,
        grip: finger,
        throughFront: true,
        rollCenter: -55,
        pole: new V(0.92, -1, -0.1),
        arc: new V(0.026, 0.02, 0.018),
      };
    }
    // 站立时左手先随举机屈肘到待命点，点击时只走最后一段。坐姿继续从膝上伸手。
    if (!seated) {
      const touch = L?.weight ?? 0;
      const at = new V(0.205, eyeY - 0.33, 0.287);
      const q = ready.clone();
      if (L) {
        at.lerp(L.at, touch);
        q.slerp(L.q!, touch);
      }
      L = {
        at,
        q,
        restGrip: seated ? 5 : 0,
        grip: finger,
        curl: L?.curl ?? 0,
        weight: ease(k, 0.22, 0.94),
        throughFront: true,
        rollCenter: -55,
        pole: new V(0.92, -1, -0.1),
        arc: new V(0.02, 0.015, 0.059),
      };
    }
    return { L, R };
  }
  return {
    setDistance(value: number) {
      distance = value;
    },
    mount,
    pose,
    socket,
    eye,
    pad,
    target,
    error() {
      skin.getVertexPosition(pad, end).applyMatrix4(skin.matrixWorld);
      return end.distanceTo(
        target
          .clone()
          .multiplyScalar(1000)
          .applyMatrix4(device.root.matrixWorld),
      );
    },
  };
}
