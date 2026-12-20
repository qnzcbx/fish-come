import * as T from "three";
import { skinPoint } from "./palette";
import type { RuntimeMesh } from "./runtime";

const step = T.MathUtils.smoothstep;

// 下摆、明线、门襟与纽扣按同一纸样变形。将站姿余量转到坐姿大腿上，
// 腰腹缩短的布量沿着侧缝向门襟聚成斜褶。动作进度取自两条大腿，允许任意拖动时间。
export function linen(
  part: RuntimeMesh,
  ratio: number,
  offset: T.BufferAttribute,
) {
  const rows: {
    i: number;
    x: number;
    y: number;
    z: number;
    fall: number;
    front: number;
    crease: number;
    neck: number;
  }[] = [];
  const p = new T.Vector3();
  for (let i = 0; i < part.positions.length / 3; i++) {
    const { x, y, z } = p
      .fromArray(part.positions, i * 3)
      .multiplyScalar(ratio);
    const edge = Math.abs(x);
    const fall = (1 - step(y, 1.045, 1.25)) * (1 - step(edge, 0.204, 0.238));
    const front = step(z, -0.028, 0.123);
    const neck =
      step(z, 0.008, 0.05) *
      step(y, 1.45, 1.522) *
      (1 - step(edge, 0.105, 0.15)) *
      step(edge, 0.035, 0.07);
    if (!fall && !neck) continue;
    const seam = y - 1.142 - 0.23 * edge - 0.064 * x;
    const fold = (d: number, width: number) => Math.exp(-((d / width) ** 2));
    const crease =
      front *
      (0.015 * fold(seam, 0.025) +
        0.009 * fold(seam + 0.059, 0.018) -
        0.004 * fold(seam + 0.036, 0.014));
    rows.push({ i, x, y, z, fall, front, crease, neck });
  }
  const v = new T.Vector3();
  return (
    m: Float32Array,
    k: number,
    sit: number,
    load: number,
    thigh: number,
  ) => {
    for (const { i, x, y, z, fall, front, crease, neck } of rows) {
      v.fromBufferAttribute(offset, i);
      const ease = fall / ratio;
      const shoulder = (neck * load) / ratio;
      v.y += 0.0034 * shoulder;
      v.z += 0.0045 * shoulder;
      if (fall) {
        const side = step(Math.abs(x), 0.065, 0.162);
        const back = 1 - step(z, -0.09, 0.015);
        v.x += Math.sign(x) * side * ease * (0.012 + 0.014 * sit);
        v.y -=
          ease *
          (0.106 * (1 - sit) + sit * (0.049 + 0.037 * side - 0.035 * back));
        v.z +=
          ease *
            ((-0.03 * front - 0.019 * back) * (1 - sit) +
              (0.04 * front - 0.007 * back) * sit) +
          (crease * sit) / ratio;
        if (sit > 0 && front > 0) {
          skinPoint(p, part.positions, part.skin, i, m, k);
          const height =
            0.45 +
            0.009 * (1 - load) +
            Math.max(0, thigh - 0.546) * 0.77 +
            (0.211 +
              (y - 1.046) * 0.38 -
              0.032 * side -
              0.072 * step(Math.abs(x), 0.14, 0.19)) /
              ratio;
          v.y += Math.max(0, height - p.y - v.y) * front * sit;
        }
      }
      offset.setXYZ(i, v.x, v.y, v.z);
    }
  };
}
