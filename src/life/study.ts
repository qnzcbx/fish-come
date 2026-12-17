import * as T from "three";
import type { Hold } from "../phone/hold";
import { palette } from "../rendering/palette";
import { batch, box, group } from "../model";
import { radioBody } from "../world/room";
import { motion, props, type Task } from "./motion";

export const studies = [
  "茶杯握持",
  "拿杯归位",
  "饮茶",
  "茶壶握持",
  "倒茶",
  "翻页",
  "捏住页角",
  "收音旋钮",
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
    [2.61, 0.84, 0.277, 0.26, 0.24, 0.45],
    [2.474, 1.01, 0.433, -0.22, 0.26, 0.94],
    [1.906, 0.878, 0.4, 0, 0.87, 0.63],
    [1.903, 1.002, 0.54, -0.16, 0.12, 0.3],
    [2.165, 0.86, 0.45, -0.24, 0.24, 0.34],
  ];
  let live = false;
  function restore() {
    for (const id of ["cup", "pot"] as const)
      if (p[id].parent === m.mount) m.transfer(id, false);
  }
  function frame(i: number, u: number, debug: boolean) {
    restore();
    const on = i >= 0;
    root.visible = on;
    sk.visible = on && debug;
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
    const dial = i === 7;
    body.visible = dial;
    table.visible = true;
    p.cup.visible =
      p.saucer.visible =
      p.pot.visible =
      p.mat.visible =
      p.book.visible =
        !dial;
    const id: Task = i < 3 ? "cup" : i < 5 ? "pot" : dial ? "tune" : "next";
    const t = [
      1,
      u < 0.5 ? u * 4 : 4 - 4 * u,
      2,
      1,
      Math.min(3, Math.min(u, 1 - u) * 8),
      Math.min(2, u * 3),
      1 + u,
      1,
    ][i];
    const sip = i === 2 ? Math.min(1, 2.5 * Math.min(u, 1 - u)) : 0;
    const pour = i === 4 ? T.MathUtils.smoothstep(u, 0.28, 0.72) : 0;
    const amount =
      i === 4
        ? 42 + 136 * pour
        : i === 2
          ? 175 - 52 * T.MathUtils.smoothstep(u, 0.4, 0.65)
          : 175;
    drink.state.reset();
    const diff = amount - drink.state.cup;
    if (diff > 0) drink.state.pour(diff);
    else drink.state.sip(-diff);
    radio.pose(3, 2 * u);
    if (id === "cup" || id === "pot") m.pose(id, 1, eye, 0, 0, 0);
    if (t < 1) paper.rest(0);
    if (t >= 1 && (id === "cup" || id === "pot")) m.transfer(id, true);
    p.mat.visible = id !== "pot" || t <= 1;
    const tilt = m.pose(id, t, eye, 0, sip, 0, dial ? 0.45 - u * 0.9 : 0);
    drink.update(0, tilt, 0, i === 4);
    drink.flow(m.out, i === 4 ? T.MathUtils.smoothstep(t, 2.5, 3) : 0, u);
    if (i !== 5 && i !== 6) paper.rest(0);
    if (i === 5 && u > 2 / 3) {
      paper.rest(1);
      h.held.visible = false;
    }
    return views[i];
  }
  root.visible = false;
  return {
    frame,
    root,
    m,
    p,
    sk,
    dispose() {
      restore();
      sk.dispose();
      paper.dispose();
      drink.dispose();
    },
  };
}
