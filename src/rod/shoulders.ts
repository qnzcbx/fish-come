import * as T from "three";
import type { Arm } from "../hands/rig";

// 肩背单独留在躯干坐标系。将来可以整个替换成上身骨架，手臂仍沿用同一套握点。
export function shoulders(arm: Arm) {
  const sleeve = arm.root.getObjectByName("rolled-linen") as T.SkinnedMesh;
  const pos: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    index: number[] = [];
  // 高度、半肩宽、前后厚度的一半、向背部偏移、接缝明暗，尺寸为毫米。
  const profile = [
    [-93, 57, 43, 83, 0.68],
    [-95, 72, 57, 81, 0.87],
    [-103, 81, 69, 74, 1.04],
    [-110, 86, 71, 74, 0.89],
    [-115, 104, 74, 70, 0.99],
    [-132, 166, 86, 62, 1],
    [-151, 196, 95, 53, 1],
    [-178, 209, 106, 48, 0.98],
    [-212, 213, 114, 46, 1],
    [-252, 209, 121, 45, 0.97],
    [-305, 201, 124, 47, 1],
    [-366, 188, 121, 51, 0.96],
    [-410, 184, 123, 54, 0.92],
    [-455, 179, 116, 57, 0.92],
    [-511, 172, 111, 63, 0.84],
    [-560, 169, 105, 68, 0.76],
    [-587, 163, 100, 71, 0.67],
    [-601, 128, 80, 74, 0.61],
  ];
  const sides = 96;
  for (const [i, [h, width, depth, back, tint]] of profile.entries()) {
    for (let j = 0; j <= sides; j++) {
      const u = j / sides,
        theta = (u - 0.5) * Math.PI * 2;
      const x = Math.sin(theta) * width;
      const front = Math.max(0, Math.cos(theta));
      const centre = Math.exp(-0.002 * x * x) * front;
      const seam = Math.exp(-0.08 * (Math.abs(x) - 12) ** 2) * front;
      const fold =
        (Math.sin(13 * theta + h * 0.009) +
          0.53 * Math.sin(23 * theta - h * 0.017)) *
        (1.6 + T.MathUtils.smoothstep(-h, 190, 430) * 2.4);
      // 领口退到视点后侧，肩峰仍伸到袖山下。避免低头时胸前衣料贴近脸部。
      const recess =
        66 - 42 * T.MathUtils.smoothstep(Math.abs(x), 94, 190) + x * 0.1;
      const z =
        back +
        recess -
        (depth + fold) * Math.cos(theta) -
        3.8 * centre +
        1.4 * seam;
      const shade = tint * (1 - 0.13 * seam + 0.025 * centre);
      pos.push(
        x * 0.001,
        (h - 3 * Math.sin(theta * 6) - front * 6) * 0.001,
        z * 0.001,
      );
      uv.push(u * 46, h / 23);
      colors.push(shade, shade, shade);
      const k = pos.length / 3 - 1,
        l = k - sides - 1;
      if (i && j) index.push(l - 1, l, k, k, k - 1, l - 1);
    }
  }
  // 收入领口和背后，视线从上方掠过时不会看到空壳。
  for (const top of [true, false]) {
    const start = top ? 0 : (profile.length - 1) * (sides + 1),
      k = pos.length / 3;
    pos.push(0, top ? -0.091 : -0.619, 0.147);
    uv.push(23, top ? -4 : -27);
    colors.push(0.59, 0.59, 0.59);
    for (let j = 0; j < sides; j++)
      if (top) index.push(k, j + 1, j);
      else index.push(k, start + j, start + j + 1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const shell = new T.Mesh(geometry, sleeve.material);
  shell.name = "linen-shoulders";
  shell.receiveShadow = true;
  shell.layers.set(2);
  return shell;
}
