import * as T from "three";
import type { Hold } from "../phone/hold";
import { palette } from "../rendering/palette";
import { batch, box, group } from "../model";
import { radioBody } from "../world/room";
import { journalR1, journalShift, journalZ, teaSeat, teaR1 } from "./layout";
import type { ClothMode } from "../hands/elbow";
import { pourRate } from "./brew";
import { legacy } from "./legacy";
import {
  reachTime,
  returnTime,
  smooth,
  motion,
  props,
  type Task,
} from "./motion";

export const studies = [
  "茶杯握持",
  "拿杯归位",
  "饮茶",
  "茶壶握持",
  "倒茶",
  "正向翻页",
  "捏住页角",
  "收音旋钮",
  "反向翻页",
  "袖管屈肘",
];
export async function study(scene: T.Scene, h: Hold) {
  const k = await palette(),
    root = group(scene, "study"),
    body = group(root, "radio", 2, 0.76, 0.27);
  radioBody(body, k);
  batch(body);
  const p = props(root, k, body),
    m = motion(h, p);
  const table = box(root, k.oak, 2, 0.737, 0.445, 1.7, 0.046, 0.89, 0.006);
  const sk = new T.SkeletonHelper(h.hand.upper);
  scene.add(sk);
  sk.visible = false;
  const { drink, radio, paper } = p;
  const eye = new T.Vector3(1.9, 1.163, 1.418);
  const views = [
    [2.383, 0.82, 0.44, -0.068, 0.18, 0.253],
    [2.23, 0.902, 0.767, -0.41, 0.33, 0.81],
    [1.944, 1.035, 1.182, -0.31, 0.105, 0.34],
    [2.626, 0.841, 0.277, 0.23, 0.112, -0.228],
    [2.474, 1.01, 0.433, -0.22, 0.26, 0.94],
    [1.906, 0.878, 0.4, 0, 0.87, 0.63],
    [2.126, 0.799, 0.545, -0.115, 0.13, 0.23],
    [2.165, 0.86, 0.45, -0.24, 0.24, 0.34],
  ];
  let live = false;
  function restore() {
    for (const id of ["cup", "pot"] as const)
      if (p[id].parent === m.mount) m.transfer(id, false);
  }
  function layout(prior: boolean) {
    p.book.position.z = prior ? journalR1 : journalZ;
    const model = prior ? teaR1 : teaSeat;
    for (const id of ["cup", "pot"] as const) {
      const { x, z, yaw } = model[id],
        o = p[id];
      o.position.x = x;
      o.position.z = z;
      o.rotation.y = yaw;
      const support = id === "cup" ? p.saucer : p.mat;
      support.position.x = x;
      support.position.z = z;
      m.home[id].copy(o.position);
      m.rest[id].copy(o.quaternion);
    }
  }
  layout(true);
  const old = legacy(h, p);
  layout(false);
  const rightViews = views.map((v) => v.slice());
  for (const i of [5, 6]) rightViews[i][2] += journalShift;
  rightViews[0] = [2.325, 0.823, 0.61, -0.116, 0.132, 0.23];
  rightViews[3] = [2.534, 0.84, 0.54, 0.264, 0.135, -0.094];
  rightViews[2] = [1.976, 1.049, 1.21, -0.29, 0.128, 0.34];
  rightViews[4] = [2.384, 0.996, 0.54, -0.23, 0.28, 0.92];
  const hinge = new T.Vector3(2.28, 1, 0.76),
    Z = new T.Vector3(0, 0, 1),
    X = new T.Vector3(1, 0, 0);
  const twist = new T.Quaternion();
  function flexion(u: number, mode: ClothMode, axial: number) {
    const a = m.arm;
    a.root.position.copy(hinge);
    a.upper.position.set(-298, 0, 0);
    a.upper.quaternion.identity();
    a.fore.quaternion
      .setFromAxisAngle(Z, (u * 135 * Math.PI) / 180)
      .multiply(twist.setFromAxisAngle(X, (axial * Math.PI) / 180));
    for (let j = 1; j <= 4; j++) a.bones[j].quaternion.identity();
    h.clothFit?.update(mode);
    a.root.updateMatrixWorld(true);
  }
  const overlay = new T.Group();
  scene.add(overlay);
  const dots = [
    0xc79337, 0x26a37e, 0x26a37e, 0x26a37e, 0xec5474, 0x2e98d0, 0xefaf36,
    0xef6436,
  ].map((color, i) => {
    const dot = new T.Mesh(
      new T.SphereGeometry(i > 5 ? 0.0026 : 0.007, 12, 8),
      new T.MeshBasicMaterial({ color, depthTest: false, depthWrite: false }),
    );
    dot.renderOrder = 102;
    overlay.add(dot);
    return dot;
  });
  function axis() {
    const a = new T.AxesHelper(0.05);
    a.material.depthTest = a.material.depthWrite = false;
    a.renderOrder = 101;
    overlay.add(a);
    return a;
  }
  const grip = axis(),
    page = axis();
  const lines = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({
      vertexColors: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  lines.geometry.setAttribute(
    "position",
    new T.Float32BufferAttribute(new Float32Array(30), 3),
  );
  lines.geometry.setAttribute(
    "color",
    new T.Float32BufferAttribute(
      [0xc79337, 0x26a37e, 0x26a37e, 0x2e98d0, 0xec5474].flatMap((c) => {
        const rgb = new T.Color(c).toArray();
        return [...rgb, ...rgb];
      }),
      3,
    ),
  );
  lines.frustumCulled = false;
  lines.renderOrder = 100;
  overlay.add(lines);
  const temp = new T.Vector3(),
    basis = new T.Matrix4(),
    forward = new T.Vector3(0, 1, 0);
  const pads = [11, 14].map((b) => {
    const list: number[] = [],
      idx = m.arm.skin.geometry.attributes.skinIndex;
    for (let j = 0; j < idx.count; j++) if (idx.getX(j) === b) list.push(j);
    return list;
  });
  function show(id: Task, compare: boolean) {
    const src = compare ? old : m;
    const [chest, S, E, W, goal, pole] = dots.map((o) => o.position);
    m.arm.upper.getWorldPosition(S);
    m.arm.fore.getWorldPosition(E);
    m.arm.wrist.getWorldPosition(W);
    goal.copy(src.wrist);
    chest.copy(m.body.chest);
    pole
      .copy(compare ? temp.subVectors(E, S).normalize() : m.body.pole)
      .multiplyScalar(0.18)
      .add(S);
    const pos = lines.geometry.attributes.position;
    [chest, S, S, E, E, W, S, pole, W, goal].forEach((v, i) =>
      pos.setXYZ(i, v.x, v.y, v.z),
    );
    pos.needsUpdate = true;
    grip.quaternion.copy(src.turn);
    grip.position
      .set(
        ...((id === "cup"
          ? [0.068, 0.05, 0]
          : id === "pot"
            ? [0.119, 0.078, 0]
            : [0, 0, 0]) as [number, number, number]),
      )
      .applyQuaternion(src.turn)
      .add(src.point);
    page.visible = id === "next" || id === "prev";
    if (page.visible) {
      const { corner, tangent, inward, normal } = paper.contact;
      page.position.copy(corner);
      page.quaternion.setFromRotationMatrix(
        basis.makeBasis(tangent, normal, temp.copy(inward).negate()),
      );
    }
    const skin = m.arm.skin;
    m.arm.root.updateMatrixWorld(true);
    pads.forEach((ids, i) => {
      let d = Infinity;
      for (const j of ids) {
        skin.getVertexPosition(j, temp).applyMatrix4(skin.matrixWorld);
        const gap = temp.distanceToSquared(grip.position);
        if (gap < d) {
          d = gap;
          dots[6 + i].position.copy(temp);
        }
      }
    });
  }
  const rotation = new T.Quaternion(),
    start = new T.Vector3(),
    view = new T.Quaternion(),
    aim = new T.Vector3(),
    close = new T.Quaternion();
  const duration = [
    1,
    reachTime("cup") + 1.62 + returnTime("cup"),
    2.28,
    1,
    reachTime("pot") + 4.57 + returnTime("pot"),
    2.98,
    1.35,
    0.52,
    2.98,
    3,
  ];
  function frame(
    i: number,
    u: number,
    debug: boolean,
    version = 0,
    standing = false,
    cloth: ClothMode = "corrected",
    axial = 75,
  ) {
    restore();
    const on = i >= 0;
    root.visible = on;
    sk.visible = overlay.visible = on && debug;
    if (!on) {
      if (live) {
        h.resetGrip();
        m.arm.root.position.setScalar(0);
        h.device.root.visible = true;
      }
      live = false;
      return;
    }
    live = true;
    h.held.visible = true;
    h.device.root.visible = false;
    const compare = version === 2,
      prior = version !== 0;
    if (i === 9) {
      root.visible = overlay.visible = false;
      flexion(u, prior ? "r1" : cloth, axial);
      eye.copy(hinge).add(temp.set(0, 0, 0.56));
      rotation.identity();
      return [2.28, 1, 0.76, 0, 0, 0.63];
    }
    layout(prior);
    if (compare) h.clothFit?.select("r1");
    const dial = i === 7,
      reverse = i === 8;
    body.visible = dial;
    table.visible = true;
    p.cup.visible =
      p.saucer.visible =
      p.pot.visible =
      p.mat.visible =
      p.book.visible =
        !dial;
    const id: Task =
      i < 3 ? "cup" : i < 5 ? "pot" : dial ? "tune" : reverse ? "prev" : "next";
    const isPage = id === "prev" || id === "next",
      from = reverse ? 1 : 0;
    const sec = u * duration[i];
    const cycle = (peak: number) => {
      const after = sec - reachTime(id),
        left = duration[i] - sec;
      return Math.max(
        0,
        Math.min(
          peak,
          sec / reachTime(id),
          1 + after / 0.84,
          2 + (after - 0.84) / 0.86,
          left / returnTime(id),
          1 + (left - returnTime(id)) / 0.78,
        ),
      );
    };
    const done = isPage && i !== 6 && sec >= 2.21;
    const t =
      i === 1
        ? cycle(2)
        : i === 2
          ? 2
          : i === 4
            ? cycle(3)
            : i === 6
              ? 1 + u
              : isPage
                ? done
                  ? (duration[i] - sec) / 0.77
                  : sec < 0.86
                    ? sec / 0.86
                    : 1 + (sec - 0.86) / 1.35
                : 1;
    const sip = i === 2 ? Math.min(1, sec / 0.9, (2.28 - sec) / 0.83) : 0;
    const angle = dial ? 0.48 - 0.96 * smooth(u) : 0;
    drink.state.reset();
    drink.liquid.rotation.y = 0;
    if (i === 4) drink.state.sip(130 - 125 * smooth((sec - 2.68) / 1.6));
    if (i === 2)
      drink.state.sip(52 * T.MathUtils.clamp((sec - 0.9) / 0.55, 0, 1));
    radio.pose(3, 1 - angle / 1.2);
    paper.rest(done ? 1 - from : from);
    start.set(1.9, 1.163, 1.418);
    if (standing) start.set(isPage ? 1.94 : 2.46, 1.65, 1.28);
    if (dial) start.set(2, 1.58, 1.19);
    view.setFromRotationMatrix(
      basis.lookAt(start, aim.set(start.x, 0.814, standing ? 0.4 : 0), forward),
    );
    m.begin(id, start, view, !standing && !dial, prior);
    function sample(at: number, s: number) {
      m.body.update(at, s, done, done);
      if (!compare) {
        const tilt = m.pose(id, at, s, from, angle, done, done);
        eye.copy(m.body.eye);
        rotation.copy(m.body.rotation);
        return tilt;
      }
      if (isPage) {
        eye.set(1.906, 1.224, 0.737);
        aim.set(1.906, 0.836, 0.397);
      } else if (dial) {
        eye.set(2, 1.1, 0.935);
        aim.set(2, 0.883, 0.432);
      } else if (id === "cup") {
        eye.set(2.146, 1.153, 1.115);
        aim.set(2.31, 0.838, 0.466);
      } else {
        eye.set(2.297, 1.184, 1.065);
        aim.set(2.44, 0.964, 0.419);
      }
      close.setFromRotationMatrix(basis.lookAt(eye, aim, forward));
      const k = done ? 1 : smooth(at);
      eye.lerp(start, 1 - k);
      rotation.slerpQuaternions(view, close, k);
      if (id === "cup") {
        eye.lerp(
          temp.set(standing ? 2.34 : 2.032, standing ? 1.45 : 1.163, 1.241),
          smooth(at - 1),
        );
        rotation.slerp(
          close.setFromAxisAngle(temp.set(1, 0, 0), -0.333 - 0.112 * smooth(s)),
          smooth(at - 1),
        );
      }
      return old.pose(
        done ? (reverse ? "next" : "prev") : id,
        at,
        eye,
        0,
        s,
        done ? 1 - from : from,
        angle,
      );
    }
    if (t >= 1 && (id === "cup" || id === "pot")) {
      sample(1, 0);
      m.transfer(id, true);
    }
    p.mat.visible = !dial && (id !== "pot" || t <= 1);
    const tilt = sample(t, sip);
    drink.update(0, tilt, 0, i === 4 && t > 2.5);
    drink.flow(
      compare ? old.out : m.out,
      i === 4
        ? prior
          ? smooth((t - 2.53) / 0.47)
          : pourRate(t - 2, drink.state.pot)
        : 0,
      u,
    );
    if (debug) show(id, compare);
    return (prior ? views : rightViews)[reverse ? 5 : i];
  }
  root.visible = false;
  return {
    frame,
    flexion,
    eye,
    rotation,
    duration,
    root,
    m,
    p,
    sk,
    dispose() {
      restore();
      sk.dispose();
      scene.remove(sk, overlay);
      for (const dot of dots) {
        dot.geometry.dispose();
        dot.material.dispose();
      }
      grip.dispose();
      page.dispose();
      lines.geometry.dispose();
      lines.material.dispose();
      paper.dispose();
      drink.dispose();
    },
  };
}
