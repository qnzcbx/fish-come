import type { Mesh } from "three";
import { box, group, batch } from "../../src/model";
import {
  frame,
  palm,
  step,
  V,
  Q,
  X,
  up,
  front,
} from "../../src/character-core/rig";
import { grip } from "../../src/character-core/digits";
import type { Contact } from "../../src/character-core";
import { locomotion } from "../../src/characters/game/locomotion";
import { readingPose } from "../../src/characters/game/reading";
import { seconds, release } from "../../src/characters/game/timing";
import { objectPose } from "../../src/characters/angler/contacts";
import { poses } from "../../src/life/poses";
import { brew, sipAngle, pourAngle } from "../../src/life/brew";
import { tea } from "../../src/objects/tea";
import { Assets } from "../../src/startup/resources";
import { palette } from "../../src/rendering/palette";
import { deskLayout, deskY, center } from "../../src/plan";
import type { rehearsal } from "../../src/lab/figure/session";
import type { State } from "./pose";
import { cycle, deskPhase, deskChairPull } from "./desk-cycle";

type Run = Awaited<ReturnType<typeof rehearsal>>;
const bookX = center,
  bookZ = 0.884;
const potHome = new V(center + 0.485, deskY, 0.914);
const cupHome = new V(center + 0.333, deskY + 0.009, 0.87);
const potYaw = -0.86,
  cupYaw = -0.67;
const readingGrip = {
  curl: [
    [7, 27, 44, -1],
    [4, 21, 36, -4.2],
    [11, 30, 45, 1.6],
    [14, 32, 50, 3.4],
  ],
  thumb: [-9, -5.4, 20, 5, -2, -3, 6, -1, 0],
};
const clasp = { cup: grip(poses.cup), pot: grip(poses.pot) };

