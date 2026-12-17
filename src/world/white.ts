import * as T from "three";
import { box, cyl, group } from "../model";
import { footprints } from "../plan";
import { shell } from "./shell";
export function white(scene: T.Scene) {
  const m = new T.MeshStandardMaterial({ color: 0xd9d6cf }),
    grey = new T.MeshStandardMaterial({ color: 0xaaa8a2 });
  shell(scene, m);
  for (const [id, [x, z, u, v]] of Object.entries(footprints)) {
    const p = group(scene, id, (x + u) / 2, 0, (z + v) / 2),
      w = u - x,
      d = v - z;
    const h = {
      bed: 0.5,
      nightstand: 0.62,
      shelf: 2.12,
      sideboard: 0.82,
      bench: 0.45,
      rods: 2.35,
      boots: 0.33,
      chair: 0.45,
      desk: 0.76,
    }[id]!;
    if (id === "desk" || id === "chair" || id === "bench") {
      box(p, m, 0, h - 0.03, 0, w, 0.06, d);
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          box(
            p,
            grey,
            a * (w / 2 - 0.07),
            (h - 0.06) / 2,
            b * (d / 2 - 0.065),
            0.07,
            h - 0.06,
            0.07,
          );
      if (id === "chair") box(p, m, 0, 0.685, 0.2, w, 0.47, 0.045);
    } else box(p, grey, 0, h / 2, 0, w, h, d);
    if (id === "bed") box(p, m, 0.94, 0.76, 0, 0.07, 0.52, 0.9);
    if (id === "sideboard") {
      box(p, m, 0, 1.02, -0.36, 0.34, 0.4, 0.64);
      box(p, m, 0, 0.95, 0.43, 0.23, 0.26, 0.43);
    }
  }
  for (const [x, z, r, h] of [
    [1.231, 0.314, 0.091, 0.282],
    [2.314, 0.41, 0.049, 0.078],
    [2.51, 0.285, 0.079, 0.15],
    [2.808, 0.059, 0.05, 0.315],
  ])
    cyl(scene, m, x, (x > 2.8 ? 0.87 : 0.76) + h / 2, z, r, h);
  box(scene, grey, 1.9, 0.774, 0.383, 0.48, 0.028, 0.31);
  box(scene, grey, 1.499, 0.799, 0.365, 0.16, 0.078, 0.105);
  box(scene, m, 1.378, 0.858, 0.242, 0.131, 0.196, 0.023);
  box(scene, grey, 1.331, 1.09, 0.314, 0.235, 0.096, 0.15);
  box(scene, grey, 3, -0.49, 2.5, 22, 0.09, 10);
  const sun = new T.DirectionalLight(0xffffff, 2.4);
  sun.position.set(-2, 5, -8);
  scene.add(sun, new T.HemisphereLight(0xffffff, 0x888888, 1.6));
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.004;
  scene.background = new T.Color(0xc8def0);
}
