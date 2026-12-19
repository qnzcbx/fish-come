import * as T from "three";
import { V, up, type Rig } from "../../character-core/rig";
import type { solve } from "../../character-core/motion";
// 可视化与求解器分离。重复使用线段、接触标记和碰撞包络的缓冲。
export function indicators(scene: T.Object3D) {
  const goals = new T.Group(),
    pads = new T.Group(),
    bounds = new T.Group();
  scene.add(goals, pads, bounds);
  const dot = new T.SphereGeometry(0.006, 12, 8);
  const ball = (parent: T.Group, color: number) => {
    const o = new T.Mesh(
      dot,
      new T.MeshBasicMaterial({ color, depthTest: false }),
    );
    parent.add(o);
    o.renderOrder = 101;
    return o;
  };
  const list = ["L", "R"].map((side) => {
    const line = new T.Line(
      new T.BufferGeometry().setFromPoints([new V(), new V(), new V()]),
      new T.LineBasicMaterial({ color: 0xffad35, depthTest: false }),
    );
    line.frustumCulled = false;
    line.renderOrder = 100;
    goals.add(line);
    const target = ball(goals, 0x15bcea);
    target.scale.setScalar(2.2);
    const tips = Array.from({ length: 5 }, () => ball(pads, 0xf45131));
    const segments = [
      ["Upper", "Fore", 0.05],
      ["Fore", "Hand", 0.038],
      ["Thigh", "Shin", 0.078],
      ["Shin", "Foot", 0.056],
    ] as const;
    const capsules = segments.map(([a, b, r]) => {
      const mesh = new T.Mesh(
        new T.CapsuleGeometry(r, 1, 4, 10),
        new T.MeshBasicMaterial({
          color: 0x189989,
          depthTest: false,
          transparent: true,
          opacity: 0.32,
          wireframe: true,
        }),
      );
      bounds.add(mesh);
      mesh.renderOrder = 98;
      return { mesh, a: a + side, b: b + side };
    });
    return { side, line, target, tips, capsules };
  });
  return (
    r: Rig,
    state: ReturnType<typeof solve>,
    proxy: boolean,
    ik: boolean,
    contacts: boolean,
  ) => {
    bounds.visible = proxy;
    goals.visible = ik;
    pads.visible = contacts;
    for (const { side, line, target, tips, capsules } of list) {
      const l = state.limbs[side];
      if (ik) {
        target.position.copy(l.goal);
        line.geometry.setFromPoints([
          l.goal,
          l.elbow,
          l.pole.clone().setLength(0.16).add(l.elbow),
        ]);
      }
      if (proxy)
        for (const { mesh, a, b } of capsules) {
          const p = r.pos(a),
            q = r.pos(b);
          mesh.position.lerpVectors(p, q, 0.5);
          mesh.scale.y = p.distanceTo(q);
          mesh.quaternion.setFromUnitVectors(up, q.sub(p).normalize());
        }
      if (contacts)
        tips.forEach((m, i) => {
          const bone = "D" + (i + 1);
          const end = r.pos(bone + "3" + side);
          m.position.copy(end).add(
            end
              .clone()
              .sub(r.pos(bone + "2" + side))
              .setLength(0.013),
          );
        });
    }
  };
}