// 只在进入这一组动作时装配。桌椅、书页和茶具共用同一套世界坐标和对象。
export async function teaTrial(run: Run) {
  const { A, room, eye, a } = run;
  const {
    binding: { book },
    paper,
    leaf,
  } = run.setup!;
  const resources = new Assets();
  const k = await palette(resources);
  const kit = tea(room, k);
  const drink = brew(room, kit.cup);
  const old = room.getObjectByName("writing table")!;
  const chair = old.getObjectByName("chair")!;
  room.attach(chair);
  chair.position.set(
    center,
    0,
    deskLayout.chairZ + deskLayout.pull + deskChairPull,
  );
  old.visible = false;
  room.getObjectByName("drawer")!.visible = false;
  // 桌沿给较低的肘部留出回转空间。书、杯托和壶仍在原来的手掌落点。
  const table = group(room, "读书茶桌", center, 0, 0.816);
  box(table, k.oak, 0, 0.737, 0, 1.8, 0.046, 0.8, 0.004);
  for (const side of [-1, 1]) {
    box(table, k.trim, 0, 0.69, 0.31 * side, 1.51, 0.048, 0.032, 0.002);
    box(table, k.trim, 0.735 * side, 0.69, 0, 0.032, 0.048, 0.63, 0.002);
    for (const end of [-1, 1])
      box(
        table,
        k.trim,
        0.735 * side,
        0.357,
        0.31 * end,
        0.082,
        0.714,
        0.082,
        0.004,
      );
  }
  batch(table);
  book.rotation.y = 0;
  book.position.set(bookX, deskY, bookZ);
  const pen = book.getObjectByName("pen")!;
  pen.position.set(-0.321, pen.position.y, -0.037);
  pen.rotation.y = 1.48;
  kit.saucer.position.copy(cupHome).setY(deskY);
  kit.mat.position.copy(potHome).setY(deskY);

  // 只在初次坐稳时求一次足底和骨盆支撑。不调用会滑动座椅的进出阅读流程。
  const gait = locomotion(
    a,
    A.group,
    run.walk as Parameters<typeof locomotion>[2],
  );
  const support = {
    ...gait.step(0, 0, 0, false).support,
    lean: 13,
    offset: new V(),
    bank: 0,
    pelvis: 0,
  };
  const local = (p: V) => A.group.worldToLocal(p);
  // 书脊对准身体。两腕分落在外角后方，掌根由桌面承托。
  const rest = (left: boolean): Contact => ({
    at: local(
      new V(bookX + (left ? -0.319 : 0.319), deskY + 0.0479, bookZ + 0.284),
    ),
    q: frame(
      new V(left ? -0.36 : 0.36, 0.184, 1),
      new V(0.31, left ? 1 : -1, 0),
    ).multiply(palm.clone().invert()),
    weight: 1,
    curl: 1,
    restGrip: 5,
    pole: new V(left ? 0.8 : -0.8, -1, -0.42),
    elbowPlane: 0.72,
    supportReach: left ? 0.49 : undefined,
    grip: readingGrip,
    rollCenter: 78,
  });
  const rightHome = rest(false),
    leftHome = rest(true);
  const ref = readingPose(
    A.group,
    { ...support, offset: new V() },
    "next",
    new V(),
    new Q(),
    0,
    0,
    true,
    false,
    1,
    a.profile.dimensions.palm,
  ).hands.R;
  const potLip = new V(-0.12, 0.122, 0);
  const point = new V(),
    turn = new Q(),
    wrist = new V();
  let id: "cup" | "pot" = "cup",
    tilt = 0,
    atLips = 0;

  // 抬壶和提杯都从桌沿出发，屈指后才让器具离开支撑面。杯柄与腕点共享局部坐标。
  function pick(f: number): Contact {
    const to = objectPose(id, point, turn);
    const reach = step(f, 0.025, 0.96),
      close = step(f, 0.47, 1);
    const at = rightHome.at.clone().lerp(local(to.at), reach);
    at.y += (id === "pot" ? 0.136 : 0.086) * Math.sin(Math.PI * reach);
    if (id === "pot") at.z -= 0.069 * Math.sin(Math.PI * reach);
    else {
      const outside = step(f, 0.21, 0.72) * (1 - step(f, 0.72, 1));
      at.x -= 0.04 * outside;
      at.z -= 0.078 * outside;
      at.y += 0.006 * reach + 0.018 * outside;
    }
    const q = rightHome
      .q!.clone()
      .slerp(to.q.premultiply(A.group.quaternion.clone().invert()), reach);
    const target = clasp[id];
    const blend = (x: number, y: number) => x + (y - x) * close;
    return {
      ...rightHome,
      at,
      q,
      id: to.id,
      grip: {
        curl: readingGrip.curl.map((row, i) =>
          row.map((x, j) => blend(x, target.curl[i][j])),
        ),
        thumb: readingGrip.thumb.map((x, i) => blend(x, target.thumb[i])),
      },
      elbowPlane: 0.72 * (1 - reach),
      rollCenter: id === "cup" ? 78 * (1 - reach) : 78,
      pole: rightHome
        .pole!.clone()
        .lerp(
          id === "pot" ? new V(-0.59, -0.85, -0.33) : new V(-0.8, -0.63, -0.55),
          reach,
        ),
    };
  }

  const moving = book.getObjectByName("turningLeaf")!;
  // 先让靠手的页角微微卷起，拇指才能进入纸张下方。页背、页边和夹点使用同一段弯曲。
  function liftCorner(amount: number, point: V) {
    const pad = paper.contact;
    const base = book.worldToLocal(pad.corner.clone());
    const height = (x: number, z: number) =>
      amount * step(Math.abs(x), 0.117, 0.215) * step(z, 0.057, 0.15);
    for (const mesh of moving.children as Mesh[]) {
      if (Array.isArray(mesh.material) || mesh.material.transparent) continue;
      const p = mesh.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        p.setY(i, p.getY(i) + height(p.getX(i), p.getZ(i)));
      }
      p.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    }
    const dy = height(base.x, base.z);
    for (const p of [pad.front, pad.back, pad.corner, point]) p.y += dy;
  }

  // 左页交给左手、右页交给右手。在书脊处镜像同一个取页动作，保留实际纸张的夹点。
  function turnPage(o: State) {
    const kind = o.mode === "prev" ? "prev" : "next",
      from = kind === "prev" ? 1 : 0;
    const u = (o.t - seconds.approach) / seconds.turn,
      done = u >= 1;
    const t = done ? 0 : u <= 0 ? o.t / seconds.approach : 1 + u;
    if (u <= 0 || done) paper.rest(done ? 1 - from : from);
    const g = leaf.sample(kind, t, from);
    const curl = step(o.t, 0.96, 1.12) * (1 - step(o.t, 1.24, 1.46));
    if (curl) {
      if (u <= 0) paper.turn(from, from ? -1 : 1, 0, true);
      liftCorner(0.022 * curl, g.point);
    }
    const point = g.point.clone(),
      rotation = g.turn.clone();
    const mirror = (q: Q) => q.set(q.x, -q.y, -q.z, q.w);
    if (from) {
      point.x = 2 * bookX - point.x;
      mirror(rotation);
    }
    // 释放后的回程较长，放缓行至中段时的横向速度。
    const settle = step(g.free, 0.52, 0.84) * (1 - step(g.free, 0.84, 1));
    const freeTime =
      g.free +
      0.022 * Math.sin(2 * Math.PI * g.free) * Math.sin(Math.PI * g.free) -
      0.016 * settle;
    const pose = readingPose(
      A.group,
      { ...support, offset: new V() },
      "next",
      point,
      rotation,
      t,
      done ? 1 : freeTime,
      false,
      done,
      1,
      a.profile.dimensions.palm,
    );
    const reach = step(t, 0.37, 1) * (1 - freeTime);
    const R = pose.hands.R;
    R.at.addScaledVector(rightHome.at.clone().sub(ref.at), 1 - reach);
    R.at.y += 0.01 * step(o.t, 0.96, 1.16) * (1 - step(o.t, 1.22, 1.42));
    R.q!.slerp(rightHome.q!, 1 - step(reach, 0, 0.62));
    // 手臂越过桌板前抬肘，放开后再回到原外角。
    const lift = step(o.t, 0.38, 0.71) * (1 - step(o.t, 2.13, 2.43));
    const sweep = step(o.t, 1.42, 1.89) * (1 - step(o.t, 2.1, 2.38));
    R.pole = rightHome.pole!.clone();
    R.pole.y += 0.36 * lift + 0.28 * sweep;
    R.pole.z += 0.42 * lift;
    R.elbowPlane = 0.72 + 0.13 * reach;
    if (!reach) R.grip = readingGrip;
    else if (R.grip) {
      const shape = R.grip;
      const mix = step(reach, 0, 0.42);
      R.grip = {
        curl: readingGrip.curl.map((row, i) =>
          row.map((x, j) => x + (shape.curl[i][j] - x) * mix),
        ),
        thumb: readingGrip.thumb.map((x, i) => x + (shape.thumb[i] - x) * mix),
      };
    }
    const sign = from ? -1 : 1;
    support.twist = sign * pose.load * (3 + 7 * pose.across);
    support.advance = from ? 0 : pose.load * (0.08 + 0.16 * pose.across);
    if (from) {
      R.at.x *= -1;
      R.pole.x *= -1;
      mirror(R.q!);
      R.supportReach = leftHome.supportReach;
    }
    // 另一只手沿桌面稍稍撤开，等新页落平再贴回外角。
    const clear = step(o.t, 1.54, 1.97) * (1 - step(o.t, 2.57, 3.06));
    const home = from ? rightHome : leftHome;
    const free = { ...home, at: home.at.clone() };
    free.at.x += sign * 0.041 * clear;
    free.at.y += 0.007 * Math.sin(Math.PI * clear);
    run.releaseTime =
      seconds.approach +
      seconds.turn * (0.5 - Math.sin(Math.asin(1 - 2 * release[kind]) / 3));
    return {
      R: from ? free : R,
      L: from ? R : free,
      yaw: 3 + sign * (pose.across - 0.5) * 17 * pose.load,
    };
  }

  // 保持左手扶书。右手先收过桌沿，再下落到同侧大腿，沿原弧返回。
  function toLap(state: State): Contact {
    const t = state.t;
    const u = Math.min(t, 5 - t),
      back = step(u, 0.45, 1.32),
      lower = step(u, 1.17, 2.16),
      settle = step(u, 1.48, 2.14);
    const at = rightHome.at.clone().lerp(new V(-0.295, 0.801, 0.089), back);
    at.y +=
      0.065 * Math.sin(Math.PI * back) -
      (state.height === 180 ? 0.097 : 0.096) * lower;
    at.x += (state.height === 180 ? 0.081 : 0.09) * settle;
    at.z += 0.055 * settle;
    const q = rightHome
      .q!.clone()
      .slerp(
        frame(new V(0.56, -0.015, 1), new V(0.22, -1, 0)).multiply(
          palm.clone().invert(),
        ),
        back,
      )
      .slerp(
        frame(
          new V(0.29, state.height === 180 ? 0.002 : 0.019, 1),
          new V(0.225, -1, 0),
        ).multiply(palm.clone().invert()),
        lower,
      );
    const ease = step(u, 0.59, 1.24);
    const relaxed = [
      [6, 16, 22, -2],
      [7, 17, 22, 0],
      [10, 21, 26, 2],
      [13, 24, 31, 4],
    ];
    const thumb = [-7, -12, 6, 5, 1, 0, 6, 0, 0];
    return {
      ...rightHome,
      at,
      q,
      pole: rightHome
        .pole!.clone()
        .lerp(new V(-1, -0.82, -0.53), back)
        .lerp(new V(-0.68, -1, -0.83), lower),
      grip: {
        curl: readingGrip.curl.map((row, i) =>
          row.map((x, j) => x + (relaxed[i][j] - x) * ease),
        ),
        thumb: readingGrip.thumb.map((x, i) => x + (thumb[i] - x) * ease),
      },
    };
  }

  function sample(state: State) {
    const o = deskPhase(state);
    const f = Math.max(0, Math.min(o.t, 6 - o.t, 3));
    let L = leftHome,
      R = rightHome,
      yaw = 3,
      // 颈部延续前倾的胸廓，眼位独自对准书面，给下颌留出空间。
      pitch = 21;
    const look = new V(bookX + 0.007, deskY + 0.02, bookZ + 0.069);
    support.twist = 0;
    support.advance = 0;
    kit.pot.position.copy(potHome);
    kit.pot.rotation.set(0, potYaw, 0);
    kit.cup.position.copy(cupHome);
    kit.cup.rotation.set(0, cupYaw, 0);
    tilt = atLips = 0;
    drink.stream.visible = false;
    drink.liquid.rotation.y = -cupYaw;
    // 用绝对时间重建液量，回拖、循环、多视角不会多倒一杯水。
    const film = state.mode === "readingTea";
    const pourTime = film
      ? state.t - cycle.pot
      : o.mode === "pot"
        ? o.t
        : o.mode === "cup"
          ? 6
          : 0;
    const sipTime = film ? state.t - cycle.cup : o.mode === "cup" ? o.t : 0;
    drink.state.reset();
    drink.state.sip(25);
    drink.state.pour(36 * step(pourTime, 2.47, 3.53));
    drink.state.sip(36 * step(sipTime, 2.65, 3.37));
    if (o.mode === "pot" || o.mode === "cup") {
      id = o.mode;
      const lift = step(f, 1, 2.05);
      const reach = step(f, 0, 1);
      const glance = step(f, 0, 0.84);
      paper.rest(0);
      if (id === "pot") {
        const tip = step(f, 2, 2.95);
        const angle = pourAngle(drink.state.pot) * tip;
        turn
          .setFromAxisAngle(up, potYaw + 0.34 * lift + 0.08 * tip)
          .multiply(new Q().setFromAxisAngle(front, angle))
          .multiply(
            new Q().setFromAxisAngle(X, 0.405 * Math.min(1, angle / 0.72)),
          );
        const lip = potLip.clone().applyQuaternion(turn);
        const top = cupHome
          .clone()
          .add(new V(0.021, 0.184 - 0.042 * tip, 0.001))
          .sub(lip);
        point.copy(potHome).lerp(top, lift);
        point.y += 0.058 * Math.sin(Math.PI * lift);
        drink.flow(lip.add(point), step(f, 2.47, 2.91), o.t);
        support.twist = -3 * reach;
        support.advance = 0.44 * reach;
        yaw = 3 - 20 * glance + 8 * lift;
        pitch -= 4 * glance - 3 * lift;
        look.lerp(potHome, glance * 0.8).lerp(cupHome, lift * 0.85);
      } else {
        // 先看杯、抬头、对唇，再绕杯沿倾杯。落杯后目光才回到字面。
        const head = step(f, 1.08, 2.68),
          drinkTilt = step(f, 2.44, 2.93);
        atLips = step(f, 1.74, 2.48);
        pitch -= 2 * glance + 14 * head + 8 * drinkTilt;
        yaw = 3 - 19 * glance + 16 * head;
        support.twist = -1.6 * reach * (1 - head);
        support.advance = reach * (0.27 - 0.14 * head);
        tilt = sipAngle(drink.state.cup) * drinkTilt;
        const cupTurn = cupYaw + 1.1 * lift + 0.35 * step(f, 2, 2.5);
        turn
          .setFromAxisAngle(up, cupTurn)
          .premultiply(new Q().setFromAxisAngle(X, tilt));
        drink.liquid.rotation.y = -cupTurn;
        const rim = new V(0, 0.072, 0.045).applyAxisAngle(X, tilt);
        const mouth = A.hold().add(new V(-0.024, -0.081, -0.048));
        point
          .copy(cupHome)
          .lerp(mouth.clone().add(new V(0.07, -0.13, -0.213)), lift);
        point.y += 0.046 * Math.sin(Math.PI * lift);
        point.lerp(mouth.sub(rim), step(f, 1.85, 2.48));
        look
          .lerp(cupHome, 0.88 * glance)
          .lerp(new V(center, 1.065, 0.783), head);
      }
      kit[id].position.copy(point);
      kit[id].quaternion.copy(turn);
      R = pick(f);
    } else if (o.mode === "read" || o.mode === "readLap") {
      paper.rest(0);
      if (o.mode === "readLap") R = toLap(o);
    } else {
      ({ L, R, yaw } = turnPage(o));
    }
    drink.update(0, tilt);
    A.sampleTime(state.t);
    a.setOutfit("clothed");
    a.sample({ clip: "idle", support, hands: { L, R }, yaw, pitch }, state.t);
    wrist.copy(R.at);
    A.outfit();
    eye.position.copy(a.eye());
    eye.lookAt(look);
    eye.updateMatrixWorld();
    return o;
  }

  return {
    sample,
    table,
    chair,
    book,
    cup: kit.cup,
    pot: kit.pot,
    saucer: kit.saucer,
    get vessel() {
      return kit[id];
    },
    get atLips() {
      return atLips;
    },
    get liquid() {
      return drink.state.snapshot();
    },
    rim: () =>
      new V(0, 0.072, 0.045).applyAxisAngle(X, tilt).add(kit[id].position),
    place: (offset = new V()) => kit[id].position.copy(point).add(offset),
    edge: table.position.z + 0.4,
    deskY,
    // 杯耳坐标系与杯身有独立偏航。依次定义拇、食、中、无名与小指的远节关节和指腹参考点，单位毫米。
    grip(k: number) {
      const cup = [
        [76, 73, 22, 64, 73, 6],
        [56, 47, -12, 55, 45, 7],
        [61, 24, -14, 56, 16, 5],
        [79, 25, -22, 78, 22, -5],
        [94, 17, -24, 90, 14, -7],
      ];
      const pot = [
        [93, 122, 15, 79, 118, 4],
        [90, 89, -14, 94, 82, 5],
        [96, 71, -14, 97, 68, 7],
        [99, 53, -13, 99, 51, 6],
        [112, 32, -14, 111, 31, 2],
      ];
      const points = (id === "cup" ? cup : pot)[k];
      return [0, 3].map((i) => {
        const p = new V().fromArray(points, i).multiplyScalar(0.001);
        if (id === "cup") p.applyAxisAngle(new V(0, 1, 0), -0.28);
        return kit[id].localToWorld(p);
      });
    },

    error: () => a.rig.pos("HandR").distanceTo(wrist) * 1000,
    dispose() {
      drink.dispose();
      resources.dispose();
    },
  };
}
