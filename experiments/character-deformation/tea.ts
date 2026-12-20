import { Group } from "three";
import { motion, props } from "../../src/life/motion";
import { Assets } from "../../src/startup/resources";
import { palette } from "../../src/rendering/palette";
import { desk } from "../../src/world/cabin";
import type { rehearsal } from "../../src/lab/figure/session";

// 从既有生活动作取目标和杯壶姿态。允许随意反拖，不在对照列间反复转移物件所有权。
export async function teaTrial(
  run: Awaited<ReturnType<typeof rehearsal>>,
  id: "cup" | "pot",
) {
  const { A, room, eye } = run;
  const resources = new Assets();
  const k = await palette(resources);
  desk(room, k);
  const hidden = new Group();
  hidden.visible = false;
  room.add(hidden);
  const kit = props(room, k, hidden);
  const controller = motion(undefined, kit, A);
  run.sample(0);
  controller.begin(id, eye.position, eye.quaternion, true);
  run.keys.splice(
    0,
    run.keys.length,
    [0, "接近"],
    [1, "握持"],
    [2, "提起"],
    [3, id === "cup" ? "饮茶" : "倒茶"],
    [5, "放回"],
  );
  return {
    sample(t: number) {
      const f = Math.max(0, Math.min(t, 6 - t, 3));
      controller.pose(
        id,
        id === "cup" ? Math.min(f, 2) : f,
        Math.max(0, f - 2),
      );
      kit[id].position.copy(controller.point);
      kit[id].quaternion.copy(controller.turn);
      eye.position.copy(controller.body.eye);
      eye.quaternion.copy(controller.body.rotation);
      eye.updateMatrixWorld();
    },
    error: () => controller.metrics().error * 1000,
    dispose() {
      controller.mount.removeFromParent();
      kit.drink.dispose();
      kit.paper.dispose();
      resources.dispose();
    },
  };
}
