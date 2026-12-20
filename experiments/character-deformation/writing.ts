import { V, Q, frame, palm, step, up } from "../../src/character-core/rig";
import type { rehearsal } from "../../src/lab/figure/session";
type Scene = Awaited<ReturnType<typeof rehearsal>>;

// 原钢笔在书的局部空间，移动握点时同步转动笔身，取放结束回到桌面原位。
export function writing(run: Scene) {
  const book = run.setup!.binding.book;
  const pen = book.getObjectByName("pen")!;
  const rest = pen.position.clone(),
    flat = pen.quaternion.clone();
  const hold = new V(0, -0.038, 0);
  const pivot = hold.clone().applyQuaternion(flat).add(rest);
  const writer = new Q().setFromUnitVectors(
    up,
    new V(0.44, 0.79, 0.25).normalize(),
  );
  const { a } = run;
  return {
    sample(t: number) {
      const u = Math.min(t, run.duration - t);
      const lift = step(u, 1.02, 1.71),
        reach = step(u, 0.06, 0.98);
      const pos = pivot
        .clone()
        .add(new V(0.053, 0.092, -0.074).multiplyScalar(lift));
      pos.y += Math.sin(Math.PI * lift) * 0.036;
      pen.quaternion.copy(flat).slerp(writer, lift);
      pen.position.copy(pos).sub(hold.clone().applyQuaternion(pen.quaternion));
      const sample = a.sample;
      try {
        a.sample = (pose, time, dt) => {
          if (!pose.support) return sample(pose, time, dt);
          const at = a.root.worldToLocal(book.localToWorld(pos.clone()));
          const forward = new V(0.44, 0.01, 0.9).normalize();
          const normal = new V(-0.63, 0.96, 0.12).normalize();
          const q = frame(forward, normal.negate()).multiply(
            palm.clone().invert(),
          );
          at.add(new V(-0.075, 0.061, -0.091));
          return sample(
            {
              ...pose,
              hands: {
                ...pose.hands,
                R: {
                  at,
                  q,
                  id: 4,
                  pole: new V(-1, -0.74, -0.22),
                  arc: new V(-0.04, 0.13, 0.07),
                  weight: reach,
                },
              },
            },
            time,
            dt,
          );
        };
        run.sample(t);
      } finally {
        a.sample = sample;
      }
    },
    points(k: number) {
      // 三点握笔。拇指对掌，食指压上侧，中指托住下侧。
      const offsets = [
        [0, 0.013, 0.012],
        [0, 0.004, -0.014],
        [0, 0.008, 0.014],
      ];
      const local = hold.clone().add(new V().fromArray(offsets[k]));
      if (k === 0) local.x = -0.009;
      if (k === 2) local.x = 0.008;
      const pad = a.root.worldToLocal(pen.localToWorld(local));
      const axis = up
        .clone()
        .applyQuaternion(pen.getWorldQuaternion(new Q()))
        .transformDirection(a.root.matrixWorld.clone().invert());
      return [
        pad
          .clone()
          .addScaledVector(axis, 0.014)
          .add(new V(-0.01, 0.008, -0.006)),
        pad,
      ];
    },
  };
}
