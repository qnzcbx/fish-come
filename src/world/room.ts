import { bench, ground, rack as stand } from "../walk/site";
import type { Work } from "../startup/resources";
import { begin } from "../startup/trace";
import * as T from "three";
import {
  batch,
  group,
  rod,
  box,
  cyl,
  tube,
  ring,
  oval,
  lathe,
  surface,
  random,
  pi,
  tau,
  type P,
} from "../model";
import { paint, contact, canvasMap, type Kit } from "../rendering/palette";
import { plantFern, type Plants } from "./marsh";
import { bouquet } from "../objects/keepsakes";
export function radioBody(radio: P, k: Kit) {
  const { dark, brass, trim, bronze } = k;
  box(radio, dark, 0, 0.17, 0, 0.495, 0.34, 0.244, 0.032);
  box(radio, brass, 0, 0.176, 0.119, 0.454, 0.285, 0.017, 0.01);
  box(radio, trim, 0, 0.174, 0.13, 0.444, 0.273, 0.017, 0.01);
  box(radio, k.fabric(0xd3ac76), 0, 0.218, 0.143, 0.41, 0.152, 0.012, 0.006);
  for (let i = 0; i < 39; i++)
    box(radio, bronze, (i - 19) * 0.0103, 0.217, 0.151, 0.0019, 0.151, 0.003);
  box(radio, k.ink, 0, 0.091, 0.143, 0.241, 0.044, 0.014);
  for (let i = 0; i < 23; i++)
    box(
      radio,
      brass,
      (i - 11) * 0.009,
      0.094,
      0.152,
      0.001,
      i % 5 ? 0.01 : 0.022,
      0.003,
    );
}
export function curtains(root: P, k: Kit, air: T.Vector4) {
  const p = group(root, "curtains");
  rod(p, k.bronze, [0.21, 2.805, 0.129], [3.59, 2.805, 0.129], 0.015);
  const hem = k.linen.clone();
  const linen = k.fabric(0xffefd6);
  // 缝边和帘布同相摆动，悬挂点保持原位。
  for (const m of [hem, linen]) {
    m.onBeforeCompile = (s) => {
      s.uniforms.air = { value: air };
      s.vertexShader =
        "uniform vec4 air;\n" +
        s.vertexShader.replace(
          "#include <begin_vertex>",
          `
    #include <begin_vertex>
    float a=position.x<1.9?air.y:air.z;
    float wave=(.065+.04*sin(air.x*1.8+position.x*4.+position.y))*a*air.w;
    transformed.z+=wave*pow(clamp((2.78-position.y)*.5,0.,1.),2.);
    `,
        );
    };
  }
  linen.map = k.weft.clone();
  linen.map.repeat.set(3, 7);
  linen.bumpMap = linen.map;
  linen.bumpScale = 0.00012;
  linen.transparent = true;
  linen.opacity = 0.78;
  linen.depthWrite = false;
  for (const s of [-1, 1]) {
    const a = 1.9 + s * 1.5;
    oval(p, k.brass, 1.9 + s * 1.702, 2.805, 0.129, 0.028);
    rod(
      p,
      k.bronze,
      [1.9 + s * 1.605, 2.805, 0],
      [1.9 + s * 1.605, 2.805, 0.132],
      0.012,
    );
    function cloth(u: number, v: number): [number, number, number] {
      const f = u * tau * 7 + 0.33 * Math.sin(v * 5 + u * 11);
      return [
        a - s * (u - 0.22) * (0.778 - 0.074 * v),
        0.821 + 1.964 * v + 0.012 * Math.sin(39 * u) * (1 - v),
        0.223 +
          (0.044 - 0.021 * v) * (Math.sin(f) + 0.24 * Math.sin(2 * f + 0.1)) -
          0.081 * v * v +
          0.009 * Math.sin(u * 42 + v * 13),
      ];
    }
    const fabric = surface(p, linen, 116, 62, cloth);
    fabric.renderOrder = 4;
    for (const v of [0.008, 0.022, 0.977])
      tube(
        p,
        hem,
        Array.from({ length: 85 }, (_, i) => cloth(i / 84, v)),
        0.00165,
        128,
        5,
      );
    for (let i = 0; i <= 7; i++)
      ring(
        p,
        k.brass,
        cloth(i / 7, 1)[0],
        2.801,
        0.139,
        0.025,
        0.003,
        16,
      ).rotation.z = pi / 2;
  }
  batch(p);
  return linen;
}
export function room(root: P, k: Kit, plants: Plants, queue: Work) {
  const p = group(root, "furniture"),
    r = random(62),
    { oak, trim, brass, dark, linen, bronze, steel } = k;
  const colors = [
    0x624736, 0x524740, 0x334542, 0x364332, 0x965336, 0xb68951, 0x8b764d,
  ].map((c) => k.worn(c));
  function knob(g: P, x: number, y: number, z: number) {
    rod(g, bronze, [x, y, z], [x, y, z + 0.024], 0.009);
    oval(g, brass, x, y, z + 0.024, 0.016, 0.016, 0.012);
  }
  function books(g: P, x: number, y: number, z: number, n: number) {
    const heights: number[] = [];
    for (let i = 0; i < n; i++) {
      const h = 0.16 + r() * 0.113,
        m = colors[Math.floor(r() * colors.length)];
      box(g, m, x + i * 0.048, y + h / 2, z, 0.045, h, 0.177, 0.004);
      heights.push(h);
    }
    // 书壳、尺寸和随机颜色在主阶段确定。书脊及纸边不再消耗共享随机序列。
    queue.add(
      "east.books." + g.name + y,
      () => {
        const rows = group(g, "book-trim");
        heights.forEach((h, i) => {
          for (const t of [0.025, h - 0.024])
            box(
              rows,
              brass,
              x + i * 0.048,
              y + t,
              z + 0.089,
              0.039,
              0.003,
              0.001,
            );
          box(
            rows,
            linen,
            x + i * 0.048,
            y + h - 0.001,
            z,
            0.036,
            0.002,
            0.155,
          );
        });
        batch(rows);
      },
      1,
    );
  }
  const endShelf = begin("shelf");
  const shelf = group(p, "shelf", 5.485, 0, 0.175);
  box(shelf, dark, 0, 1.052, -0.13, 0.76, 2.07, 0.018);
  for (const x of [-0.392, 0.392])
    box(shelf, trim, x, 1.05, 0, 0.026, 2.1, 0.29, 0.004);
  for (let i = 0; i <= 6; i++) {
    const y = 0.075 + i * 0.335;
    box(shelf, oak, 0, y, 0, 0.758, 0.03, 0.29, 0.003);
    if (i < 6) books(shelf, -0.333, y + 0.015, 0.022, 8 + Math.floor(r() * 7));
  }
  contact(shelf, 0, 0, 0.065, 1.19, 0.716);
  const pot = group(shelf, "fern", -0.243, 2.1, 0.042);
  cyl(pot, k.celadon, 0, 0.086, 0, 0.071, 0.172, 0.106);
  cyl(pot, dark, 0, 0.171, 0, 0.101, 0.003);
  // 保留书架之后各道具原本的随机序列。
  for (let i = 0; i < 17; i++) r();
  // A duvet with a rolled drop on each side and a turned hem
  endShelf();
  const endBed = begin("bed");
  const bed = group(p, "bed", 5, 0, 1.39);
  for (const x of [-0.94, 0.94])
    for (const z of [-0.414, 0.414]) {
      const h = x > 0 ? 1.025 : 0.617;
      box(bed, trim, x, h / 2, z, 0.069, h, 0.069, 0.008);
      oval(bed, oak, x, h + 0.026, z, 0.044);
    }
  for (const z of [-0.41, 0.41])
    box(bed, trim, 0, 0.268, z, 1.82, 0.139, 0.055, 0.005);
  box(bed, oak, 0.939, 0.632, 0, 0.057, 0.679, 0.764, 0.008);
  tube(
    bed,
    trim,
    [
      [0.938, 0.979, -0.41],
      [0.938, 1.007, -0.28],
      [0.938, 1.067, 0],
      [0.938, 1.007, 0.28],
      [0.938, 0.979, 0.41],
    ],
    0.036,
    36,
  );
  box(bed, trim, -0.944, 0.363, 0, 0.049, 0.218, 0.762, 0.007);
  box(bed, linen, 0, 0.414, 0, 1.818, 0.164, 0.84, 0.067);
  const pillow = box(bed, linen, 0.63, 0.616, 0, 0.47, 0.18, 0.644, 0.084);
  pillow.rotation.z = 0.22;
  const wool = k.fabric(0xbbbaa0);
  function quilt(u: number, v: number): [number, number, number] {
    const t = Math.abs(v - 0.5) * 2,
      drop = Math.max(0, (t - 0.674) / 0.326),
      x = -0.901 + 1.421 * u;
    const z =
      Math.sign(v - 0.5) *
      (0.607 * Math.min(0.674, t) + 0.043 * Math.sin(drop * pi * 0.53));
    const folds =
      0.012 * Math.sin(33 * u + v * 2) +
      0.008 * Math.sin(74 * u + v * 7) +
      0.007 * Math.sin(17 * v + u * 7);
    return [
      x + 0.006 * Math.sin(v * 24),
      0.537 - 0.286 * drop ** 1.48 + folds + 0.018 * Math.sin(u * 3.14),
      z + drop * folds * 1.91,
    ];
  }
  surface(bed, wool, 86, 64, quilt);
  // 主被面先完成，缝边和流苏分批生成，使用预先消费的原始随机值。
  const tassels = Array.from({ length: 92 }, () => [
    0.008 * r(),
    0.025 + r() * 0.018,
  ]);
  for (const v of [0.042, 0.066, 0.934, 0.958])
    queue.add(
      "east.border." + v,
      () =>
        surface(bed, linen, 86, 2, (u, t) => {
          const [x, y, z] = quilt(u, v + t * 0.008);
          return [x, y + 0.001, z + Math.sign(z) * 0.002];
        }),
      2,
    );
  const fringe = group(bed, "fringe");
  for (let a = 0; a < 92; a += 23) {
    queue.add(
      "east.fringe." + a,
      () => {
        for (let i = a; i < a + 23; i++) {
          const [x, y, z] = quilt(i / 92, 1);
          rod(
            fringe,
            linen,
            [x, y, z],
            [x + tassels[i][0], y - tassels[i][1], z],
            0.0025,
            0.001,
            5,
          );
        }
      },
      2,
    );
  }
  queue.add(
    "east.fringe.merge",
    () => batch(fringe),
    2,
    [0, 23, 46, 69].map((i) => "east.fringe." + i),
  );
  box(p, k.fabric(0xd3b58c), 4.82, 0.006, 2.316, 1.44, 0.012, 0.704, 0.006);
  contact(bed, 0, 0, 0, 2.97, 1.61, 0.92);
  endBed();
  const endOther = begin("otherFurniture");
  const night = group(p, "nightstand", 5.755, 0, 2.238);
  night.rotation.y = -pi / 2;
  for (const x of [-0.186, 0.186])
    for (const z of [-0.171, 0.171])
      box(night, trim, x, 0.31, z, 0.038, 0.62, 0.038, 0.004);
  box(night, oak, 0, 0.632, 0, 0.45, 0.036, 0.43, 0.006);
  box(night, oak, 0, 0.533, 0, 0.385, 0.153, 0.35, 0.006);
  knob(night, 0, 0.533, 0.18);
  box(night, trim, 0, 0.128, 0, 0.383, 0.024, 0.34, 0.003);
  books(night, -0.136, 0.14, 0, 5);
  contact(night, 0, 0, 0, 0.775, 0.75);
  lathe(
    night,
    brass,
    [
      [0, 0.65],
      [0.092, 0.65],
      [0.088, 0.67],
      [0.065, 0.68],
      [0.031, 0.694],
      [0.016, 0.762],
      [0.03, 0.796],
      [0.027, 0.854],
      [0.046, 0.878],
      [0.045, 0.901],
      [0, 0.906],
    ],
    -0.077,
  );
  const glow = paint(0xffdaa4, 0.32);
  glow.emissive.set(0xffad44).multiplyScalar(1.85);
  oval(night, glow, -0.077, 0.948, 0, 0.108, 0.083, 0.108);
  ring(night, brass, -0.077, 0.925, 0, 0.104, 0.004);
  oval(night, brass, -0.077, 1.029, 0, 0.039, 0.013, 0.039);
  const bedside = new T.PointLight(0xffb55b, 0.68, 2.62);
  bedside.position.set(-0.075, 1.067, 0.161);
  night.add(bedside);
  bouquet(night, k, 0.125, 0.65, 0).name = "bedside-flowers";
  const picture = group(p, "landscape", 5.975, 1.677, 1.45);
  picture.rotation.y = -pi / 2;
  box(picture, dark, 0, 0, 0, 0.81, 0.53, 0.035, 0.009);
  const print = canvasMap(640, 400, (c) => {
    c.fillStyle = "#f4dfbd";
    c.fillRect(0, 0, 640, 400);
    for (let i = 0; i < 5; i++) {
      c.fillStyle = ["#b7b29e", "#aaa387", "#8f866c", "#746c54", "#4e513d"][i];
      c.beginPath();
      c.moveTo(49, 351);
      for (let x = 49; x < 593; x++)
        c.lineTo(
          x,
          118 + i * 44 + 41 * Math.sin(x * 0.012 - i * 1.37) + r() * 13,
        );
      c.lineTo(593, 351);
      c.fill();
    }
  });
  box(
    picture,
    paint(0xffffff, 0.92, 0, print),
    0,
    0,
    0.018,
    0.742,
    0.469,
    0.002,
  );
  // Front of storage faces west
  const unit = group(p, "sideboard", 5.72, 0, 3.625);
  unit.rotation.y = -pi / 2;
  box(unit, trim, 0, 0.437, -0.021, 1.59, 0.696, 0.415, 0.006);
  for (const y of [0.098, 0.799])
    box(unit, oak, 0, y, 0, 1.65, 0.042, 0.5, 0.005);
  for (const x of [-0.731, 0.731])
    for (const z of [-0.166, 0.166])
      box(unit, dark, x, 0.04, z, 0.089, 0.08, 0.083, 0.006);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.397;
    box(unit, oak, x, 0.444, 0.202, 0.391, 0.643, 0.029, 0.004);
    box(unit, trim, x, 0.444, 0.218, 0.318, 0.557, 0.019, 0.003);
    knob(unit, x + (i % 2 ? -0.125 : 0.125), 0.457, 0.229);
    ring(
      unit,
      bronze,
      x + (i % 2 ? -0.125 : 0.125),
      0.434,
      0.263,
      0.027,
      0.004,
    ).rotation.x = 0;
  }
  contact(unit, 0, 0, 0, 2.23, 1.023, 0.91);
  const tank = group(unit, "aquarium", -0.374, 0.82, 0);
  for (const y of [0.02, 0.46])
    box(tank, steel, 0, y, 0, 0.718, 0.024, 0.39, 0.004);
  box(tank, dark, 0, 0.005, 0, 0.71, 0.01, 0.37);
  const glass = k.glass.clone();
  glass.opacity = 0.086;
  const water = paint(0x5db7af, 0.19);
  water.transparent = true;
  water.opacity = 0.22;
  water.depthWrite = false;
  box(tank, water, 0, 0.216, 0, 0.689, 0.367, 0.363).renderOrder = 1;
  for (const z of [-0.187, 0.187])
    box(tank, glass, 0, 0.24, z, 0.707, 0.42, 0.008).renderOrder =
      z > 0 ? 3 : 2;
  for (const x of [-0.35, 0.35]) {
    box(tank, glass, x, 0.24, 0, 0.008, 0.42, 0.366).renderOrder = 2;
    for (const z of [-0.187, 0.187])
      box(tank, steel, x, 0.24, z, 0.009, 0.42, 0.009);
  }
  const sand = paint(0xceaf79, 0.86, 0, k.fleck);
  box(tank, sand, 0, 0.049, 0, 0.69, 0.036, 0.363);
  // 砂床、水草、鱼缸和灯光首屏常驻。砂砾只在靠近边柜时有可辨识的细节。
  const gravel = group(tank, "gravel");
  const stones = Array.from({ length: 126 }, () => [
    r() * 0.638 - 0.319,
    r() * 0.292 - 0.146,
    r() * 0.021 + 0.006,
  ]);
  for (let a = 0; a < 126; a += 21) {
    queue.add("south.gravel." + a, () => {
      for (let i = a; i < a + 21; i++) {
        const [x, z, h] = stones[i];
        oval(gravel, i % 3 ? sand : k.stone, x, 0.066, z, 0.022, h, 0.024, 8);
      }
    });
  }
  queue.add(
    "south.gravel.merge",
    () => batch(gravel),
    0,
    [0, 21, 42, 63, 84, 105].map((i) => "south.gravel." + i),
  );
  const weed = paint(0x7c9b33);
  for (let i = 0; i < 47; i++) {
    const x = (i % 2 ? 1 : -1) * (0.084 + r() * 0.198);
    const height = 0.048 + r() * 0.113;
    const a = r() * 4,
      b = r() * 0.18 - 0.09;
    const leaf = i % 3 ? weed : k.leaf;
    leaf.side = T.DoubleSide;
    surface(tank, leaf, 2, 9, (u, v) => [
      x +
        0.026 * Math.sin(6 * v + a) * v +
        (u - 0.5) * Math.sin(v * pi) * 0.036,
      0.052 + height * 2 * v,
      b + 0.028 * Math.cos(v * 5 + a) * v + 0.01 * Math.sin(u * pi),
    ]);
  }
  tube(
    tank,
    dark,
    [
      [-0.227, 0.06, 0.02],
      [-0.04, 0.131, 0],
      [0.159, 0.294, -0.038],
    ],
    0.026,
  );
  const aqua = new T.PointLight(0xb6ffe0, 0.14, 0.834);
  aqua.position.set(0, 0.42, 0);
  tank.add(aqua);
  const radio = group(unit, "radio", 0.418, 0.82, 0.018);
  radioBody(radio, k);
  const rack = group(p, "rod rack", 0.134, 0, 2.31);
  for (const y of [0.157, 1.19])
    box(rack, oak, -0.048, y, 0, 0.171, 0.042, 0.867, 0.004);
  for (const z of [-0.385, 0.385]) {
    box(rack, trim, -0.114, 0.79, z, 0.038, 1.28, 0.047, 0.005);
    rod(rack, bronze, [-0.108, 0.998, z], [0.031, 1.173, z], 0.014);
  }
  for (let i = 0; i < 5; i++) {
    const z = (i - 2) * 0.153;
    if (i === 2) {
      r();
      const x = stand.x - rack.position.x;
      box(rack, bronze, 0, stand.y - 0.013, z, 0.252, 0.024, 0.058, 0.005);
      cyl(rack, brass, x, stand.y - 0.003, z, 0.026, 0.006);
      for (const s of [-1, 1])
        rod(
          rack,
          bronze,
          [-0.094, 1.51, z + s * 0.032],
          [x + 0.001, 1.51, z + s * 0.014],
          0.005,
        );
      continue;
    }
    ring(rack, bronze, 0.059, 1.19, z, 0.018, 0.005);
    cyl(rack, bronze, 0.059, 0.177, z, 0.027, 0.024);
    rod(
      rack,
      steel,
      [0.059, 0.18, z],
      [0.059, 2.29 + r() * 0.49, z],
      0.009,
      0.0016,
    );
    rod(rack, oak, [0.059, 0.178, z], [0.059, 0.609, z], 0.018, 0.013);
    for (let j = 0; j < 6; j++)
      ring(rack, brass, 0.059, 0.27 + j * 0.28, z, 0.01, 0.002, 12);
    rod(rack, bronze, [0.059, 0.445, z], [0.112, 0.445, z], 0.02);
    rod(rack, steel, [0.109, 0.418, z], [0.109, 0.473, z], 0.041);
    ring(rack, brass, 0.109, 0.474, z, 0.041, 0.006);
  }
  const net = group(p, "landing net", 0.117, 1.563, 1.507);
  net.rotation.y = pi / 2;
  const rim = ring(net, oak, 0, 0, 0, 0.175, 0.011);
  rim.rotation.x = 0;
  rim.scale.y = 1.38;
  rod(net, trim, [0, 0.223, 0], [0, 0.52, 0], 0.016, 0.021);
  rod(net, bronze, [0, 0.466, -0.117], [0, 0.466, 0.032], 0.008);
  const threads = group(net, "threads");
  for (let j = -8; j <= 8; j++)
    queue.add(
      "west.thread." + j,
      () => {
        const u = j / 9,
          v = Math.sqrt(1 - u * u);
        tube(
          threads,
          colors[3],
          [
            [u * 0.175, -v * 0.24, 0],
            [u * 0.175, 0, 0.074 * v],
            [u * 0.175, v * 0.24, 0],
          ],
          0.0016,
          12,
          4,
        );
        tube(
          threads,
          colors[3],
          [
            [-v * 0.175, u * 0.24, 0],
            [0, u * 0.24, 0.074 * v],
            [v * 0.175, u * 0.24, 0],
          ],
          0.0016,
          12,
          4,
        );
      },
      1,
    );
  queue.add(
    "west.threads.merge",
    () => batch(threads),
    1,
    Array.from({ length: 17 }, (_, j) => "west.thread." + (j - 8)),
  );
  const boots = group(p, "boots", 0.181, 0, 3.066);
  for (const z of [-0.082, 0.082]) {
    oval(boots, dark, 0.012, 0.028, z, 0.146, 0.028, 0.071);
    oval(boots, colors[0], 0.02, 0.071, z, 0.133, 0.065, 0.066);
    lathe(
      boots,
      colors[0],
      [
        [0.062, 0.055],
        [0.069, 0.103],
        [0.054, 0.161],
        [0.061, 0.22],
        [0.069, 0.32],
        [0.061, 0.32],
        [0.05, 0.146],
        [0, 0.113],
      ],
      -0.049,
      0,
      z,
      24,
    );
    ring(boots, trim, -0.049, 0.317, z, 0.067, 0.005);
    for (let j = 0; j < 5; j++)
      rod(
        boots,
        bronze,
        [0.008, 0.133 + j * 0.024, z - 0.023],
        [0.008, 0.141 + j * 0.024, z + 0.023],
        0.003,
      );
  }
  contact(boots, 0, 0, 0, 0.54, 0.56);
  stool(p, k, false);
  endOther();
  for (const child of [...p.children])
    if (child instanceof T.Group) batch(child);
  plantFern(pot, plants);
  return (n: number) => {
    bedside.intensity = 0.39 + n * 0.68;
    aqua.intensity = 0.12 - n * 0.052;
  };
}

