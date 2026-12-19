// 只在离线标定中调整指节，避免运行时迭代。约束机身表面距离与各指包覆深度。
import * as T from "three";
import { fingers } from "../../src/character-core/digits";
import { rehearsal } from "../../src/lab/figure/session";
import { Assets } from "../../src/startup/resources";
export async function solve() {
  const run = await rehearsal(
    new T.Scene(),
    { compileAsync: async () => {} },
    "balanced",
    "seatPhone",
    false,
    new Assets(),
  );
  run.sample(run.start);
  const a = run.a,
    m = a.meshes.find((o) => o.name === "Arms"),
    inv = run.device.root.matrixWorld.clone().invert(),
    v = new T.Vector3();
  const bones = m.skeleton.bones.map((o) => o.name);
  const g = {
    curl: [
      [15.15, 18.97, 69.35, 5.22],
      [-3.19, 44.11, 136.83, -0.38],
      [-6.6, 41.31, 135.61, -0.91],
      [-8, 68.38, 142.36, -1.7],
    ],
    thumb: [-1.26, 2.7, -7.19, -0.45, 4.03, 2.88, 5.38, -9.8, 0.69],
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
      fingers(a.rig, "R", a.state.limbs.R.q, 8, 1, g);
      a.bones.HandR.updateMatrixWorld(true);
      let gap = 1000,
        ex = 0,
        tip = 0;
      for (const i of ids) {
        m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
        const x = Math.abs(v.x) - 35.9,
          y = Math.abs(v.y) - 74.8,
          z = Math.abs(v.z) - 4.45;
        const d =
          Math.hypot(Math.max(0, x), Math.max(0, y), Math.max(0, z)) +
          Math.min(0, Math.max(x, y, z));
        gap = Math.min(d, gap);
        ex = Math.max(j === 5 ? -v.y : j === 1 ? v.x : -v.x, ex);
        if (j === 1 && v.y > 0) tip = Math.max(tip, v.y);
      }
      const dest = [0, 51, 43, 50, 46, 88][j];
      const cost =
        20 * (gap - 0.35) ** 2 +
        (ex - dest) ** 2 +
        0.065 * arr.reduce((s, n, i) => s + (n - rest[i]) ** 2, 0) +
        (j === 1 ? (tip - 20) ** 2 * 0.4 : 0);
      return { gap, ex, tip, cost };
    }
    const before = value();
    let best = before;
    for (const step of [5, 3, 2, 1, 0.6, 0.35, 0.15, 0.06]) {
      for (let i = 0; i < arr.length; i++)
        for (let k = 0; k < arr.length; k++)
          for (const sign of [-1, 1]) {
            const prev = [...arr];
            arr[i] += step * sign;
            if (k !== i) arr[k] -= step * sign;
            const test = value();
            if (test.cost < best.cost) best = test;
            else arr.splice(0, arr.length, ...prev);
          }
    }
    result.push({ before, best });
  }
  run.dispose();
  return [g, result];
}
