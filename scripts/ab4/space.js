import * as T from "three";
import { rehearsal } from "../../src/lab/figure/session";
import { Assets } from "../../src/startup/resources";
import { deskLayout as d, center, deskY, chairSeat } from "../../src/plan";
export async function inspect([role, id, full]) {
  const V = T.Vector3,
    scene = new T.Scene();
  const { A, a, eye, setup, sample, duration, dispose } = await rehearsal(
    scene,
    { compileAsync: async () => {} },
    role,
    id,
    false,
    new Assets(),
  );

  const at = (n) => a.bones[n].getWorldPosition(new V()),
    v = new V(),
    mm = (x) => Math.round(x * 10000) / 10,
    vec = (p) => p.toArray().map(mm);
  const chair = scene.getObjectByName("chair");
  function mesh(name, cb, step = 1) {
    const m = a.meshes.find((o) => o.name === name),
      idx = m.geometry.attributes.skinIndex;
    for (let i = 0; i < idx.count; i += step) {
      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
      cb(v, m.skeleton.bones[idx.getX(i)].name);
    }
  }
  function frame(t, all) {
    sample(t);
    atL = at("HandL");
    const seat = chair.getWorldPosition(new V()).z + d.cushion;
    const r = {
      t,
      seat: mm(seat),
      root: vec(A.group.position),
      eye: vec(a.eye()),
      cam: vec(eye.position),
      hips: vec(at("Hips")),
      corner: vec(setup.paper.corner),
    };
    for (const side of ["L", "R"]) {
      const s = at("Upper" + side),
        e = at("Fore" + side),
        w = at("Hand" + side),
        m = at("D31" + side);
      const u = e.clone().sub(s),
        f = w.clone().sub(e);
      const angle = (a, b) => Math.round((a.angleTo(b) * 1800) / Math.PI) / 10;
      r[side] = {
        s: vec(s),
        e: vec(e),
        w: vec(w),
        m: vec(m),
        upper: u.length(),
        fore: f.length(),
        handAxis: m.clone().sub(w).normalize().toArray(),
        roll: a.bones["Roll3" + side].quaternion.toArray(),
        arm: mm(u.length() + f.length()),
        bend: angle(u, f),
        wrist: angle(f, m.sub(w)),
        toPage: mm(s.distanceTo(setup.paper.corner)),
        spare: mm(
          u.length() +
            f.length() -
            s.distanceTo(
              A.group.localToWorld(a.state.limbs[side].goal.clone()),
            ),
        ),
      };
    }
    const gaps = {};
    const inv = setup.binding.book.matrixWorld.clone().invert();
    const l = new V();
    const pen = new T.Box3().setFromObject(
      setup.binding.book.getObjectByName("pen"),
      true,
    );
    r.bookGap = mm(
      d.edge - setup.binding.book.localToWorld(new V(-0.2465, 0, 0.1635)).z,
    );

    const test = (key, g) => {
      if (!(key in gaps) || gaps[key] > mm(g)) gaps[key] = mm(g);
    };
    const underside = deskY - d.thickness;
    const box = (x, y, z) =>
      Math.hypot(Math.max(0, x), Math.max(0, y), Math.max(0, z)) +
      Math.min(0, Math.max(x, y, z));
    mesh(
      "Pants",
      ({ x, y, z }) => {
        const dx = Math.abs(x - center);
        if (Math.abs(z - seat) < 0.161 && y > 0.32 && dx < 0.196)
          test("cushion", y - chairSeat.height);
        if (y < 0.32 || z > seat - 0.14) return;
        const gap = underside - y;
        if (z <= d.edge) test("thigh", gap);
        test("edge", z - d.edge);
        test("slab", box(dx - 0.9, gap, z - d.edge));
        test(
          "rail",
          box(
            Math.abs(dx - 0.232) - 0.016,
            Math.abs(y - 0.584) - 0.01,
            z - d.centerZ - 0.31,
          ),
        );
        test(
          "leg",
          box(
            Math.abs(dx - 0.777) - 0.0595,
            y - 0.694,
            Math.abs(z - d.centerZ - 0.287) - 0.0575,
          ),
        );
        test("drawer", box(dx - 0.246, d.drawerY - y, z - d.drawerZ - 0.0175));
        test(
          "open",
          box(
            dx - 0.246,
            d.drawerY - y,
            z - d.drawerZ - 0.0175 - d.drawerTravel,
          ),
        );
      },
      all ? 1 : 12,
    );
    for (const side of ["L", "R"])
      mesh("ShoeSole" + side, (p) => test("shoe" + side, p.y));
    mesh(
      "Shirt",
      ({ x, y, z }, n) => {
        if (
          Math.abs(x - center) < 0.16 &&
          y >= 0.694 &&
          y <= 0.76 &&
          !n.endsWith("R") &&
          !n.endsWith("L")
        )
          test("abdomen", z - d.edge);
        if (z <= d.edge && /[LR]$/.test(n)) test("sleeve", y - deskY);
      },
      all ? 1 : 6,
    );
    mesh(
      "Arms",
      ({ x, y, z }, n) => {
        if (z > d.edge) return;
        test("pen", pen.distanceToPoint(v));
        if (n.endsWith("L")) {
          l.copy(v).applyMatrix4(inv);
          test(
            "coverL",
            box(Math.abs(l.x) - 0.2465, l.y - 0.021, Math.abs(l.z) - 0.1635),
          );
        }
        test(
          "cup",
          box(
            Math.hypot(x - 2.267, z - 0.567) - 0.055,
            y - deskY - 0.105,
            -y + deskY,
          ),
        );
        test("arms", y - deskY);
        if (n.endsWith("L")) {
          test(n.startsWith("D") ? n.slice(0, 2) : n, y - deskY);
          if (Math.hypot(x - atL.x, z - atL.z) < 0.043) test("heel", y - deskY);
        } else test("right", y - deskY);
      },
      all ? 1 : 8,
    );
    A.band.traverse((o) => {
      if (!o.isMesh) return;
      const p = o.geometry.attributes.position;
      for (let j = 0; j < p.count; j++) {
        v.fromBufferAttribute(p, j).applyMatrix4(o.matrixWorld);
        test("bandEdge", box(-1, v.y - deskY, v.z - d.edge));
        if (v.z <= d.edge) test("watch", v.y - deskY);
      }
    });
    r.gaps = gaps;
    r.knees = ["L", "R"].map((s) => vec(at("Shin" + s)));
    r.feet = ["L", "R"].map((s) => vec(at("Foot" + s)));
    return r;
  }
  let atL;
  const pick = (t, all = true) => {
    return frame(t, all);
  };
  const sweep = {};
  const book = setup.binding.book;
  const origin = book.position.z;
  for (const shift of [0, 4, 8, 10, 12])
    for (const cm of [12, 14, 16]) {
      book.position.z = 0.5 + shift / 100;
      A.setSeat(cm);
      sweep[shift + "-" + cm] = [1.18, 1.64, 1.84, 2.05, 3.42].map((t) =>
        pick(t),
      );
    }
  book.position.z = origin;
  A.setSeat();
  const frames = Array.from(
    { length: full ? Math.ceil(duration * 60) + 1 : 41 },
    (_, i) => pick(i / (full ? 60 : 10), !!full),
  );
  dispose();
  return { sweep, frames };
}
