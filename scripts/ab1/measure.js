import * as T from "three";
import { rehearsal } from "../../src/lab/figure/session";
import { Assets } from "../../src/startup/resources";

export async function scan([role, id, distance]) {
  const V = T.Vector3,
    scene = new T.Scene();
  const session = await rehearsal(
    scene,
    { compileAsync: async () => {} },
    role,
    id,
    false,
    new Assets(),
  );
  const { A, a, eye, device, setup, start, duration, sample, releaseTime } =
    session;
  const m = a.meshes.find((m) => m.name === "Arms"),
    skin = m.geometry.attributes.skinIndex,
    names = m.skeleton.bones.map((b) => b.name);
  const v = new V();
  const at = (n) => a.bones[n].getWorldPosition(new V());
  const nms = ["L", "R"].flatMap((side) =>
    ["Clav", "Scapula", "Upper", "Fore", "Roll3", "Hand", "D13", "D23"].map(
      (n) => n + side,
    ),
  );
  const rows = [],
    prev = {},
    spikes = [],
    grid = [];
  let max = 0,
    axis = "",
    worst = 0,
    maxIK = 0;
  A.phone?.setDistance(distance);
  const mm = (x) => Math.round(1e4 * x) / 10,
    vec = (v) => v.toArray().map(mm);
  function frame(t, x, y, record = true) {
    const phase = sample(t, x, y);
    const row = { t, phase, delta: {} };
    for (const [n, b] of Object.entries(a.bones)) {
      const diff = ((prev[n]?.angleTo(b.quaternion) || 0) * 180) / Math.PI;
      if (/^(Hand|Fore|Roll3|Upper)/.test(n))
        row.delta[n] = Math.round(diff * 100) / 100;
      if (diff > max) {
        max = diff;
        axis = n;
        worst = t;
      }
      if (diff > 23) spikes.push([n, t, diff, x, y]);
      prev[n] = b.quaternion.clone();
    }
    const ik = Object.values(a.state.limbs).map((h) =>
      mm(h.hand.distanceTo(h.goal)),
    );
    maxIK = Math.max(maxIK, ...ik);
    if (!record) return;
    row.ik = ik;
    for (const n of nms) row[n] = vec(at(n));
    if (setup) {
      const { corner, tangent } = setup.paper.contact;
      row.paper = vec(corner);
      row.degrees = Math.round(57.296 * Math.atan2(tangent.y, tangent.x));
    }
    if (device && Math.abs(t - start) < 0.009) {
      row.distance = mm(
        eye.position.distanceTo(device.root.getWorldPosition(new V())),
      );
      row.screen = mm(
        eye.position.distanceTo(device.screen.getWorldPosition(new V())),
      );
      const ys = [];
      for (const a of [-35.9, 35.9])
        for (const b of [-74.8, 74.8]) {
          ys.push(device.root.localToWorld(new V(a, b, 4.45)).project(eye).y);
        }
      row.cover = Math.round((Math.max(...ys) - Math.min(...ys)) * 500) / 10;
    }
    if (!device && !setup) {
      const normal = new V(0, 0, 1).applyQuaternion(
        A.band.getWorldQuaternion(new T.Quaternion()),
      );
      const dir = eye.position
        .clone()
        .sub(A.band.localToWorld(new V(0, 0, 0.029)));
      row.range = mm(dir.length());
      row.cos = normal.dot(dir.normalize());
    }
    if (
      record &&
      ((setup && rows.length % 4 === 0) ||
        Math.abs(t - start) < 0.009 ||
        Math.abs(t - releaseTime) < 0.009)
    ) {
      const gaps = [1, 1],
        contact = [100, 100, 100, 100, 100],
        side = [0, 0];
      const inv = device?.root.matrixWorld.clone().invert();
      for (let i = 0; i < skin.count; i++) {
        const name = names[skin.getX(i)];
        if (!/^D/.test(name)) continue;
        m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
        const j = +name[1] - 1;
        if (v.z < 0.89 && setup) {
          const k = +name.endsWith("R");
          gaps[k] = Math.min(gaps[k], v.y - 0.76);
        }
        if (name.endsWith("L")) continue;
        if (setup) {
          const c = setup.paper.contact;
          const d = 1000 * v.distanceTo(c.corner);
          if (d < contact[j]) {
            contact[j] = d;
            if (j < 2) side[j] = mm(v.sub(c.corner).dot(c.normal));
          }
        } else if (device) {
          v.applyMatrix4(inv);
          const x = Math.abs(v.x) - 35.9,
            y = Math.abs(v.y) - 74.8,
            z = Math.abs(v.z) - 4.45;
          contact[j] = Math.min(
            contact[j],
            Math.hypot(Math.max(0, x), Math.max(0, y), Math.max(0, z)) +
              Math.min(0, Math.max(x, y, z)),
          );
        }
      }
      row.gap = gaps.map(mm);
      row.contact = contact.map((n) => Math.round(n * 100) / 100);
      row.side = side;
    }
    rows.push(row);
  }
  for (let i = 0; i <= Math.ceil(duration * 60); i++) frame(i / 60);
  if (setup) {
    const top = a.meshes.find((o) => o.name === "Shirt");
    for (let i = 0; i < rows.length; i += 3) {
      const row = rows[i];
      sample(row.t);
      row.table = [];
      for (const mesh of [m, top]) {
        const idx = mesh.geometry.attributes.skinIndex;
        let min = 0.5,
          where;
        for (let j = 0; j < idx.count; j += 3) {
          const n = mesh.skeleton.bones[idx.getX(j)].name;
          if (!n.endsWith("R") && !n.endsWith("L")) continue;
          mesh.getVertexPosition(j, v).applyMatrix4(mesh.matrixWorld);
          if (v.z < 0.89 && v.y - 0.76 < min) {
            min = v.y - 0.76;
            where = [n, ...vec(v)];
          }
        }
        row.table.push([mm(min), where]);
      }
    }
  }
  if (device)
    for (const x of [20, 170, 320])
      for (const y of [35, 360, 685]) {
        for (const n in prev) delete prev[n];
        for (let i = 0; i <= 48; i++) frame(start + (i - 24) / 60, x, y, false);
        sample(start, x, y);
        grid.push([x, y, A.touchError() * 1000]);
      }
  const watch = [];
  if (!device && !setup) {
    for (let i = 0; i < rows.length; i += 6) {
      sample(rows[i].t);
      const inv = A.band.matrixWorld.clone().invert();
      let clearance = 1,
        peak = -1;
      for (const mesh of [m, a.meshes.find((o) => o.name === "Shirt")]) {
        const idx = mesh.geometry.attributes.skinIndex;
        for (let j = 0; j < idx.count; j++) {
          if (!mesh.skeleton.bones[idx.getX(j)].name.endsWith("L")) continue;
          mesh
            .getVertexPosition(j, v)
            .applyMatrix4(mesh.matrixWorld)
            .applyMatrix4(inv);
          if (mesh !== m) clearance = Math.min(clearance, v.length() - 0.04);
          else if (Math.hypot(v.x, v.y) < 0.014) peak = Math.max(peak, v.z);
        }
      }
      watch.push([rows[i].t, mm(clearance), mm(peak)]);
    }
  }
  const result = {
    watch,
    rows,
    grid,
    spikes,
    releaseTime,
    max,
    axis,
    worst,
    maxIK,
  };
  session.dispose();
  return result;
}
