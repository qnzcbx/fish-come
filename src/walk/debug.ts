import * as T from "three";
import { fixed } from "./collision";
import { floor, ground, radius } from "./site";
import type { walker } from "./walker";
export function wires(scene: T.Scene, walk: ReturnType<typeof walker>) {
  const g = new T.BufferGeometry(),
    positions = new T.BufferAttribute(new Float32Array(48000), 3),
    colors = new T.BufferAttribute(new Float32Array(48000), 3);
  g.setAttribute("position", positions);
  g.setAttribute("color", colors);
  const mat = new T.LineBasicMaterial({
    vertexColors: true,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    opacity: 0.83,
  });
  const lines = new T.LineSegments(g, mat);
  lines.visible = false;
  lines.frustumCulled = false;
  lines.renderOrder = 999;
  scene.add(lines);
  let n = 0;
  const color = new T.Color();
  function point(x: number, y: number, z: number) {
    colors.setXYZ(n, color.r, color.g, color.b);
    positions.setXYZ(n++, x, y, z);
  }
  function ring(x: number, y: number, z: number, r: number) {
    for (let i = 0; i < 16; i++)
      for (const j of [i, i + 1])
        point(
          x + Math.sin((j * Math.PI) / 8) * r,
          y,
          z + Math.cos((j * Math.PI) / 8) * r,
        );
  }
  function update() {
    if (!lines.visible) return;
    n = 0;
    for (const o of [...fixed, ...walk.use.parts]) {
      const { a, b, c, d, id, r } = o;
      color.set(
        id === "water"
          ? 0x36cfff
          : id === "hedge"
            ? 0x66ff99
            : fixed.includes(o)
              ? 0xff913d
              : 0xff39ba,
      );
      const y =
        id === "water"
          ? -0.58
          : id === "hedge" || id === "rock" || id === "tree"
            ? ground(a, b)
            : 0;
      const h =
        id === "wall" || id === "frame" || id === "door"
          ? 2.15
          : id === "water"
            ? 0.18
            : 0.83;
      for (const v of [y + 0.035, y + h]) {
        if (o.box) {
          point(a, v, b);
          point(a, v, d);
          point(c, v, b);
          point(c, v, d);
          point(a, v, b);
          point(c, v, b);
          point(a, v, d);
          point(c, v, d);
        } else {
          if (r > 0.002) ring(a, v, b, r);
          const angle = Math.atan2(d - b, c - a);
          for (const sign of [-1, 1]) {
            const x = -Math.sin(angle) * r * sign,
              z = Math.cos(angle) * r * sign;
            point(a + x, v, b + z);
            point(c + x, v, d + z);
          }
        }
      }
      for (const [x, z] of [
        [a, b],
        [c, d],
      ]) {
        point(x, y, z);
        point(x, y + h, z);
      }
    }
    color.set(0x55fff5);
    const { x, z } = walk.p;
    for (const h of [0.02, 0.83, 1.72]) ring(x, floor(x, z) + h, z, radius);
    for (let i = 0; i < 8; i++) {
      const dx = Math.sin((i * Math.PI) / 4) * radius,
        dz = Math.cos((i * Math.PI) / 4) * radius;
      for (const h of [0.02, 1.72]) point(x + dx, floor(x, z) + h, z + dz);
    }
    color.set(0xfff237);
    for (const {
      anchor: [x, y, z],
    } of walk.use.targets) {
      ring(x, y, z, 0.12);
      point(x, y - 0.23, z);
      point(x, y + 0.23, z);
    }
    color.set(0x52ceff);
    for (const box of walk.use.picker?.groups.values() ?? []) {
      const a = box.min,
        b = box.max;
      for (const x of [a.x, b.x])
        for (const y of [a.y, b.y]) {
          point(x, y, a.z);
          point(x, y, b.z);
        }
      for (const z of [a.z, b.z]) {
        for (const y of [a.y, b.y]) {
          point(a.x, y, z);
          point(b.x, y, z);
        }
        for (const x of [a.x, b.x]) {
          point(x, a.y, z);
          point(x, b.y, z);
        }
      }
    }
    g.setDrawRange(0, n);
    positions.needsUpdate = colors.needsUpdate = true;
  }
  return {
    update,
    toggle() {
      lines.visible = !lines.visible;
    },
    dispose() {
      lines.removeFromParent();
      g.dispose();
      mat.dispose();
    },
  };
}