export function stool(root: P, k: Kit, outside: boolean) {
  const p = outside
    ? group(root, "bankBench", bench.x, bench.y, bench.z)
    : root;
  const x = outside ? 0 : 0.19,
    z = outside ? 0 : 4.427;
  const oak = outside ? k.oak.clone() : k.oak,
    trim = outside ? k.trim.clone() : k.trim;
  if (outside) {
    p.rotation.y = Math.PI / 2;
    oak.color.lerp(k.cream.color, 0.26);
    trim.color.lerp(k.oak.color, 0.26);
  }
  box(p, oak, x, 0.419, z, 0.32, 0.055, 0.77, 0.008);
  for (const s of [-0.298, 0.298]) {
    const leg = box(
      p,
      trim,
      x + 0.001,
      0.196,
      z + s,
      0.274,
      0.392,
      0.046,
      0.004,
    );
    if (outside) {
      // 两块板脚底边随地形切齐，保留上沿榫接与水平座面。
      const g = (leg.geometry = leg.geometry.clone());
      const { position: v, color } = g.attributes;
      for (let i = 0; i < v.count; i++) {
        const h =
          ground(bench.x + s + v.getZ(i), bench.z - v.getX(i) - 0.001) -
          bench.y;
        if (v.getY(i) < 0) {
          v.setY(i, v.getY(i) + h - 0.002);
          if (color)
            color.setXYZ(
              i,
              color.getX(i) * 0.67,
              color.getY(i) * 0.66,
              color.getZ(i) * 0.62,
            );
        }
      }
      g.computeVertexNormals();
      contact(p, 0, ground(bench.x + s, bench.z) - bench.y, s, 0.48, 0.19);
    }
  }
  box(p, trim, x + 0.001, 0.105, z, 0.259, 0.039, 0.55, 0.003);
  if (!outside) contact(p, x, 0, z, 0.625, 1.04);
  else batch(p);
}
