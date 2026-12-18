import * as T from "three";
import { Tackle, pole } from "./physics";
import { gear } from "./model";
import { grasp } from "./grasp";
import { bench, rack, fishing, radius } from "../walk/site";
import { gap, fixed } from "../walk/collision";
import type { Target } from "../walk/interactions";
import type { controller } from "../player";
import type { Environment } from "../environment";
import type { watchAction } from "../hands/action";
import type { Cue } from "../life/audio";
import type { underwater } from "../pond/system";
import type { pond as lakeWorld } from "../world/pond";

const V = T.Vector3,
  up = new V(0, 1, 0),
  M = T.MathUtils;
const smooth = (x: number, a = 0, b = 1) => M.smoothstep(x, a, b);
const slot = new V(rack.x, rack.y + pole.grip, rack.z);
const obstacles = fixed.filter(
  (o) => !["water", "step", "rock", "bankBench", "bench"].includes(o.id),
);
const duration = 6.25;
export function fishingAction(
  scene: T.Scene,
  cam: T.PerspectiveCamera,
  canvas: HTMLCanvasElement,
  player: ReturnType<typeof controller>,
  watch: ReturnType<typeof watchAction>,
  env: Environment,
  lake: ReturnType<typeof lakeWorld>,
  pond: () => ReturnType<typeof underwater> | undefined,
) {
  const { walk } = player,
    { use } = walk,
    t = new Tackle(),
    model = gear(scene, t);
  const pivot = new V(),
    axis = t.axis,
    side = t.side,
    soft = new V(),
    tip = new V(),
    assist = new V(),
    delta = new V(),
    origin = new V(),
    startCam = new T.Quaternion(),
    rackCam = new T.Quaternion().setFromEuler(
      new T.Euler(-0.63, 1.53, 0, "YXZ"),
    );
  const extra = document.createElement("button");
  extra.className = "rod-exit";
  extra.hidden = true;
  canvas.parentElement!.append(extra);
  let hands: ReturnType<typeof borrow> | undefined,
    progress = 0,
    taking = 0,
    prep = 0,
    opening = 0,
    drop = 0,
    lowering = 0,
    yaw = 0,
    pitch = 0,
    aim = 0,
    lift = 0,
    turn = 0,
    step = 0,
    clock = 0,
    shield = 0,
    lastYaw = 0,
    quiet = 0,
    alarm = 0,
    frameCost = 0;
  const seated = () => walk.seat === "FishingBench",
    aiming = () => prep === duration && !opening,
    active = () => !!(progress || taking),
    frozen = () => !!(taking || opening || prep);
  const assistRoot = new T.Group();
  assistRoot.name = "rodAssist";
  function borrow() {
    const m = watch.inspect()!,
      h = m.grip;
    scene.add(h.held, assistRoot);
    h.held.visible = true;
    h.device.root.visible = false;
    h.hand.resetPlane();
    m.arm.resetPlane();
    return { right: grasp(h.hand, true), left: grasp(m.arm, false), h, m };
  }
  function left(on: boolean) {
    if (!hands) return;
    const root = hands.m.arm.root;
    if (on) {
      if (!root.parent) assistRoot.add(root);
      root.visible = true;
      hands.m.piece.clock.sync();
      hands.m.piece.night(env.sky.dark > 0.5);
    } else if (root.parent === assistRoot) {
      root.removeFromParent();
      root.visible = false;
      root.position.setScalar(0);
      root.quaternion.identity();
    }
  }
  function free() {
    if (!hands) return;
    left(false);
    const { h } = hands;
    h.hand.root.position.setScalar(0);
    h.device.root.visible = true;
    h.held.visible = false;
    h.held.removeFromParent();
    h.resetGrip();
    assistRoot.removeFromParent();
    hands = undefined;
  }
  function sound(c: Cue, p = pivot, g = 1) {
    watch.life?.sound.mix?.play(c, p, g);
  }
  function rest() {
    t.reset();
    axis.copy(up);
    side.set(0, 0, -1);
    pivot.copy(slot);
    t.base.copy(slot).addScaledVector(axis, -pole.grip);
    t.release = t.extension = 0;
    t.step(1 / 120);
    model.update(0, 1 - env.sky.dark, canvas.height);
    use.rod.state = "closed";
  }
  rest();
  function reset() {
    free();
    taking =
      opening =
      lowering =
      progress =
      prep =
      drop =
      aim =
      lift =
      turn =
      pitch =
      yaw =
      shield =
        0;
    extra.hidden = true;
    rest();
  }
  function near() {
    if (seated()) return true;
    const { x, z } = walk.p;
    return Math.hypot(x - fishing[0], z - fishing[1]) < 0.69 && z < -1.44;
  }
  const wrap = (q: number) => Math.atan2(Math.sin(q), Math.cos(q));
  function valid() {
    if (
      !near() ||
      Math.abs(wrap(cam.rotation.y)) > 0.44 ||
      cam.rotation.x < -1.15 ||
      cam.rotation.x > 0.58
    )
      return false;
    const basin = pond()?.basin;
    if (!basin) return false;
    const p = walk.p,
      z = p.z - 3.35,
      x = p.x - 0.15;
    const site = basin.sample(x, z);
    return (
      site.valid &&
      site.clearance > 0.32 &&
      basin.floor(x, z, 0.07) < site.level - 0.32
    );
  }
  function focus(hit?: Target, point?: T.Vector2) {
    if (taking || opening || lowering || watch.active()) return;
    if (
      hit === use.rod &&
      (walk.p.z < 1.79 || walk.p.z > 2.85 || walk.p.x > 1.54)
    )
      return;
    if (!active()) return hit;
    if (aiming()) {
      use.spot.actions[0] = drop ? "提起线组" : "垂放线组";
      return use.spot;
    }
    if (hit === use.seat && !seated()) return hit;
    if (valid() && (!point || point.y < 0.3)) {
      use.spot.actions[0] = "展开鱼竿";
      return use.spot;
    }
    if (hit === use.chair || hit?.kind === "life") return;
    return hit;
  }
  function act(target: Target) {
    if (taking || opening || lowering || watch.active() || walk.busy) return;
    if (target === use.seat) return watch.tell("先提线并收竿，再起身");
    if (target === use.rod && !prep) {
      if (!watch.inspect()) return watch.tell("手部正在准备，请稍后再试");
      walk.stop();
      if (!hands) hands = borrow();
      taking = progress ? -1 : 1;
      origin.copy(cam.position);
      startCam.copy(cam.quaternion);
      sound("cloth", cam.position, 0.67);
      use.notify(target, progress ? "放回鱼竿" : "拿起鱼竿", "start");
      return;
    }
    if (!active()) return;
    if (aiming()) {
      lowering = drop ? -1 : 1;
      sound("air", pivot, 0.54);
    } else if (valid()) {
      walk.stop();
      opening = 1;
      turn = yaw = wrap(cam.rotation.y);
      lastYaw = turn;
      sound("braid");
    }
  }
  function cancel() {
    if (watch.active() || walk.busy) return;
    if (taking) {
      taking *= -1;
      return;
    }
    if (opening) {
      opening *= -1;
      return;
    }
    if (drop || lowering) {
      lowering = -1;
      return;
    }
    if (aiming()) {
      opening = -1;
      aim = lift = 0;
      return;
    }
    if (seated()) walk.act(undefined, true);
  }
  function adjust(dx: number, dy: number) {
    if (!aiming()) return false;
    aim = M.clamp(aim - dx * 0.0017, -0.31, 0.31);
    lift = M.clamp(lift - dy * 0.0014, -0.14, 0.2);
    return true;
  }
  walk.setTackle({ focus, act, frozen, adjust, aiming, cancel, reset });
  watch.reserve(
    (item) =>
      active() && (item === "phone" || !!taking || !!opening || !!lowering),
  );
  extra.onclick = () => {
    cancel();
    extra.blur();
  };
  function seatSound(e: Event) {
    const { id, stage, action } = (e as CustomEvent).detail;
    if (id !== "bankBench") return;
    if (stage === "start") sound("cloth", cam.position, 0.9);
    if ((action === "起身") === (stage === "start"))
      sound("creak", soft.set(bench.x, bench.y + bench.height, bench.z));
  }
  window.addEventListener("fish:interaction", seatSound);
  t.contact = (p, kind, speed) => {
    const power = Math.min(1, Math.abs(speed) * 0.65);
    lake.emitRipple(
      p,
      kind === "float" ? 0.18 : 0.11,
      0.1 + 0.35 * power,
      0.84,
      kind,
    );
    if (kind !== "line") sound("drop", p, 0.5 + power);
    if (power > 0.23 && clock >= alarm) {
      alarm = clock + 0.76;
      pond()?.wild?.stimulate(p.x, p.z, 0.46 + power, 0.06 + 0.36 * power);
    }
  };
  function posture(a: number, b: number) {
    axis.set(
      -Math.sin(a) * Math.cos(b),
      Math.sin(b),
      -Math.cos(a) * Math.cos(b),
    );
    side.set(Math.cos(a), 0, -Math.sin(a));
  }
  // 运输走廊按竿体分段扫过门、墙、树干与家具。预留制动距离，过门时先回收再抬直。
  function protect(dt: number, heading: number) {
    let space = 1;
    const f = soft
      .set(0.21, -0.31, -0.394)
      .applyAxisAngle(up, heading)
      .add(cam.position);
    for (let j = 0; j < 10; j++) {
      tip.copy(f).addScaledVector(axis, j * 0.106 - 0.15);
      for (const list of [obstacles, use.parts])
        for (const o of list) {
          const d = gap(tip, o) + radius;
          if (d < space) space = d;
        }
    }
    if (cam.position.x < 1.86)
      space = Math.min(
        space,
        0.08 + Math.max(0, Math.abs(cam.position.z - 5.05) - 0.67),
      );
    const next = 1 - smooth(space, 0.092, 0.46);
    shield = Math.max(next, M.damp(shield, next, 6, dt));
  }
  function carry(dt: number) {
    const a = wrap(cam.rotation.y);
    const speed = walk.speed;
    step += dt * speed * 5.6;
    const lag = M.clamp(wrap(a - lastYaw), -0.22, 0.22);
    lastYaw = a;
    turn = M.damp(turn, lag, 9, dt);
    const b =
      1.01 +
      M.clamp(cam.rotation.x * 0.19, -0.12, 0.14) +
      0.009 * Math.sin(clock * 1.23);
    const yawHere = a + 0.134 - 0.5 * turn;
    posture(yawHere, b);
    protect(dt, a);
    posture(yawHere, M.lerp(b, 1.568, shield));
    pivot.set(
      0.207 - 0.105 * shield + 0.009 * speed * Math.sin(step) + turn * 0.1,
      -0.29 -
        shield * 0.109 +
        0.007 * speed * Math.sin(2 * step) +
        Math.sin(clock * 1.67) * 0.002,
      -0.397 + 0.29 * shield,
    );
    pivot.applyAxisAngle(up, a).add(cam.position);
  }
  function rackPose(dt: number) {
    const next = M.clamp(progress + (taking * dt) / 2.34, 0, 1);
    // 取放共用接触曲线，方向反转不会跳到另一端。
    if (progress < 0.47 !== next < 0.47) sound("braid", slot);
    if (progress < 0.59 !== next < 0.59) sound("wood", slot);
    progress = next;
    const s = smooth(progress, 0, 0.29) * (1 - smooth(progress, 0.72, 1));
    cam.position.lerpVectors(origin, soft.set(0.654, 1.65, 2.455), s);
    cam.quaternion.slerpQuaternions(startCam, rackCam, s);
    const lean = Math.sin(Math.PI * smooth(progress, 0.1, 0.94));
    cam.position.y -= 0.333 * lean;
    walk.p.x = cam.position.x;
    walk.p.z = cam.position.z;
    carry(dt);
    const move = smooth(progress, 0.56, 0.94),
      angle = smooth(progress, 0.73, 1);
    pivot.lerp(slot, 1 - move);
    pivot.x += 0.073 * Math.sin(move * Math.PI);
    pivot.y += 0.042 * Math.sin(move * Math.PI);
    axis.lerp(up, 1 - angle).normalize();
    side
      .set(0, 0, -1)
      .lerp(
        soft.set(
          Math.cos(cam.rotation.y + 0.134),
          0,
          -Math.sin(cam.rotation.y + 0.134),
        ),
        angle,
      );
    side.addScaledVector(axis, -axis.dot(side)).normalize();
    if (progress === 1 || progress === 0) {
      taking = 0;
      use.rod.state = progress ? "open" : "closed";
      use.notify(use.rod, progress ? "拿起鱼竿" : "放回鱼竿", "complete");
      if (!progress) {
        free();
        rest();
      }
    }
  }
  function animate(dt: number) {
    const before = prep;
    prep = M.clamp(prep + dt * opening, 0, duration);
    const beforeDrop = drop;
    drop = M.clamp(drop + (lowering * dt) / 2.22, 0, 1);
    if (lowering && (!drop || drop === 1)) lowering = 0;
    if (opening && (prep === duration || !prep)) opening = 0;
    for (let j = 0; j < 3; j++) {
      const begin = 0.83 + j * 1.16;
      if (before < begin !== prep < begin) sound("slide");
      if (before < begin + 0.91 !== prep < begin + 0.91) sound("lock");
    }
    if (before < 4.67 !== prep < 4.67) sound("nylon");
    if (beforeDrop < 0.4 !== drop < 0.4) sound("cloth", pivot, 0.5);
    const extend = M.clamp((prep - 0.83) / 1.16, 0, 3);
    t.extension = (Math.floor(extend) + smooth(extend % 1, 0.06, 0.83)) / 3;
    t.release = smooth(prep, 4.81, 6.17);
    const enter = smooth(prep, 0, 0.8),
      hold = smooth(prep, 4.06, 5.53),
      down = smooth(drop);
    const view = wrap(cam.rotation.y);
    yaw = M.damp(yaw, M.clamp(0.17 * view + aim, -0.36, 0.36), 4, dt);
    pitch = M.damp(pitch, lift, 4, dt);
    const breath =
      0.0021 * Math.sin(1.3 * clock + 0.35 * Math.cos(0.62 * clock));
    const seatedY = seated() ? -0.359 : -0.37;
    const weight = 0.009 * Math.sin(clock * 0.54) * Math.sin(clock * 0.251);
    const a = M.lerp(0.862, 0.186 + yaw, hold);
    const b = M.lerp(
      0.4,
      M.lerp(1.04, seated() ? 0.285 : 0.22, down) +
        pitch +
        breath -
        0.023 * t.tension,
      hold,
    );
    const stroke = Math.sin(Math.PI * extend * 2) * 0.044;
    pivot
      .set(0.255 + stroke, -0.417, -0.11 - stroke)
      .lerp(
        soft.set(0.188 + weight, seatedY + 0.1 * (1 - down) + breath, -0.53),
        hold,
      )
      .add(cam.position);
    posture(a, b);
    if (enter < 1) {
      const x = delta.copy(pivot),
        direction = assist.copy(axis);
      carry(dt);
      pivot.lerp(x, enter);
      axis.lerp(direction, enter).normalize();
      side.lerp(soft.set(Math.cos(a), 0, -Math.sin(a)), enter);
      side.addScaledVector(axis, -axis.dot(side)).normalize();
    }
    t.base.copy(pivot).addScaledVector(axis, -pole.grip);
  }
  function arms() {
    if (!hands) return;
    const { right, left: l, h } = hands;
    const k = smooth(progress, 0.15, 0.46),
      close = smooth(progress, 0.386, 0.538);
    const a = prep
      ? wrap(cam.rotation.y) * (1 - smooth(prep, 0, 0.72))
      : cam.rotation.y;
    const open = soft.copy(pivot).addScaledVector(side, 0.095 * (1 - close));
    if (k < 1)
      open.lerp(
        delta.set(0.235, -0.73, -0.18).applyAxisAngle(up, a).add(cam.position),
        1 - k,
      );
    right.place(
      cam.position,
      a,
      open,
      axis,
      side,
      close,
      -0.14 +
        0.22 * smooth(drop) +
        0.52 * smooth(prep, 0.2, 0.86) * (1 - smooth(prep, 4.1, 5.5)),
    );
    h.clothFit.update("corrected");
    const reach = prep
      ? smooth(prep, 0.08, 0.87) * (1 - smooth(prep, 4.85, 5.64))
      : smooth(progress, 0.38, 0.59) * (1 - smooth(progress, 0.66, 0.94));
    left(reach > 0.001);
    if (reach > 0.001) {
      const stage = M.clamp((prep - 0.83) / 1.16, 0, 3),
        slide = stage % 1,
        guide = smooth(prep, 3.92, 4.65);
      const grab = M.lerp(
        0.895 + 0.129 * smooth(slide, 0.1, 0.75) * (1 - smooth(slide, 0.77, 1)),
        0.544,
        guide,
      );
      t.at(prep ? grab : 0.477, assist).addScaledVector(
        side,
        -0.028 * guide - 0.062 * Math.sin(slide * Math.PI) ** 8,
      );
      assist.lerp(
        delta
          .set(-0.314, -0.61, -0.236)
          .applyAxisAngle(up, a)
          .add(cam.position),
        1 - reach,
      );
      l.place(
        cam.position,
        a,
        assist,
        axis,
        side,
        reach * (0.96 - 0.68 * smooth(slide, 0.76, 0.93)),
        prep ? -1.32 : -0.44,
        true,
      );
    }
  }
  function tick(dt: number) {
    if (seated() && !walk.busy && !watch.active()) {
      quiet += dt;
      if (quiet > 22) {
        quiet = -Math.random() * 25;
        sound("creak", cam.position, 0.24);
      }
    }
    const show =
      active() &&
      !watch.active() &&
      !walk.busy &&
      (!drop || !!lowering) &&
      (!!prep || seated());
    if (show !== !extra.hidden) extra.hidden = !show;
    if (show) {
      const label = prep ? (drop ? "提线 · Esc" : "收竿 · Esc") : "起身 · Q";
      if (extra.textContent !== label) extra.textContent = label;
    }
    if (!active() || dt === 0) return;
    const start = performance.now();
    clock += dt;
    const aquarium = pond();
    if (aquarium && !model.rigging.below.parent) {
      aquarium.scene.add(model.rigging.below);
      t.basin = aquarium.basin;
    }
    const moving = !!(opening || prep);
    if (moving) {
      cam.rotation.y = M.clamp(wrap(cam.rotation.y), -1.22, 1.22);
      cam.rotation.x = M.clamp(cam.rotation.x, -1.15, 1.24);
      t.wind
        .set(env.weather.vector.x, 0, env.weather.vector.y)
        .multiplyScalar(t.cfg.wind);
      t.advance(dt, animate);
    } else {
      if (taking) rackPose(dt);
      else carry(dt);
      if (!active()) return;
      t.base.copy(pivot).addScaledVector(axis, -pole.grip);
      // 运输时线组固定在夹板，不追算绳索。
      t.step(1 / 120);
    }
    arms();
    model.update(
      cam.position.z < 0 || cam.position.z > 5 ? env.weather.wet : 0,
      1 - env.sky.dark,
      canvas.height,
    );
    frameCost = performance.now() - start;
  }
  function state() {
    const phase = taking
      ? taking < 0
        ? "ReturnRod"
        : progress < 0.38
          ? "ReachRod"
          : progress < 0.56
            ? "GripRod"
            : "TakeRod"
      : opening
        ? opening < 0
          ? "RetractRod"
          : prep < 0.83
            ? "PrepareRod"
            : prep < 4.1
              ? "ExtendRod"
              : "PrepareRig"
        : lowering
          ? lowering > 0
            ? "LowerRig"
            : "LiftRig"
          : prep
            ? drop
              ? "Waiting"
              : "HoldRod"
            : progress
              ? "CarryRod"
              : "Idle";
    return {
      phase,
      progress,
      prep,
      drop,
      shield,
      clock,
      frameCost,
      cpu: t.cpu,
      seat: walk.seat,
    };
  }
  return {
    tick,
    state,
    model,
    t,
    pivot,
    aiming,
    act,
    cancel,
    adjust,
    reset,
    get hands() {
      return hands;
    },
    dispose() {
      reset();
      walk.setTackle(undefined);
      watch.reserve(undefined);
      extra.remove();
      model.rigging.dispose();
      window.removeEventListener("fish:interaction", seatSound);
    },
  };
}
