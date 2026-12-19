import * as T from "three";
import { avatar } from "../../src/characters/game/avatar";
import { watch } from "../../src/hands/watch";
import { phone } from "../../src/phone/model";
// 单独测试几何解算。无 WebGL 上下文，不计入帧率或画面验收。
export async function check(id) {
  const piece = watch(),
    device = phone(Date.now, () => {}),
    scene = new T.Scene(),
    cam = new T.PerspectiveCamera(51, 16 / 9, 0.012, 300);
  const walk = {
    p: { x: 2.5, z: 2.5 },
    speed: 0,
    seated: true,
    support: { sitting: 1, route: 0, eye: 0, bank: false },
  };
  cam.rotation.set(-0.241, 0, 0, "YXZ");
  const A = await avatar(
    id,
    scene,
    { compileAsync: async () => {} },
    cam,
    { walk },
    { piece, device },
    new AbortController().signal,
  );
  const a = A.actor,
    result = {};
  for (const seated of [true, false]) {
    walk.seated = seated;
    walk.support.sitting = +seated;
    for (const mode of ["phone", "watch"]) {
      cam.rotation.set(-0.241, 0, 0, "YXZ");
      A.update(0.05);
      A.saveView();
      let points = [],
        prev = {},
        spikes = [],
        error = [0, 0],
        maxTouch = 0,
        screen = [];
      function frame(k, tap, t) {
        A.update(0.05, mode, k, tap ? { tap, t } : undefined);
        for (const [name, b] of Object.entries(a.bones)) {
          const ang = Math.round(
            57.3 * (prev[name]?.angleTo(b.quaternion) || 0),
          );
          if (ang > 43) spikes.push([k, t, name, ang]);
          prev[name] = b.quaternion.clone();
        }
        for (const [i, s] of ["L", "R"].entries()) {
          const h = a.state.limbs[s];
          error[i] = Math.max(
            error[i],
            Math.round(h.hand.distanceTo(h.goal) * 10000) * 0.1,
          );
        }
        if (t !== undefined && tap.x === 40 && t <= 0.5) {
          const h = a.state.limbs.L,
            rel = a.rig.delta.ForeL.clone().invert().multiply(h.q);
          points.push([
            Math.round(2 * Math.atan2(rel.y, rel.w) * 57.3),
            ...[a.rig.pos("UpperL"), h.elbow, h.hand].map((v) =>
              v.toArray().map((c) => Math.round(c * 1000)),
            ),
          ]);
        }
        if (t === 0.5) maxTouch = Math.max(maxTouch, A.touchError() * 1000);
      }
      for (let i = 0; i <= 20; i++) {
        frame(i / 20);
        if (mode === "phone") {
          const v = device.root.getWorldPosition(new T.Vector3()).project(cam);
          screen.push([Math.round((1 + v.x) * 50), Math.round((1 - v.y) * 50)]);
        }
      }
      if (mode === "phone")
        for (const x of [40, 170, 300])
          for (const y of [60, 360, 660]) {
            for (let i = 0; i <= 12; i++)
              frame(1, { x, y, thumb: false }, i / 12);
          }
      for (let i = 19; i >= 0; i--) frame(i / 20);
      result[(seated ? "desk" : "stand") + mode] = {
        error,
        maxTouch,
        screen,
        spikes,
        points,
      };
      A.restoreView();
    }
  }
  A.dispose();
  return result;
}
