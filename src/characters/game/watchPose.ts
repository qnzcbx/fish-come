import { Vector3 as V } from "three";
import { palm, frame, axis, front, up } from "../../character-core/rig";
import type { Contact } from "../../character-core";
import { ease } from "./locomotion";

// 腕表专用虚握。前三列为相对掌骨的累计屈曲角，末列为指根侧展。
const loose = {
  curl: [
    [60, 121, 154, 4.5],
    [66, 133, 167, 0.8],
    [66, 139, 176, -1.2],
    [69, 145, 181, -4.2],
  ],
  thumb: [10.4, -7.1, 9.5, 14.8, -0.5, 3, 18, -8, 1],
  lead: [0.005, -0.045, -0.017, 0.021, 0.048],
  arch: [
    [1.2, 3.15],
    [-2.8, 0.5],
    [1.6, -0.85],
    [8, -5.25],
  ],
};
export function watchPose(
  t: number,
  seated: boolean,
  bank: boolean,
  returning: number,
): Contact {
  const lag = returning * Math.sin(t * Math.PI);
  const u = ease(t, 0.055, 0.978);
  // 沿用实验室的局部 ZXY 顺序和角度读数，放下时同步归零。
  const trim = 10 * u;
  return {
    at: new V(),
    extension: {
      phase: u,
      flex: (seated ? (bank ? 24 : 28) : 25) - 5 * lag,
      converge: seated ? 15 : 13,
      lock: 0,
      foreLocal: axis(front, trim).multiply(axis(up, -trim)),
      handLocal: axis(up, -trim),
    },
    grip: loose,
    weight: u,
    restGrip: seated ? 5 : 0,
    shoulder: ease(t, 0, 0.75) * 0.32,
    orientWeight: ease(t, seated ? 0.13 : 0.18, 0.948),
    curl: ease(t + 0.058 * lag, 0.13, 0.93),
    rollCenter: -73,
    q: frame(new V(-0.36, 0.6, 0.79), new V(-0.28, 0.71, -0.72)).multiply(
      palm.clone().invert(),
    ),
    axial: {
      back: new V(-0.38, 0.72, -0.79),
      amount: ease(t, seated ? 0.095 : 0.221, 0.965),
      deviation: -7,
      from: seated ? undefined : 14,
    },
    pole: new V(seated ? 0.31 : 0.337, -1, -0.09),
    arc: seated
      ? new V(
          0.018 + 0.018 * lag,
          0.156 - 0.012 * lag,
          (bank ? 0.047 : 0.024) - 0.014 * lag,
        )
      : new V(0.012 + 0.012 * lag, 0.048 - 0.026 * lag, 0.028 - 0.014 * lag),
  };
}
