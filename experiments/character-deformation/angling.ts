import { sampleAction } from "../../src/characters/angler/actions";
import { offset, rodLocal, stroke } from "../../src/characters/angler/contacts";
import {
  axis,
  X,
  up,
  step,
  type V,
  type Q,
} from "../../src/character-core/rig";
import { gear } from "../../src/rod/model";
import { Tackle, pole } from "../../src/rod/physics";
import { disposeTree } from "../../src/character-core/assets";
import type { rehearsal } from "../../src/lab/figure/session";

export const fishing = {
  unfold: "双手展竿与调握",
  fold: "双手收竿",
  castLine: "抛投 · 动作试验",
  drawLine: "提线与回收 · 动作试验",
};
export function angling(
  run: Awaited<ReturnType<typeof rehearsal>>,
  mode: keyof typeof fishing,
) {
  const { a, A } = run;
  const rod = new Tackle(),
    mesh = gear(run.room.parent as import("three").Scene, rod);
  A.group.add(mesh.root);
  mesh.rigging.air.visible = false;
  const dual = mode === "unfold" || mode === "fold";
  const id = dual ? (mode === "unfold" ? 8 : 10) : 9;
  return {
    sample(t: number) {
      const layer = sampleAction(id, t);
      const R = layer.hands.R!;
      if (!dual) {
        // 手竿没有卷线器。由腰胸转向引导提竿与前送，保留原竿柄相对掌心的变换。
        const cast = mode === "castLine";
        const prep = step(t, 0.18, 1.78),
          release = step(t, 1.65, 2.47),
          follow = step(t, 2.35, 3.05);
        const recover = step(t, 3.12, 5.84),
          lift = step(t, 0.28, 2.67) * (1 - step(t, 3.18, 5.76));
        const pull = cast ? prep - release : lift,
          push = cast ? release - recover : 0;
        const pitch = cast
          ? 66 * pull - 14 * push + 8 * (follow - recover)
          : 44 * lift;
        layer.yaw = -6 - 9 * pull + 7 * push;
        R.at.x += -0.064 * pull + 0.035 * push;
        R.at.y += 0.268 * pull + 0.096 * push;
        R.at.z += -0.188 * pull + 0.023 * push;
        R.q!.premultiply(axis(X, -pitch));
      }
      a.sample(layer, t);
      A.outfit();
      run.eye.position.copy(a.eye());
      const hand = a.state.limbs.R;
      const dir = rod.axis.copy(rodLocal(id)).applyQuaternion(hand.q);
      rod.side.copy(up).cross(dir).normalize();
      rod.base
        .copy(hand.hand)
        .add(offset(id).applyQuaternion(hand.q))
        .addScaledVector(dir, -pole.grip);
      rod.extension = dual
        ? (stroke(id, t) * 0.072) /
          (3 *
            (pole.sections[3][2] -
              pole.sections[2][2] -
              pole.sections[3][1] +
              pole.sections[2][1]))
        : 1;
      rod.reset();
      rod.step(1 / 120);
      mesh.update(0, 1, 0);
    },
    dispose() {
      mesh.rigging.dispose();
      disposeTree(mesh.root);
    },
  };
}

// 使用渔竿实际抓握点建立圆柱坐标系。食指略向前引，另三指交错包住直径约 28 mm 的手柄。
export function rodGrip(mode: string, hand: { hand: V; q: Q }) {
  const dual = mode === "unfold" || mode === "fold";
  if (!dual && !["rod", "rodWatch", "castLine", "drawLine"].includes(mode))
    return;
  const id = dual ? 8 : 9;
  const z = rodLocal(id).applyQuaternion(hand.q);
  const x = X.clone().applyQuaternion(hand.q).projectOnPlane(z).normalize();
  const y = z.clone().cross(x);
  const grip = offset(id).applyQuaternion(hand.q).add(hand.hand);
  const local = (u: number, v: number, w: number) =>
    grip
      .clone()
      .addScaledVector(x, u / 1000)
      .addScaledVector(y, v / 1000)
      .addScaledVector(z, w / 1000);
  const ends = [
    [14, 20, 36, 24, 3, 42],
    [-3, -23, 63, 15, -19, 66],
    [12, -22, 31, 24, -6, 30],
    [17, -18, 8, 24, 0, 7],
    [18, -15, -18, 24, 0, -19],
  ];
  return {
    wrist: dual ? local(-6, 13, 5).sub(grip) : local(-3, 5, -4).sub(grip),
    sites(k: number) {
      const [a, b, c, d, e, f] = ends[k];
      return [local(a, b, c), local(d, e, f)];
    },
  };
}
