import * as T from "three";
import { rehearsal } from "../../src/lab/figure/session";
import { Assets } from "../../src/startup/resources";
import { down, palm } from "../../src/character-core/rig";
export async function measure([role, id]) {
  const V = T.Vector3;
  const run = await rehearsal(
    new T.Scene(),
    { compileAsync: async () => {} },
    role,
    id,
    false,
    new Assets(),
  );
  const { a, A, eye, sample } = run,
    { pos, delta, rest } = a.rig;
  const m = a.meshes.find((o) => o.name === "Arms"),
    idx = m.geometry.attributes.skinIndex,
    wei = m.geometry.attributes.skinWeight,
    names = m.skeleton.bones.map((b) => b.name);
  const weights = {},
    frames = [],
    prev = {},
    n = (x) => Math.round(x * 100) / 100,
    vec = (v) => v.toArray().map((x) => n(x * 1000));
  const verts = [];
  for (let i = 0; i < idx.count; i++) {
    let keep = false;
    for (let j = 0; j < 4; j++) {
      const key = names[idx.getComponent(i, j)],
        w = wei.getComponent(i, j);
      if (!w || !key.endsWith("L")) continue;
      if (/^Roll|Hand|^D|^Palm|Fore/.test(key)) keep = true;
      if (!/^Roll|Hand|Fore/.test(key)) continue;
      const bucket = (weights[key] ??= { count: 0, mixed: 0 });
      bucket.count++;
      if (w < 0.999) bucket.mixed++;
    }
    if (keep) verts.push(i);
  }
  for (let i = 0; i <= Math.ceil(60 * run.duration); i++) {
    sample(i / 60);
    const S = pos("UpperL"),
      E = pos("ForeL"),
      H = pos("HandL"),
      F = H.clone().sub(E).normalize(),
      M = pos("D31L").sub(H).normalize();
    const B = A.band.localToWorld(new V(0, 0, 0.029)),
      toEye = eye.position.clone().sub(B),
      axis = new V(0, 0, 1).applyQuaternion(
        A.band.getWorldQuaternion(new T.Quaternion()),
      );
    const item = {
      t: n(i / 60),
      dir: vec(F),
      shoulder: vec(S),
      elbow: vec(E),
      wrist: vec(H),
      reach: n((H.z - S.z) * 1000),
      azimuth: n(Math.atan2(-F.x, F.z) * 57.296),
      elbowBend: n(E.clone().sub(S).angleTo(F) * 57.296),
      swing: n(F.angleTo(M) * 57.296),
      axis: n(F.angleTo(down.clone().applyQuaternion(delta.HandL)) * 57.296),
      range: n(toEye.length() * 100),
      cos: n(toEye.normalize().dot(axis)),
      ik: n(H.distanceTo(a.state.limbs.L.goal) * 1000),
      turn: 0,
      jump: 0,
      roll: [],
    };
    for (const key of [
      "ClavL",
      "UpperL",
      "ForeL",
      "Roll1L",
      "Roll2L",
      "Roll3L",
      "HandL",
      "D11L",
      "D21L",
      "D31L",
      "D41L",
      "D51L",
    ]) {
      const q = a.bones[key].quaternion;
      const d = n((prev[key]?.angleTo(q) ?? 0) * 57.296);
      if (d > item.jump) {
        item.jump = d;
        item.bone = key;
      }
      prev[key] = q.clone();
      if (key.startsWith("Roll")) {
        const k = +key[4] - 1;
        item.roll.push(
          n(delta[key].angleTo(delta[k ? "Roll" + k + "L" : "ForeL"]) * 57.296),
        );
        item.turn = Math.max(item.turn, d);
      }
    }
    if (i % 4 === 0) {
      const inv = A.band.matrixWorld.clone().invert();
      let shell = 1,
        table = 1;
      const v = new V(),
        tips = Array.from({ length: 5 }, () => []);
      for (const j of verts) {
        m.getVertexPosition(j, v).applyMatrix4(m.matrixWorld);
        if (id === "seatWatch" && v.z <= 0.89)
          table = Math.min(table, v.y - 0.76);
        v.applyMatrix4(inv);
        if (Math.hypot(v.x, v.y) < 0.014)
          shell = Math.min(shell, 0.023296 - v.z);
        const key = names[idx.getX(j)];
        if (key.startsWith("D") && key[2] !== "1")
          tips[+key[1] - 1].push(v.clone());
      }
      item.shell = n(shell * 1000);
      item.table = n(table * 1000);
      {
        if (i === 60)
          item.fingers = [1, 2, 3, 4, 5].map((k) =>
            [1, 2, 3].map((j) =>
              vec(
                pos("D" + k + j + "L")
                  .sub(H)
                  .applyQuaternion(delta.HandL.clone().multiply(palm).invert()),
              ),
            ),
          );
        item.pairs = [];
        for (let k = 0; k < 4; k++) {
          let min = 1;
          for (let a = 0; a < tips[k].length; a++)
            for (let b = 0; b < tips[k + 1].length; b++)
              min = Math.min(min, tips[k][a].distanceToSquared(tips[k + 1][b]));
          item.pairs.push(n(1000 * Math.sqrt(min)));
        }
        item.gap = Math.min(...item.pairs);
      }
    }
    item.slip = n(
      Math.abs(A.band.position.distanceTo(H) - Math.hypot(0.042, 0.0025)) *
        1000,
    );
    frames.push(item);
  }
  const data = {
    weights,
    frames,
    base: vec(rest.D31L.clone().sub(rest.HandL)),
    links: vec(rest.HandL.clone().sub(rest.ForeL)),
    meshes: a.meshes.map((o) => o.name),
  };
  run.dispose();
  return data;
}
