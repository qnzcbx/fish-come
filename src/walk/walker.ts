import * as T from "three";
import { views } from "../plan";
import { floor, seatExit, radius } from "./site";
import { move } from "./collision";
import { interactions, type Kind } from "./interactions";

export function walker(
  cam: T.PerspectiveCamera,
  apply: (kind: Kind, value: number, done: boolean) => void,
  hint: HTMLButtonElement,
) {
  const use = interactions(cam, apply),
    p = { x: 1.9, z: 1.418 },
    velocity = new T.Vector2();
  const start = views[0],
    initial = Math.atan2(start[4] - start[1], start[2]);
  let seated = true,
    transition = 0,
    elapsed = 0,
    ground = 0,
    eye = 0,
    warning = 0;
  const from = new T.Vector3(),
    rotation = new T.Quaternion(),
    to = new T.Quaternion();
  function reset() {
    if (transition) use.notify(use.chair, seated ? "起身" : "坐下", "cancel");
    transition = 0;
    seated = true;
    ground = eye = warning = 0;
    p.x = start[0];
    p.z = start[2];
    velocity.set(0, 0);
    use.chair.state = "seated";
  }
  let hover: T.Vector2 | undefined;
  function focus(point?: T.Vector2) {
    if (transition || use.busy) return;
    return use.find(seated, p, point);
  }
  function current() {
    return (hover && focus(hover)) || focus();
  }
  function act(point?: T.Vector2) {
    if (transition || use.busy) return;
    const t = point ? focus(point) : current();
    if (!t) return;
    if (t !== use.chair) {
      use.run(t);
      return;
    }
    transition = seated ? 1 : -1;
    elapsed = 0;
    velocity.set(0, 0);
    from.copy(cam.position);
    rotation.copy(cam.quaternion);
    to.setFromEuler(new T.Euler(seated ? -0.13 : initial, 0, 0, "YXZ"));
    use.chair.state = "moving";
    use.notify(t, seated ? "起身" : "坐下", "start");
  }
  const smooth = (t: number) => T.MathUtils.smoothstep(t, 0, 1);
  function posture(dt: number) {
    elapsed += dt;
    const length = seated
      ? 1.25
      : 1.25 + Math.hypot(from.x - seatExit[0], from.z - seatExit[1]) * 0.72;
    const t = Math.min(1, elapsed / length),
      approach = (length - 1.25) / length;
    const k = seated ? t : Math.min(1, (1 - t) / (1 - approach));
    // 先抬高视线，再侧移越过椅背。返回时先沿椅后净空靠拢，再反向落座。
    const q = smooth(k * 1.39 - 0.25);
    cam.position.set(
      start[0] + (seatExit[0] - start[0]) * q,
      start[1] + (1.65 - start[1]) * smooth(k * 1.55),
      start[2] +
        (seatExit[1] - start[2]) * smooth(k * 1.85 - 0.85) -
        0.065 * Math.sin(k * Math.PI),
    );
    if (t < approach) cam.position.lerp(from, 1 - smooth(t / approach));
    cam.quaternion.slerpQuaternions(rotation, to, smooth(t));
    p.x = cam.position.x;
    p.z = cam.position.z;
    if (t === 1) {
      transition = 0;
      seated = !seated;
      use.chair.state = seated ? "seated" : "empty";
      use.notify(use.chair, seated ? "坐下" : "起身", "complete");
    }
  }
  function input(x: number, z: number, dt: number) {
    const angle = cam.rotation.y,
      cos = Math.cos(angle),
      sin = Math.sin(angle),
      scale = 1.39 / Math.max(1, Math.hypot(x, z));
    const gain = 1 - Math.exp(-dt * (x || z ? 12 : 18));
    velocity.x += ((cos * x + sin * z) * scale - velocity.x) * gain;
    velocity.y += ((-sin * x + cos * z) * scale - velocity.y) * gain;
    if (velocity.lengthSq() < 1e-6) velocity.set(0, 0);
    else move(p, velocity.x * dt, velocity.y * dt, use.parts);
    ground = floor(p.x, p.z);
    eye = T.MathUtils.damp(eye, ground, 23, dt);
    cam.position.set(p.x, eye + 1.65, p.z);
  }
  function tick(dt: number, x: number, z: number, free: boolean) {
    if (use.tick(dt, p, seated) === false) warning = 1.4;
    if (!free) {
      if (transition) posture(dt);
      else if (!seated) input(x, z, dt);
    }
    const aimed = free || !hover ? undefined : focus(hover);
    const item = free ? undefined : (aimed ?? focus());
    warning -= dt;
    const action =
      item?.actions[Number(item === use.chair ? !seated : use.closing(item))];
    const text = free
      ? ""
      : warning > 0
        ? "请退开一步"
        : action
          ? "E　" + action
          : "";
    if (hint.textContent !== text) hint.textContent = text;
    if (hint.hidden !== !text) hint.hidden = !text;
    return aimed;
  }
  const state = () => ({
    x: p.x,
    z: p.z,
    ground,
    radius,
    yaw: cam.rotation.y,
    pitch: cam.rotation.x,
    speed: velocity.length(),
    posture: transition
      ? "transition"
      : seated
        ? "seated"
        : velocity.length() > 0.02
          ? "walking"
          : "standing",
    target: current()?.id,
    values: { ...use.values },
    busy: use.busy,
  });
  return {
    use,
    stop() {
      velocity.set(0, 0);
    },
    p,
    reset,
    tick,
    act,
    focus,
    hover(point?: T.Vector2) {
      hover = point;
    },
    state,
    get seated() {
      return seated;
    },
    get busy() {
      return !!transition;
    },
  };
}
