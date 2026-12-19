import * as T from "three";
import { views } from "../plan";
import { floor, seatExit, radius, bench } from "./site";
import { move } from "./collision";
import { interactions, type Kind, type Target } from "./interactions";

export function walker(
  cam: T.PerspectiveCamera,
  apply: (kind: Kind, value: number, done: boolean) => void,
  hint: HTMLButtonElement,
) {
  const use = interactions(cam, apply),
    p = { x: Number(views[0][0]), z: views[0][2] },
    velocity = new T.Vector2();
  const start = views[0],
    initial = Math.atan2(start[4] - start[1], start[2]);
  type Seat = "DeskSeat" | "FishingBench" | "Standing";
  let seat: Seat = "DeskSeat",
    seatTarget = use.chair,
    reversing = false;
  let tackle:
    | {
        focus: (t?: Target, point?: T.Vector2) => Target | undefined;
        act: (t: Target) => void;
        adjust: (x: number, y: number) => boolean;
        frozen: () => boolean;
        aiming: () => boolean;
        cancel: () => void;
        reset: () => void;
      }
    | undefined;
  let sitting = 1,
    route = 0;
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
    if (transition) use.notify(seatTarget, seated ? "起身" : "坐下", "cancel");
    tackle?.reset();
    seat = "DeskSeat";
    seatTarget = use.chair;
    use.seat.state = "empty";
    transition = 0;
    seated = true;
    sitting = 1;
    route = 0;
    ground = eye = warning = 0;
    p.x = start[0];
    p.z = start[2];
    velocity.set(0, 0);
    use.chair.state = "seated";
  }
  let hover: T.Vector2 | undefined;
  function focus(point?: T.Vector2) {
    if (transition || use.busy) return;
    const hit =
      seat === "FishingBench"
        ? point
          ? undefined
          : use.seat
        : use.find(seated, p, point);
    return tackle
      ? tackle.focus(hit, point)
      : hit === use.rod
        ? undefined
        : hit;
  }
  function current() {
    return (hover && focus(hover)) || focus();
  }
  function act(point?: T.Vector2, rise = false) {
    if (transition || use.busy) return;
    const t =
      rise && seat === "FishingBench"
        ? use.seat
        : point
          ? focus(point)
          : current();
    if (!t) return;
    if (t.kind === "fishing" || (rise && tackle?.frozen())) {
      tackle?.act(t);
      return;
    }
    if (t.kind !== "chair") {
      use.run(t);
      return;
    }
    seatTarget = t;
    reversing = false;
    transition = seated ? 1 : -1;
    elapsed = 0;
    velocity.set(0, 0);
    from.copy(cam.position);
    if (!seated) {
      from.x = p.x;
      from.z = p.z;
    }
    rotation.copy(cam.quaternion);
    to.setFromEuler(new T.Euler(seated ? -0.13 : initial, 0, 0, "YXZ"));
    if (t === use.seat)
      to.setFromEuler(new T.Euler(seated ? -0.15 : -0.235, 0, 0, "YXZ"));
    t.state = "moving";
    use.notify(t, seated ? "起身" : "坐下", "start");
  }
  const smooth = (t: number) => T.MathUtils.smoothstep(t, 0, 1);
  function posture(dt: number) {
    elapsed = Math.max(0, elapsed + (reversing ? -dt : dt));
    if (seatTarget === use.seat) {
      const duration = seated
        ? 1.18
        : 1.22 + 0.46 * Math.hypot(from.x - bench.x, from.z - bench.z);
      const u = Math.min(1, elapsed / duration),
        k = seated ? 1 - u : u;
      const s = smooth(k * 1.32),
        bend = smooth((k - 0.37) / 0.63);
      sitting = smooth((k - 0.55) / 0.45);
      route = k;
      const x = seated ? bench.exit[0] : from.x,
        z = seated ? bench.exit[1] : from.z;
      const lean = 0.115 * Math.sin(Math.PI * bend);
      p.x = cam.position.x = T.MathUtils.lerp(x, bench.x, s);
      p.z = cam.position.z = T.MathUtils.lerp(z, bench.z - 0.045, s) - lean;
      ground = floor(p.x, p.z);
      eye = ground;
      cam.position.y =
        T.MathUtils.lerp(ground + 1.65, bench.y + bench.eye, bend) -
        lean * 0.22;
      cam.quaternion.slerpQuaternions(rotation, to, smooth(u * 1.17));
      cam.rotation.x -= lean * 0.5;
      if (u === 1 || (reversing && u === 0)) {
        transition = 0;
        use.notify(
          seatTarget,
          seated ? "起身" : "坐下",
          reversing ? "cancel" : "complete",
        );
        if (!reversing) seated = !seated;
        seat = seated ? "FishingBench" : "Standing";
        use.seat.state = seated ? "seated" : "empty";
      }
      return;
    }
    const length = seated
      ? 1.25
      : 1.25 + Math.hypot(from.x - seatExit[0], from.z - seatExit[1]) * 0.72;
    const t = Math.min(1, elapsed / length),
      approach = (length - 1.25) / length;
    const k = seated ? t : Math.min(1, (1 - t) / (1 - approach));
    // 先抬高视线，再侧移越过椅背。返回时先沿椅后净空靠拢，再反向落座。
    route = k;
    sitting = 1 - smooth(k * 2.45);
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
      seat = seated ? "DeskSeat" : "Standing";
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
      else if (!seated && !tackle?.frozen()) input(x, z, dt);
      if (!transition && seat === "FishingBench")
        cam.rotation.y = T.MathUtils.clamp(cam.rotation.y, -1.92, 1.92);
    }
    const aimed = free || !hover ? undefined : focus(hover);
    const item = free ? undefined : (aimed ?? focus());
    warning -= dt;
    const action =
      item?.actions[
        Number(item.kind === "chair" ? !seated : use.closing(item))
      ];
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
    seat,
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
    get support() {
      return {
        sitting,
        route,
        eye,
        bank: transition ? seatTarget === use.seat : seat === "FishingBench",
        from,
      };
    },
    get seat() {
      return seat;
    },
    get speed() {
      return velocity.length();
    },
    setTackle(t: typeof tackle) {
      tackle = t;
    },
    adjust: (x: number, y: number) => tackle?.adjust(x, y),
    get aiming() {
      return !!tackle?.aiming();
    },
    cancel() {
      if (transition && seatTarget === use.seat) reversing = true;
      else if (!transition) tackle?.cancel();
    },
    // 实验入口使用同一碰撞地面与眼位。正式移动不调用此方法。
    stage(x: number, z: number, sit = false) {
      transition = 0;
      velocity.set(0, 0);
      hover = undefined;
      seat = sit ? "FishingBench" : "Standing";
      seated = sit;
      sitting = +sit;
      route = sit ? 1 : 0;
      use.chair.state = "empty";
      use.seat.state = sit ? "seated" : "empty";
      p.x = x;
      p.z = z;
      ground = eye = floor(x, z);
      cam.position.set(x, sit ? bench.y + bench.eye : eye + 1.65, z);
    },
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
