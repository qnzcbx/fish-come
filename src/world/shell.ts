import { box, group, type P, type M } from "../model";
export function shell(root: P, m: M) {
  const p = group(root, "shell");
  box(p, m, 3, -0.22, 2.5, 6.4, 0.44, 5.4);
  for (const x of [-0.1, 6.1]) box(p, m, x, 1.5, 2.5, 0.2, 3, 5);
  box(p, m, 3, 3.06, 2.5, 6.4, 0.12, 5.4);
  for (const [x, y, w, h] of [
    [0.1, 1.5, 0.6, 3],
    [4.8, 1.5, 2.8, 3],
    [1.9, 0.41, 3, 0.82],
    [1.9, 2.865, 3, 0.27],
  ])
    box(p, m, x, y, -0.1, w, h, 0.2);
  for (const [x, y, w, h] of [
    [0.225, 1.5, 0.85, 3],
    [3.875, 1.5, 4.65, 3],
    [1.1, 2.575, 0.9, 0.85],
  ])
    box(p, m, x, y, 5.1, w, h, 0.2);
  const door = group(p, "door", 0.656, 0, 5.006);
  box(door, m, 0.444, 1.075, 0.024, 0.888, 2.13, 0.048);
  box(p, m, 1.9, 0.845, -0.045, 3.16, 0.05, 0.36);
  for (const x of [0.43, 1.035, 2.765, 3.37])
    box(p, m, x, 1.765, -0.11, 0.06, 1.79, 0.14);
  box(p, m, 1.9, 2.695, -0.11, 2.88, 0.07, 0.14);
  for (let i = 0; i < 54; i++) {
    const h = 1.47 - Math.abs(i - 26.5) * 0.051;
    for (const x of [-0.1, 6.1])
      box(p, m, x, 3.12 + h / 2, -0.15 + i * 0.1, 0.2, h, 0.1);
  }
  for (const s of [-1, 1]) {
    const leaf = group(p, "sash" + s, 1.9 + s * 1.434, 0.875, -0.199);
    for (const y of [0.62, 1.18])
      box(leaf, m, -s * 0.267, y, 0, 0.454, 0.03, 0.052);
    for (const y of [0.02, 1.76])
      box(leaf, m, -s * 0.267, y, 0, 0.534, 0.04, 0.052);
    for (const a of [0.02, 0.514])
      box(leaf, m, -s * a, 0.89, 0, 0.04, 1.7, 0.052);
    box(p, m, 3, 3.79, 2.5 + s * 1.51, 7.1, 0.135, 3.42).rotation.x = s * 0.472;
  }
}
