import { deskChairPull } from "./desk-cycle";
import * as T from "three";
import { chairSeat, occupiedZ } from "../../src/plan";
import type { Character } from "../../src/character-core";
import { disposeTree } from "../../src/character-core/assets";

export const endpoints = ["HandL", "HandR", "FootL", "FootR"];
export function targets(scene: T.Scene) {
  const root = new T.Group();
  scene.add(root);
  const ball = new T.SphereGeometry(0.009, 12, 8);
  const ring = new T.TorusGeometry(1, 0.014, 6, 48);
  const mats = [0x116e6b, 0xdc5820].map(
    (color) =>
      new T.MeshBasicMaterial({ color, depthTest: false, depthWrite: false }),
  );
  function mark(loop: boolean, index: number) {
    const m = new T.Mesh(loop ? ring : ball, mats[index]);
    m.layers.enable(2);
    m.renderOrder = 101 + index;
    if (loop) m.rotation.x = -Math.PI / 2;
    root.add(m);
    return m;
  }
  const points = endpoints.map(() => [mark(false, 0), mark(false, 1)]);
  const support = [mark(true, 0), mark(true, 0), mark(true, 0)];
  return {
    update(
      a: Character,
      show: boolean,
      seated: boolean,
      actual?: Record<string, T.Vector3>,
      goals?: Record<string, T.Vector3>,
      desk = false,
    ) {
      root.visible = show;
      if (!show) return;
      a.root.updateWorldMatrix(true, false);
      endpoints.forEach((n, i) => {
        const [target, measured] = points[i];
        target.position
          .copy(goals?.[n] ?? a.rig.pos(n))
          .applyMatrix4(a.root.matrixWorld);
        measured.position
          .copy(actual?.[n] ?? a.rig.pos(n))
          .applyMatrix4(a.root.matrixWorld);
        measured.scale.setScalar(0.62);
        if (i > 1) {
          support[i - 2].position.copy(target.position).setY(0.003);
          support[i - 2].scale.set(0.068, 0.129, 0.068);
        }
      });
      support[2].visible = seated;
      support[2].position.set(
        chairSeat.x,
        chairSeat.height + 0.002,
        occupiedZ + (desk ? deskChairPull : 0),
      );
      support[2].scale.setScalar(0.21);
    },
    dispose() {
      disposeTree(root);
    },
  };
}
