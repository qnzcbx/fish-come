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
import { duration, finish, strokes } from "./motion";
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
    model = gear(scene, t),
    motion = strokes(t),
    grip = motion.state;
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
  let bodyYaw = 0;
  function borrow() {
    const m = watch.legacy()!,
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
    watch.returnRod();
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
    ticket++;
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
  // R7.C 待移除。只在真正取竿前申请旧双臂，加载完成后再次核对位置及占用。
  let ticket = 0;
  function act(target: Target) {
    if (taking || opening || lowering || watch.active() || walk.busy) return;
    if (target === use.seat) return watch.tell("先提线并收竿，再起身");
    if (target === use.rod && !prep) {
      if (!watch.inspect()) return watch.tell("手部正在准备，请稍后再试");
      walk.stop();
      if (!watch.legacy()) {
        const key = ++ticket,
          { x, z } = walk.p;
        watch.prepareRod(
          () =>
            key === ticket &&
            !watch.active() &&
            !walk.busy &&
            !player.free &&
            Math.hypot(walk.p.x - x, walk.p.z - z) < 0.04,
          () => act(target),
        );
        return;
      }
      if (!hands) hands = borrow();
      taking = progress ? -1 : 1;
      origin.copy(cam.position);
      if (watch.avatar) origin.set(walk.p.x, 1.65, walk.p.z);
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
    ticket++;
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
      0.935 +
      M.clamp(cam.rotation.x * 0.19, -0.12, 0.14) +
      0.009 * Math.sin(clock * 1.23);
    const yawHere = a + 0.134 - 0.5 * turn;
    posture(yawHere, b);
    protect(dt, a);
    posture(yawHere, M.lerp(b, 1.568, shield));
    pivot.set(
      0.272 - 0.116 * shield + 0.006 * speed * Math.sin(step) + turn * 0.072,
      -0.36 -
        shield * 0.028 +
        0.005 * speed * Math.sin(2 * step + 0.65) +
        Math.sin(clock * 1.67) * 0.002,
      -0.36 + 0.185 * shield,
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
    cam.position.lerpVectors(origin, soft.set(0.56, 1.65, 2.288), s);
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
      const begin = motion.start + (j * 4 + 0.15) * motion.period;
      if (before < begin !== prep < begin) sound("slide");
      if (
        before < begin + 3.49 * motion.period !==
        prep < begin + 3.49 * motion.period
      )
        sound("lock");
    }
    if (before < finish + 0.61 !== prep < finish + 0.61) sound("nylon");
    if (beforeDrop < 0.4 !== drop < 0.4) sound("cloth", pivot, 0.5);
    motion.update(prep);
    const enter = smooth(prep, 0, motion.start),
      hold = smooth(prep, finish + 0.25, finish + 1.82),
      down = smooth(drop);
    const view = wrap(cam.rotation.y);
    yaw = M.damp(yaw, M.clamp(0.17 * view + aim, -0.33, 0.33), 4, dt);
    pitch = M.damp(pitch, lift, 4, dt);
    const breath =
      0.0017 * Math.sin(1.3 * clock + 0.35 * Math.cos(0.62 * clock));
    const support = seated();
    const weight = 0.004 * Math.sin(clock * 0.54) * Math.sin(clock * 0.251);
    const a = M.lerp(1.36 + grip.turn, 0.135 + yaw, hold);
    const b = M.lerp(
      0.195,
      M.lerp(1.04, support ? 0.285 : 0.22, down) +
        pitch +
        breath -
        0.023 * t.tension,
      hold,
    );
    // 将线夹送向视线，拇食两指撤离后再把竿柄放回等待高度。
    const bring = grip.guide * (1 - smooth(prep, finish + 0.64, finish + 1.41));
    const stroke = grip.draw;
    pivot
      .set(
        0.424 + 0.083 * stroke,
        -0.373 - 0.02 * stroke + 0.085 * bring,
        -0.235 + 0.01 * stroke - 0.056 * bring,
      )
      .applyAxisAngle(up, grip.turn)
      .lerp(
        soft.set(
          (support ? 0.145 : 0.199) + weight,
          (support ? -0.343 : -0.38) + 0.081 * (1 - down) + breath,
          support ? -0.453 : -0.487,
        ),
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
  const tangent = new V(),
    across = new V(),
    retreat = new V();
  function arms() {
    if (!hands) return;
    const { right, left: l } = hands;
    const reach = smooth(progress, 0.14, 0.415),
      close = smooth(progress, 0.385, 0.538);
    const turnBody = prep
      ? wrap(cam.rotation.y) *
          (1 -
            smooth(prep, 0, motion.start) +
            0.1 * smooth(prep, finish + 1.25, duration)) +
        grip.turn
      : cam.rotation.y;
    // 携带时身随步转，展竿时面向工作侧，持竿后只让上身跟随少量视线偏转。
    bodyYaw = turnBody;
    const open = soft.copy(pivot).addScaledVector(side, 0.043 * (1 - close));
    if (reach < 1)
      open.lerp(
        delta
          .set(0.235, -0.528, -0.14)
          .applyAxisAngle(up, turnBody)
          .add(cam.position),
        1 - reach,
      );
    const work = prep ? grip.work : 0,
      rackWeight = 1 - smooth(progress, 0.56, 0.97),
      down = smooth(drop);
    const wait = smooth(prep, finish + 0.96, finish + 2.09);
    const resting = wait * down;
    const roll =
      M.lerp(
        -0.5 * rackWeight - 0.155 * shield,
        1.29 - 0.09 * grip.draw,
        work,
      ) -
      wait * (0.17 + 0.04 * down);
    const elbow =
      M.lerp(
        M.lerp(0.78 - 0.09 * rackWeight, 0.22, shield * (1 - rackWeight)),
        1.19 + 0.07 * grip.draw,
        work,
      ) +
      0.37 * resting;
    const relax = 0.5 + 0.5 * Math.sin(0.62 * clock) * Math.sin(0.97 * clock);
    right.place(
      cam.position,
      turnBody,
      open,
      axis,
      side,
      close,
      roll,
      elbow,
      work,
      resting,
      0,
      0.32 * (1 - rackWeight) +
        work * (opening < 0 ? 0.12 : 0.04) +
        resting * (seated() ? 0.44 : 0.18) * relax,
      0.77 * (1 - smooth(progress, 0.33, 0.526)),
    );

    if (watch.active()) return;
    left(true);
    // 低头转身时也能看见空闲左臂。手垂在身侧，随后沿原轨迹靠近竿节。
    const ready = prep ? grip.reach : 0;
    const restYaw = turnBody + 1.36;
    const raise = smooth(ready, 0, 0.72);
    // 在变形后的同一条中心线上采样局部切向。横向换手发生在完全松开之后。
    const s = M.lerp(grip.at, 0.61, grip.guide);
    t.at(s, assist);
    t.at(s + 0.004, tangent)
      .sub(t.at(s - 0.004, delta))
      .normalize();
    across.copy(side).addScaledVector(tangent, -side.dot(tangent)).normalize();
    // 指尖张开时，沿虎口朝向退开，避免横扫竿身。
    retreat.crossVectors(across, tangent);
    assist
      .addScaledVector(retreat, -grip.side - 0.031 * grip.guide)
      .addScaledVector(across, 0.02 * grip.guide * (1 - grip.grip));
    assist.lerp(
      delta
        .set(
          -0.259 - 0.031 * raise,
          -0.605 + 0.095 * raise,
          -0.13 - 0.045 * raise,
        )
        .applyAxisAngle(up, turnBody)
        .add(cam.position),
      1 - ready,
    );
    if (raise < 1) {
      tangent
        .lerp(
          delta.set(-Math.sin(restYaw), 0.196, -Math.cos(restYaw)).normalize(),
          1 - raise,
        )
        .normalize();
      across.lerp(
        delta.set(Math.cos(restYaw), 0, -Math.sin(restYaw)),
        1 - raise,
      );
      across.addScaledVector(tangent, -across.dot(tangent)).normalize();
    }
    l.place(
      cam.position,
      turnBody,
      assist,
      tangent,
      across,
      prep ? grip.grip : 0,
      -1.32 - 0.24 * raise + 0.17 * grip.draw * raise,
      0.3 * raise + 0.14 * grip.draw * raise,
      work,
      0,
      M.lerp(grip.radius, 2.8, grip.guide),
      0,
      0.81 * (1 - ready) + 0.38 * grip.guide * (1 - grip.grip) * ready,
      1 -
        smooth(prep, 0.34, 0.98) *
          (1 - smooth(prep, finish + 1.04, finish + 1.74)),
      walk.busy && use.seat.state === "moving"
        ? 1 - smooth(cam.position.y - bench.y, bench.eye, 1.64)
        : seated()
          ? 1
          : 0,
    );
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
          : prep < motion.start
            ? "PrepareRod"
            : prep < finish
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
    grip,
    model,
    t,
    pivot,
    aiming,
    act,
    cancel,
    adjust,
    reset,
    get bodyYaw() {
      return hands ? bodyYaw : undefined;
    },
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
