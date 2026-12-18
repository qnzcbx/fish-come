import * as T from "three";
import { watch } from "../../hands/watch";
import { phone } from "../../phone/model";
import { tea } from "../../objects/tea";
import { journal } from "../../objects/journal";
import { pages } from "../../life/paper";
import { type Kit, paint } from "../../rendering/palette";
import { gear } from "../../rod/model";
import { pole, Tackle } from "../../rod/physics";
import { offset, pinch, rodLocal, stroke } from "./contacts";
import {
  axis,
  X,
  front,
  up,
  V,
  palm,
  type Rig,
} from "../../character-core/rig";
import type { solve } from "../../character-core/motion";
export function equipment(scene: T.Scene) {
  const time = watch();
  const root = new T.Group();
  scene.add(time.root, root);
  time.root.scale.set(0.001, 0.0011, 0.00112);
  const kit = {
    brass: paint(0xc19b5c, 0.32, 0.42),
    ink: paint(0x20312e),
    celadon: paint(0x91b2a1, 0.27),
    worn: (color: number, r: number, m: number) => paint(color, r, m),
    fleck: null,
  } as unknown as Kit;
  const line = new T.Mesh(
    new T.CylinderGeometry(0.00042, 0.00042, 0.299, 6),
    paint(0x5c645b),
  );
  const bobber = new T.Mesh(
    new T.SphereGeometry(0.009, 16, 16),
    paint(0xc55525),
  );
  bobber.scale.y = 3;
  bobber.position.y = -0.113;
  line.add(bobber);
  root.add(line);
  let pot: T.Group,
    cup: T.Group,
    device: ReturnType<typeof phone>,
    book: T.Group,
    paper: ReturnType<typeof pages>,
    rod: ReturnType<typeof gear>,
    desk: T.Mesh;
  const tackle = new Tackle();
  function prepare(p: number, t: number) {
    if (p !== 20) return;
    if (!book) {
      const binding = journal(new T.Group(), kit);
      book = binding.book;
      root.add(book);
      paper = pages(binding);
      desk = new T.Mesh(new T.BoxGeometry(0.68, 0.032, 0.43), paint(0x906c4c));
      root.add(desk);
      book.position.set(0.042, 1.095, 0.462);
      book.rotation.y = Math.PI;
      desk.position.copy(book.position);
      desk.position.y -= 0.016;
    }
    return paper.turn(0, 1, 0.075 + 0.056 * Math.cos((t * Math.PI) / 3));
  }
  function update(
    r: Rig,
    p: number,
    t: number,
    state: ReturnType<typeof solve>,
    show: boolean,
    band: boolean,
  ) {
    if (p === 23) p = 9;
    const { L, R } = state.limbs;
    time.root.visible = band && !r.study;
    time.root.quaternion.copy(r.delta.Roll3L ?? L.q).multiply(palm);
    time.root.position
      .copy(L.hand)
      .add(new V(-0.042, 0, -0.005).applyQuaternion(time.root.quaternion));
    time.clock.sync();
    root.visible = show;
    if ((p === 24 || p === 19) && !cup) {
      const set = tea(new T.Group(), kit);
      cup = set.cup;
      pot = set.pot;
      root.add(cup, pot);
      const teaSurface = new T.Mesh(
        new T.CircleGeometry(0.042, 48),
        paint(0x865022, 0.19),
      );
      teaSurface.rotation.x = -Math.PI / 2;
      teaSurface.position.y = 0.057;
      cup.add(teaSurface);
    }
    if (p === 21 && !device) {
      device = phone(Date.now, () => {});
      root.add(device.root);
      device.root.scale.setScalar(0.001);
      device.update(false);
    }
    if (p >= 7 && p <= 10 && !rod) {
      rod = gear(scene, tackle);
      root.add(rod.root);
      rod.rigging.air.visible = false;
    }
    if (rod) {
      rod.rigging.air.visible = false;
      rod.root.visible = p >= 7 && p <= 10;
      if (rod.root.visible) {
        const a = tackle.axis.copy(rodLocal(p)).applyQuaternion(R.q);
        tackle.side.copy(up).cross(a).normalize();
        tackle.base
          .copy(R.hand)
          .add(offset(p).applyQuaternion(R.q))
          .addScaledVector(a, -pole.grip);
        tackle.extension =
          p === 7
            ? 0
            : p === 9
              ? 1
              : (stroke(p, t) * 0.072) /
                (3 *
                  (pole.sections[3][2] -
                    pole.sections[2][2] -
                    pole.sections[3][1] +
                    pole.sections[2][1]));
        tackle.reset();
        tackle.step(1 / 120);
        rod.update(0, 1, 0);
      }
    }
    line.visible = p === 18;
    if (line.visible)
      line.position.copy(L.hand).add(pinch().applyQuaternion(L.q)).y -= 0.148;
    if (book) book.visible = desk.visible = p === 20;
    if (cup) {
      pot.visible = p === 24;
      if (pot.visible) {
        pot.position.set(
          -0.1,
          1.04 + 0.125 * (0.5 + 0.5 * Math.cos((t * Math.PI) / 3)),
          0.356,
        );
        pot.rotation.y = Math.PI;
      }
      cup.visible = p === 19;
      cup.position.set(
        -0.015,
        1.155 + 0.165 * (0.5 + 0.5 * Math.cos((t * Math.PI) / 3)),
        0.354,
      );
      cup.quaternion.copy(axis(up, 207 + (0.28 * 180) / Math.PI));
    }
    if (device) {
      device.root.visible = p === 21;
      device.root.quaternion.copy(axis(up, 160)).multiply(axis(X, -17));
      device.root.position.set(-0.066, 1.413, 0.358);
    }
  }
  return {
    prepare,
    band: time.root,
    update,
    root,
    dispose() {
      paper?.dispose();
      rod?.rigging.dispose();
    },
  };
}
