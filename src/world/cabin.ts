import { chairSeat, deskLayout as layout } from "../plan";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { box, group, rod, oval, batch, pi, random, type P } from "../model";
import { contact, paint, type Kit } from "../rendering/palette";
import { deskY, center } from "../plan";

export function cabin(root: P, k: Kit) {
  const p = group(root, "timber"),
    rand = random(85);
  const { trim, oak, dark, brass, floor, stone } = k;
  const wall = paint(0x563c29, 0.94);
  const lining = k.panel.clone();
  lining.color.set(0xd5eaff);
  lining.userData.wood = true;
  const siding = paint(0xffebcc, 1, 0, k.fleck);
  siding.bumpMap = k.bark;
  siding.bumpScale = 0.0036;
  box(p, dark, 3, -0.232, 2.5, 6.38, 0.38, 5.38);
  for (let i = 0; i < 30; i++) {
    const seam = 0.5 + rand() * 5;
    for (const [a, b] of [
      [0, seam],
      [seam, 6],
    ])
      box(
        p,
        floor,
        (a + b) / 2,
        -0.021,
        (i + 0.5) / 6,
        b - a - 0.001,
        0.042,
        1 / 6 - 0.001,
        0.002,
      );
    box(p, k.panel, 3, 3.048, (i + 0.5) / 6, 6, 0.096, 1 / 6, 0.003);
  }
  // Local +Z points into room. All reveals are actual openings.
  function run(x: number, z: number, ang: number, len: number, side = false) {
    const g = group(p, "wall", x, 0, z);
    g.rotation.y = ang;
    function panel(a: number, b: number, bottom: number, top: number) {
      const h = top - bottom,
        y = bottom + h / 2;
      box(g, wall, (a + b) / 2, y, -0.101, b - a, h, 0.16);
      const n = Math.round((b - a) / 0.18),
        w = (b - a) / n;
      for (let i = 0; i < n; i++) {
        const mid = a + (i + 0.5) * w;
        box(
          g,
          side || ang === pi ? lining : k.panel,
          mid,
          y,
          -0.0105,
          w - 0.0006,
          h,
          0.021,
          0.003,
        );
        box(g, siding, mid, y, -0.1905, w - 0.001, h, 0.019, 0.003);
      }
      if (bottom === 0)
        box(g, trim, (a + b) / 2, 0.072, 0.012, b - a, 0.144, 0.024, 0.004);
    }
    if (side) {
      panel(0, 5, 0, 3);
      for (let i = 0; i < 54; i++) {
        const h = 1.47 - Math.abs(i - 26.5) * 0.051;
        box(
          g,
          siding,
          -0.15 + i * 0.1,
          3.047 + h / 2,
          -0.1,
          0.1,
          0.094 + h,
          0.2,
          0.002,
        );
      }
    } else if (ang === 0) {
      panel(-0.2, 0.4, 0, 3);
      panel(3.4, 6.2, 0, 3);
      panel(0.4, 3.4, 0, 0.82);
      panel(0.4, 3.4, 2.73, 3);
    } else {
      panel(-0.2, 4.45, 0, 3);
      panel(5.35, 6.2, 0, 3);
      panel(4.45, 5.35, 2.15, 3);
    }
    box(g, trim, len / 2, 2.9, 0.04, len, 0.19, 0.08, 0.004);
    const n = Math.round(len / 0.45);
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < n; i++)
        box(
          g,
          stone,
          ((i + 0.5) * len) / n,
          -0.317 + row * 0.203,
          -0.208,
          len / n - 0.003,
          0.201,
          0.036,
          0.012,
        );
  }
  run(0, 0, 0, 6);
  run(6, 5, pi, 6);
  run(0, 5, pi / 2, 5, true);
  run(6, 0, -pi / 2, 5, true);
  for (let i = 0; i <= 5; i++)
    box(p, trim, 0.1 + i * 1.16, 2.91, 2.5, 0.14, 0.18, 4.84, 0.006);
  for (const x of [-0.137, 6.137])
    for (const z of [-0.136, 5.136])
      box(p, trim, x, 1.295, z, 0.187, 3.43, 0.19, 0.006);
  for (const x of [0.43, 1.035, 2.765, 3.37])
    box(p, trim, x, 1.765, -0.105, 0.06, 1.79, 0.19, 0.004);
  for (const z of [-0.227, 0.024]) {
    for (const x of [0.37, 3.43])
      box(p, trim, x, 1.787, z, 0.095, 1.817, 0.054, 0.005);
    box(p, trim, 1.9, 2.746, z, 3.25, 0.108, 0.054, 0.005);
    box(p, trim, 1.9, 0.777, z, 3.18, 0.084, 0.054, 0.005);
  }
  box(p, oak, 1.9, 0.845, -0.045, 3.27, 0.05, 0.36, 0.006);
  box(p, trim, 1.9, 2.695, -0.111, 2.88, 0.07, 0.17, 0.004);
  box(p, k.glass, 1.9, 1.765, -0.107, 1.67, 1.79, 0.006);
  for (const s of [-1, 1]) {
    const hinge = group(root, "sash" + s, 1.9 + s * 1.434, 0.875, -0.225);
    const leaf = group(hinge, "casement", 0, 0, 0.026);
    for (const y of [0.02, 1.76])
      box(leaf, oak, -s * 0.267, y, 0, 0.534, 0.04, 0.052, 0.003);
    for (const y of [0.62, 1.18])
      box(leaf, oak, -s * 0.267, y, 0, 0.454, 0.027, 0.036, 0.002);
    for (const a of [0.02, 0.514])
      box(leaf, oak, -s * a, 0.89, 0, 0.04, 1.7, 0.052, 0.003);
    for (const [a, b] of [
      [0.04, 0.6065],
      [0.6335, 1.1665],
      [1.1935, 1.74],
    ])
      box(leaf, k.glass, -s * 0.267, (a + b) / 2, 0, 0.454, b - a, 0.005);
    for (const y of [0.24, 1.54])
      rod(leaf, k.bronze, [0, y, -0.026], [0, y + 0.115, -0.026], 0.008);
    oval(leaf, brass, -s * 0.51, 0.785, 0.043, 0.014, 0.035, 0.019);
    batch(leaf);
    const roof = group(root, "pitch", 3, 4.56, 2.5);
    roof.rotation.x = s * 0.472;
    box(roof, dark, 0, 0, s * 1.706, 7.18, 0.116, 3.412, 0.003);
    const shingle = [0x615248, 0x736350, 0x665448, 0x6c5b49].map((c) =>
      paint(c, 0.91, 0, k.fleck),
    );
    // 每坡 522 片同形瓦。先按原顺序取颜色和偏移，再按材质分桶，保留檐口和阴影。
    const rows = shingle.map(() => [] as T.Matrix4[]);
    for (let i = 0; i < 18; i++)
      for (let j = 0; j < 29; j++) {
        const x = (j - 14) * 0.25 + (i % 2 ? 0.051 : -0.051);
        rows[Math.floor(rand() * 4)].push(
          new T.Matrix4()
            .makeRotationX(s * 0.171)
            .setPosition(x, 0.083, s * ((i + 0.5) * 0.19 + rand() * 0.009)),
        );
      }
    const tile = new RoundedBoxGeometry(0.247, 0.046, 0.208, 1, 0.006);
    rows.forEach((transforms, i) => {
      const tiles = new T.InstancedMesh(tile, shingle[i], transforms.length);
      tiles.name = "shingles";
      tiles.castShadow = tiles.receiveShadow = true;
      transforms.forEach((t, j) => tiles.setMatrixAt(j, t));
      roof.add(tiles);
    });
    for (const a of [-1, 1])
      box(roof, trim, a * 3.605, -0.022, s * 1.71, 0.064, 0.168, 3.46, 0.005);
    for (let i = 0; i < 12; i++)
      box(
        roof,
        trim,
        -3.3 + 0.6 * i,
        -0.128,
        s * 3.21,
        0.08,
        0.14,
        0.36,
        0.003,
      );
    batch(roof);
  }
  box(p, trim, 3, 4.665, 2.5, 7.32, 0.105, 0.19, 0.014);
  for (const x of [0.596, 1.604])
    for (const z of [4.98, 5.228])
      box(p, trim, x, 1.075, z, 0.108, 2.15, 0.056, 0.004);
  for (const z of [4.98, 5.228])
    box(p, trim, 1.1, 2.21, z, 1.15, 0.12, 0.056, 0.004);
  const door = group(root, "door", 0.656, 0, 5.006);
  for (let i = 0; i < 6; i++)
    box(door, oak, (i + 0.5) * 0.148, 1.075, 0.024, 0.148, 2.13, 0.048, 0.004);
  for (const y of [0.23, 1, 1.94])
    box(door, trim, 0.444, y, 0.067, 0.883, 0.13, 0.038, 0.003);
  for (const z of [-0.045, 0.13]) {
    rod(door, k.bronze, [0.792, 1, 0.03], [0.792, 1, z], 0.013);
    oval(door, brass, 0.792, 1, z, 0.035);
  }
  for (const y of [0.19, 1.8])
    rod(door, k.steel, [0, y, 0], [0, y + 0.145, 0], 0.009);
  batch(door);
  for (let i = 0; i < 3; i++) {
    const depth = 0.96 - i * 0.261;
    box(
      p,
      trim,
      1.1,
      -0.354 + i * 0.141,
      5.202 + depth / 2,
      1.27,
      0.141,
      depth,
      0.008,
    );
  }
  box(p, trim, 1.1, 2.375, 5.583, 1.63, 0.103, 0.87, 0.006).rotation.x = 0.29;
  for (const x of [0.492, 1.708])
    rod(p, trim, [x, 1.75, 5.201], [x, 2.23, 5.795], 0.043);
  // 合并前单独保存木板、玻璃、门框的包围盒，避免鼠标每动一次就遍历整栋小屋。
  p.updateWorldMatrix(true, true);
  const blockers: T.Box3[] = [];
  p.traverse((o) => {
    if (o instanceof T.Mesh) blockers.push(new T.Box3().setFromObject(o));
  });
  p.userData.blockers = blockers;
  batch(p);
}
export function desk(root: P, k: Kit) {
  const p = group(root, "writing table", center, 0, layout.centerZ),
    { oak, trim, brass } = k;
  for (let i = 0; i < 4; i++)
    box(
      p,
      oak,
      0,
      deskY - layout.thickness / 2,
      (i - 1.5) * 0.2,
      1.8,
      layout.thickness,
      0.1996,
      0.0028,
    );
  for (const s of [-1, 1]) {
    for (const z of [-0.287, 0.287]) {
      box(p, trim, s * 0.777, 0.347, z, 0.119, 0.694, 0.115, 0.006);
      contact(p, s * 0.777, 0, z, 0.4, 0.38);
    }
    box(p, trim, s * 0.777, 0.35, 0, 0.055, 0.62, 0.46, 0.003);
    box(p, oak, s * 0.777, 0.074, 0, 0.098, 0.105, 0.48, 0.003);
    box(p, trim, s * 0.482, 0.633, 0.29, 0.465, 0.122, 0.082, 0.004);
    box(p, trim, s * 0.232, 0.584, 0, 0.032, 0.02, 0.62, 0.002);
  }
  box(p, trim, 0, 0.209, -0.285, 1.44, 0.117, 0.062, 0.004);
  box(p, trim, 0, 0.634, -0.31, 1.44, 0.12, 0.06, 0.004);
  const d = group(root, "drawer", center, layout.drawerY, layout.drawerZ);
  box(d, oak, 0, 0.048, 0, 0.492, 0.096, 0.035, 0.004);
  box(d, trim, 0, 0.006, -0.275, 0.463, 0.012, 0.51, 0.002);
  for (const x of [-0.224, 0.224])
    box(d, oak, x, 0.046, -0.275, 0.015, 0.068, 0.51, 0.002);
  box(d, oak, 0, 0.046, -0.524, 0.433, 0.068, 0.012);
  rod(d, brass, [0, 0.048, 0.017], [0, 0.048, 0.045], 0.01);
  oval(d, brass, 0, 0.048, 0.047, 0.019, 0.019, 0.013);
  batch(d);
  const chair = group(p, "chair", 0, 0, layout.chairZ - layout.centerZ);
  for (const x of [-0.185, 0.185]) {
    rod(chair, trim, [x, 0.001108, -0.198], [x, 0.43, -0.17], 0.017, 0.024);
    rod(chair, trim, [x, 0.001019, 0.187], [x, 0.435, 0.161], 0.017, 0.024);
    rod(chair, oak, [x, 0.43, 0.161], [x, 0.935, 0.231], 0.021, 0.017);
    rod(chair, trim, [x, 0.177, -0.19], [x, 0.177, 0.18], 0.013);
  }
  for (const y of [0.195, 0.4, 0.632, 0.823, 0.901])
    box(
      chair,
      trim,
      0,
      y,
      y > 0.43 ? 0.161 + (y - 0.43) * 0.14 : 0.187 - (y / 0.435) * 0.026,
      0.372,
      y > 0.4 ? 0.054 : 0.032,
      0.026,
      0.006,
    );
  box(
    chair,
    k.fabric(0xe3c084),
    0,
    chairSeat.height - 0.025,
    layout.cushion,
    0.43,
    0.05,
    0.361,
    0.02,
  );
  contact(chair, 0, 0, 0, 0.9, 0.88, 0.55);
  contact(p, 0, 0, 0, 2.55, 1.44, 0.55);
  chair.removeFromParent();
  batch(p);
  p.add(chair);
  batch(chair);
}
