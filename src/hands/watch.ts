import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { batch, mesh, group, tau } from "../model";
import { grain } from "./rig";

export type ClockSource = () => number;
// 时间源返回 Unix 毫秒。按本地时间取连续分秒，在整圈交界采用等价的最近角。
export function dialTime(hands: T.Object3D[], source: ClockSource = Date.now) {
  const date = new Date();
  const periods = [43200, 3600, 60];
  function sync() {
    date.setTime(source());
    const t =
      date.getHours() * 3600 +
      date.getMinutes() * 60 +
      date.getSeconds() +
      date.getMilliseconds() / 1000;
    for (let i = 0; i < 3; i++) {
      const z = hands[i].rotation.z;
      const angle = (-tau * (t % periods[i])) / periods[i];
      hands[i].rotation.z = angle + tau * Math.round((z - angle) / tau);
    }
  }
  return {
    sync,
    now: () => source(),
    setSource(next: ClockSource) {
      source = next;
      sync();
    },
  };
}

function enamel() {
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const g = c.getContext("2d")!;
  g.translate(512, 512);
  const gradient = g.createRadialGradient(0, 0, 210, 0, 0, 520);
  gradient.addColorStop(0, "#fff7dd");
  gradient.addColorStop(0.87, "#eadfbf");
  gradient.addColorStop(1, "#ae9569");
  g.fillStyle = gradient;
  g.fillRect(-512, -512, 1024, 1024);
  g.strokeStyle = "#655843";
  g.lineWidth = 3;
  for (const r of [464, 476, 403]) {
    g.beginPath();
    g.arc(0, 0, r, 0, tau);
    g.stroke();
  }
  g.fillStyle = "#242922";
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (let i = 0; i < 60; i++) {
    g.fillRect(i % 5 ? -3 : -9, -465, i % 5 ? 6 : 18, i % 5 ? 32 : 67);
    g.rotate(tau / 60);
  }
  g.font = "bold 113px Georgia,serif";
  for (let i = 1; i <= 12; i++) {
    const t = (tau * i) / 12;
    g.fillText(String(i), Math.sin(t) * 322, -Math.cos(t) * 322 + 5);
  }
  g.lineWidth = 8;
  g.strokeStyle = "#955130";
  g.beginPath();
  g.moveTo(-76, -161);
  g.bezierCurveTo(-37, -202, 23, -202, 65, -145);
  g.lineTo(65, -193);
  g.bezierCurveTo(22, -143, -31, -126, -76, -161);
  g.stroke();
  g.font = "bold 44px SimSun,serif";
  g.fillText("鱼  来", 0, 165);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
function metal(color: number, roughness: number, metalness = 0.8) {
  return new T.MeshStandardMaterial({ color, roughness, metalness });
}
export function watch() {
  const root = new T.Group(),
    body = group(root, "case");
  const steel = metal(0xc8c5af, 0.34),
    rim = metal(0xf1dec0, 0.23),
    ink = metal(0x1d2b2c, 0.39, 0.18),
    oxide = metal(0xa83a1a, 0.38, 0.29);
  const luminous = new T.MeshStandardMaterial({
    color: 0xece5be,
    emissive: 0x97d8ac,
    emissiveIntensity: 0.02,
  });
  const leather = grain(128, "strap");
  const hide = new T.MeshStandardMaterial({
    color: 0x884023,
    roughness: 0.66,
    bumpMap: leather,
    map: leather,
    bumpScale: 0.00013,
    side: T.DoubleSide,
  });
  const stitch = metal(0xd8b688, 0.8, 0);
  const round = (
    p: T.Object3D,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r: number,
  ) => mesh(p, new RoundedBoxGeometry(w, h, d, 1, r), m, x, y, z);
  function lathe(m: T.Material, points: number[][]) {
    const g = new T.LatheGeometry(
      points.map(([r, z]) => new T.Vector2(r, z)),
      96,
    );
    g.rotateX(Math.PI / 2);
    return mesh(body, g, m);
  }
  // 表底贴腕、壳体拉丝台阶、内圈、压镜圈。
  lathe(steel, [
    [0, 20.8],
    [14, 20.8],
    [16, 21.3],
    [16.8, 22],
    [18.8, 22.5],
    [19.4, 23.2],
    [19.4, 26.4],
    [19, 27],
    [17, 27],
    [17, 25],
    [0, 25],
  ]);
  lathe(rim, [
    [17, 26.8],
    [19.15, 26.8],
    [19.38, 27.2],
    [19.2, 28.1],
    [17.65, 29.3],
    [17.12, 29.3],
    [16.92, 28.9],
    [17, 26.8],
  ]);
  lathe(ink, [
    [17, 25],
    [17.1, 29.1],
    [16.86, 29.1],
    [16.72, 26],
    [16.72, 25],
  ]);
  for (const r of [12.6, 14.5, 15.2])
    mesh(body, new T.TorusGeometry(r, 0.16, 6, 72), rim, 0, 0, 20.83);
  // 夜间只让珐琅底保持微弱余辉，刻度和数字沿用原纹理。
  const dial = enamel();
  const ivory = new T.MeshStandardMaterial({
    map: dial,
    emissiveMap: dial,
    emissive: 0xd5ebde,
    emissiveIntensity: 0,
    roughness: 0.71,
  });
  const face = mesh(body, new T.CircleGeometry(16.93, 96), ivory, 0, 0, 26);
  face.name = "ivory";
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    const dot = mesh(
      body,
      new T.CircleGeometry(i % 3 ? 0.36 : 0.56, 12),
      luminous,
      15.85 * Math.sin(a),
      15.85 * Math.cos(a),
      26.07,
    );
    dot.name = "hour-marker";
  }
  const glass = new T.MeshPhysicalMaterial({
    color: 0xd7efff,
    transparent: true,
    opacity: 0.064,
    depthWrite: false,
    roughness: 0.12,
    clearcoat: 1,
    ior: 1.49,
    specularIntensity: 0.7,
  });
  lathe(glass, [
    [16.95, 28.55],
    [16.95, 29.15],
    [16.4, 29.38],
    [12, 29.66],
    [0.1, 29.83],
    [0, 29.83],
  ]);
  const crown = mesh(
    body,
    new T.CylinderGeometry(2.15, 2.15, 2.9, 32),
    steel,
    20.3,
    0,
    24.8,
  );
  crown.rotation.z = Math.PI / 2;
  for (let i = 0; i < 22; i++) {
    const t = (i * tau) / 22;
    round(
      body,
      rim,
      20.5,
      2.08 * Math.cos(t),
      24.8 + 2.08 * Math.sin(t),
      2.25,
      0.31,
      0.34,
      0.12,
    );
  }
  for (const s of [-1, 1]) {
    for (const dir of [-1, 1]) {
      const lug = round(
        body,
        steel,
        dir * 10.55,
        18.6 * s,
        22.65,
        3.3,
        10.8,
        4.5,
        1.2,
      );
      lug.rotation.x = -0.43 * s;
    }
    const pin = mesh(
      body,
      new T.CylinderGeometry(0.86, 0.86, 24.7, 16),
      rim,
      0,
      21.6 * s,
      21.1,
    );
    pin.rotation.z = Math.PI / 2;
    const loop = mesh(
      body,
      new T.CylinderGeometry(1.69, 1.69, 17.95, 24),
      hide,
      0,
      21.6 * s,
      21.1,
    );
    loop.rotation.z = Math.PI / 2;
  }
  // 表带绕椭圆腕面，端头弯向生耳。横截面沿外沿倒圆，再绕回内衬。
  const profile = [
    [-8.4, 0],
    [8.4, 0],
    [9, 0.55],
    [9, 2.05],
    [8.55, 2.55],
    [6.8, 2.8],
    [0, 3.15],
    [-6.8, 2.8],
    [-8.55, 2.55],
    [-9, 2.05],
    [-9, 0.55],
    [-8.4, 0],
  ];
  const pos: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  const edge = 0.82;
  const point = (t: number, h: number) => {
    const k = 1 - T.MathUtils.smoothstep(Math.min(t, tau - t), edge, 1.23);
    return [(28.14 + h) * Math.sin(t), (21.15 + h) * Math.cos(t) + k * 5.1];
  };
  for (let i = 0; i <= 104; i++) {
    const t = edge + ((tau - 2 * edge) * i) / 104;
    for (const [j, [x, h]] of profile.entries()) {
      const [y, z] = point(t, h);
      pos.push(x, y, z);
      uv.push(x / 14, t * 1.85);
      const b = pos.length / 3 - 1,
        a = b - profile.length;
      if (i && j) index.push(a - 1, b - 1, b, b, a, a - 1);
    }
  }
  const belt = new T.BufferGeometry();
  belt.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  belt.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  belt.setIndex(index);
  belt.computeVertexNormals();
  mesh(body, belt, hide);
  for (const x of [-7.45, 7.45])
    for (let t = 0.86; t < tau - 0.85; t += 0.137) {
      const [y, z] = point(t, 2.79),
        [y1, z1] = point(t + 0.074, 2.79);
      const thread = mesh(
        body,
        new T.CylinderGeometry(0.17, 0.17, Math.hypot(y - y1, z - z1), 5),
        stitch,
        x,
        (y + y1) / 2,
        (z + z1) / 2,
      );
      thread.rotation.x = Math.atan2(z1 - z, y1 - y);
    }
  for (const x of [-10.1, 10.1])
    round(body, steel, x, 0, -24.1, 2, 17, 2.3, 0.8);
  for (const y of [-8, 8]) round(body, rim, 0, y, -24.1, 21, 2.3, 2.1, 0.8);
  round(body, steel, 0, 0.6, -25, 1.45, 16, 1.35, 0.55);
  for (const y of [-14, 14])
    round(body, hide, 0, y, -21.7, 20, 4, 3, 1.25).rotation.x = y * 0.027;
  for (const y of [11, 16, 21]) {
    const a = Math.PI - Math.asin(y / 31),
      [b, c] = point(a, 3.2);
    mesh(body, new T.CircleGeometry(0.86, 12), ink, 0, b, c).rotation.x = -a;
  }
  batch(body);
  const hands = [
    group(root, "hour", 0, 0, 26.5),
    group(root, "minute", 0, 0, 27.14),
    group(root, "second", 0, 0, 27.79),
  ];
  for (const [i, o] of hands.entries()) {
    const len = [10, 14, 15.7][i],
      w = [1.85, 1.24, 0.39][i];
    const shape = new T.Shape();
    shape.moveTo(-w * 0.31, -(i === 2 ? 4.5 : 2.3));
    shape.lineTo(-w * 0.5, len * 0.7);
    shape.lineTo(0, len);
    shape.lineTo(w * 0.5, len * 0.7);
    shape.lineTo(w * 0.31, -(i === 2 ? 4.5 : 2.3));
    shape.closePath();
    mesh(
      o,
      new T.ExtrudeGeometry(shape, {
        depth: 0.18,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 1,
      }),
      i === 2 ? oxide : ink,
    );
    if (i !== 2)
      round(
        o,
        luminous,
        0,
        len * 0.49,
        0.24,
        w * 0.41,
        len * 0.51,
        0.075,
        0.025,
      );
  }
  mesh(
    body,
    new T.CylinderGeometry(0.91, 0.91, 2.43, 24),
    rim,
    0,
    0,
    27.39,
  ).rotation.x = Math.PI / 2;
  root.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.castShadow = false;
      o.receiveShadow = true;
    }
  });
  const clock = dialTime(hands);
  clock.sync();
  return {
    root,
    clock,
    hands,
    night(n: boolean) {
      ivory.emissiveIntensity = n ? 0.21 : 0;
      luminous.emissiveIntensity = n ? 0.46 : 0.02;
    },
  };
}
