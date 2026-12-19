import * as T from "three";
import { fingers } from "../../src/character-core/digits";
import { rehearsal } from "../../src/lab/figure/session";
import { Assets } from "../../src/startup/resources";
// 在阅读姿势下按掌侧实际皮肤拟合桌面，输出各指的最小高度。
export async function solve() {
  const run = await rehearsal(
    new T.Scene(),
    { compileAsync: async () => {} },
    "balanced",
    "read",
    false,
    new Assets(),
  );
  run.sample(1.4);
  const a = run.a,
    m = a.meshes.find((o) => o.name === "Arms"),
    v = new T.Vector3();
  const bones = m.skeleton.bones.map((o) => o.name);
  const g = {
    curl: [
      [6, 13, 19, -6],
      [6, 11, 16, -1],
      [8, 13, 17, 3],
      [10, 16, 24, 7],
    ],
    thumb: [-9, -12, 3, 5, 3, 0, 6, 0, 0],
  };
  const result = [];
  for (let j = 1; j <= 5; j++) {
    const arr = j === 1 ? g.thumb : g.curl[j - 2],
      rest = [...arr],
      ids = [];
    const attr = m.geometry.attributes.skinIndex;
    for (let i = 0; i < attr.count; i++)
      if (bones[attr.getX(i)].match("^D" + j + ".R")) ids.push(i);
    function value() {
      fingers(a.rig, "R", a.state.limbs.R.q, 5, 1, g);
      a.bones.HandR.updateMatrixWorld(true);
      let gap = 1000;
      for (const i of ids) {
        m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
        gap = Math.min(gap, (v.y - 0.76) * 1000);
      }
      return {
        gap,
        cost:
          (gap - 0.8) ** 2 +
          0.03 * arr.reduce((s, n, i) => s + (n - rest[i]) ** 2, 0),
      };
    }
    const before = value();
    let best = before;
    for (const step of [5, 4, 3, 2, 1, 0.6, 0.35, 0.15, 0.06]) {
      for (let i = 0; i < arr.length; i++)
        for (const sign of [-1, 1]) {
          const prev = arr[i];
          arr[i] += step * sign;
          const test = value();
          if (test.cost < best.cost) best = test;
          else arr[i] = prev;
        }
    }
    result.push({ before, best });
  }
  run.dispose();
  return [g, result];
}
