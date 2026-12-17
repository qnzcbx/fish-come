import { flowers } from "./blossoms";
import * as T from "three";
import {
  group,
  box,
  oval,
  mesh,
  lathe,
  rod,
  ring,
  pi,
  random,
  batch,
  type P,
} from "../model";
import { contact, paint, canvasMap, type Kit } from "../rendering/palette";
import { deskY, sillY } from "../plan";
function casePart(p: P, k: Kit, y: number, h: number, hollow: boolean) {
  const path = (a: number, b: number, r: number) => {
    const s = new T.Shape();
    s.moveTo(a - r, b);
    s.lineTo(-a + r, b);
    s.quadraticCurveTo(-a, b, -a, b - r);
    s.lineTo(-a, -b + r);
    s.quadraticCurveTo(-a, -b, -a + r, -b);
    s.lineTo(a - r, -b);
    s.quadraticCurveTo(a, -b, a, -b + r);
    s.lineTo(a, b - r);
    s.quadraticCurveTo(a, b, a - r, b);
    return s;
  };
  const s = path(0.074, 0.048, 0.016);
  if (hollow) s.holes.push(path(0.068, 0.042, 0.012));
  const g = new T.ExtrudeGeometry(s, {
    depth: h - 0.002,
    bevelThickness: 0.001,
    bevelSize: 0.001,
    bevelSegments: 3,
  });
  g.rotateX(-pi / 2);
  const q = g.attributes.position,
    uv = g.attributes.uv;
  for (let i = 0; i < q.count; i++)
    uv.setXY(i, q.getX(i) * 1.94 + 0.58, 0.31 + q.getY(i) * 3 + q.getZ(i) * 2);
  const m = k.oak.clone();
  m.vertexColors = false;
  mesh(p, g, m, 0, y + 0.001, 0);
}
export function tackle(scene: P, k: Kit) {
  const base = group(scene, "tackle", 1.499, deskY, 0.365);
  base.rotation.y = 0.24;
  contact(base, 0, 0, 0, 0.259, 0.178);
  casePart(base, k, 0, 0.007, false);
  casePart(base, k, 0.007, 0.045, true);
  const lid = group(base, "tackle-lid", 0, 0.052, -0.05);
  const top = group(lid, "lid-shell", 0, 0.001, 0.05);
  casePart(top, k, 0, 0.014, true);
  casePart(top, k, 0.014, 0.007, false);
  for (const x of [-0.042, 0.042]) {
    rod(
      base,
      k.brass,
      [x - 0.014, 0.052, -0.05],
      [x + 0.014, 0.052, -0.05],
      0.0035,
    );
    box(base, k.bronze, x, 0.045, -0.05, 0.026, 0.013, 0.002, 0.001);
    box(lid, k.brass, x, 0.008, 0, 0.026, 0.012, 0.002, 0.001);
    for (const a of [-0.009, 0.009])
      oval(base, k.brass, x + a, 0.044, -0.051, 0.002);
  }
  box(base, k.bronze, 0, 0.033, 0.05, 0.023, 0.027, 0.003, 0.002);
  box(top, k.brass, 0, 0.006, 0.05, 0.026, 0.009, 0.003, 0.001);
  box(lid, k.brass, 0, -0.009, 0.103, 0.012, 0.025, 0.003, 0.001);
  oval(base, k.bronze, 0, 0.032, 0.105 - 0.05, 0.004);
  box(base, k.trim, 0, 0.028, 0, 0.004, 0.042, 0.084);
  box(base, k.trim, -0.034, 0.028, 0, 0.064, 0.042, 0.004);
  for (let i = 0; i < 13; i++)
    ring(
      base,
      k.steel,
      0.034,
      0.008 + i * 0.0013,
      0.001,
      0.023 + 0.0007 * Math.sin(i),
      0.00072,
      32,
    );
  const bob = group(base, "float", -0.034, 0.017, 0.02);
  bob.rotation.z = 1.68;
  rod(bob, k.oak, [0, -0.025, 0], [0, 0.025, 0], 0.001);
  oval(bob, k.linen, 0, 0, 0, 0.009, 0.015, 0.009);
  oval(bob, paint(0xaa4223), 0, 0.01, 0, 0.007, 0.009, 0.007);
  ring(top, k.brass, 0, 0.021, 0, 0.011, 0.00067).scale.y = 0.59;
  batch(top);
}
function botany(blue = false) {
  return canvasMap(512, 768, (c) => {
    c.fillStyle = blue ? "#ffefd4" : "#ecd6ad";
    c.fillRect(0, 0, 512, 768);
    const r = random(23);
    for (let i = 0; i < 19000; i++) {
      c.fillStyle = "rgba(92,63,32,.16)";
      c.fillRect(r() * 512, r() * 768, 2, 2);
    }
    c.lineWidth = 5;
    c.strokeStyle = blue ? "#495874" : "#5a582a";
    for (let i = 0; i < 8; i++) {
      const x = 54 + r() * 394,
        y = 76 + r() * 396;
      c.beginPath();
      c.moveTo(259, 704);
      c.quadraticCurveTo(247, 409, x, y);
      c.stroke();
      for (let j = 0; j < 23; j++) {
        c.fillStyle = blue ? "#506380" : j % 2 ? "#b58226" : "#d8a549";
        c.beginPath();
        c.arc(
          x + (r() - 0.5) * 63,
          y + (r() - 0.5) * 54,
          4 + r() * 8,
          0,
          2 * pi,
        );
        c.fill();
      }
      c.fillStyle = blue ? "#57627b" : "#6b6b36";
      c.beginPath();
      c.ellipse(
        (x + 264) / 2,
        393 + i * 29,
        14,
        52,
        x > 250 ? 0.91 : -0.91,
        0,
        2 * pi,
      );
      c.fill();
    }
  });
}
export function frame(scene: P, k: Kit) {
  const p = group(scene, "frame", 1.378, deskY, 0.242);
  p.rotation.y = 0.226;
  const front = group(p, "mount", 0, 0.002, 0);
  front.rotation.x = -0.154;
  box(front, k.dark, 0, 0.093, -0.005, 0.127, 0.186, 0.008, 0.002);
  for (const s of [-1, 1]) {
    box(front, k.oak, s * 0.059, 0.093, 0.004, 0.011, 0.186, 0.012, 0.0017);
    box(
      front,
      k.oak,
      0,
      0.093 + s * 0.0875,
      0.004,
      0.107,
      0.011,
      0.012,
      0.0017,
    );
  }
  box(
    front,
    paint(0xffffff, 0.81, 0, botany()),
    0,
    0.093,
    0.001,
    0.107,
    0.175,
    0.003,
  );
  rod(p, k.trim, [0, 0.12, -0.026], [0, 0.006, -0.091], 0.011);
  box(p, k.trim, 0, 0.006, -0.092, 0.041, 0.012, 0.014, 0.002);
  contact(p, 0, 0, -0.02, 0.21, 0.106);
  batch(p);
}
export function bouquet(scene: P, k: Kit, x = 2.808, y = sillY, z = 0.059) {
  const p = group(scene, "wildflowers", x, y, z);
  const print = botany(true);
  print.wrapS = T.RepeatWrapping;
  print.repeat.x = 3;
  const m = paint(0xffffff, 0.29, 0, print);
  m.side = T.DoubleSide;
  lathe(p, m, [
    [0, 0],
    [0.031, 0],
    [0.032, 0.004],
    [0.038, 0.009],
    [0.045, 0.025],
    [0.049, 0.048],
    [0.048, 0.068],
    [0.044, 0.081],
    [0.035, 0.091],
    [0.023, 0.099],
    [0.021, 0.111],
    [0.021, 0.121],
    [0.026, 0.125],
    [0.026, 0.128],
    [0.018, 0.128],
    [0.017, 0.124],
    [0.017, 0.092],
    [0.027, 0.08],
    [0, 0.026],
  ]).rotation.y = pi;
  ring(p, k.brass, 0, 0.002, 0, 0.031, 0.0012);
  const stems = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    vertexColors: true,
  });
  // 薄瓣背光时保留淡色，夜间随主光衰减。
  stems.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
    #if NUM_DIR_LIGHTS > 0
      outgoingLight+=.092*directionalLights[0].color*diffuseColor.rgb;
    #endif
    #include <opaque_fragment>
    `,
    );
  };
  mesh(p, flowers(), stems).name = "cut-flowers";
  contact(p, 0, 0, 0, 0.158, 0.127);
  batch(p);
  return p;
}
