import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { group, mesh, batch } from "../model";
import { apps } from "./apps";
import { display, W, H } from "./display";

export const width = 67,
  height = 142,
  face = 4.42;
function contour(w: number, h: number, r: number) {
  const a = w / 2,
    b = h / 2,
    s = new T.Shape();
  s.moveTo(a - r, b);
  s.lineTo(-a + r, b);
  s.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-a, -b + r);
  s.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5, false);
  s.lineTo(a - r, -b);
  s.absarc(a - r, -b + r, r, Math.PI * 1.5, 2 * Math.PI, false);
  s.lineTo(a, b - r);
  s.absarc(a - r, b - r, r, 0, Math.PI / 2, false);
  return s;
}
export function phone(now: () => number, unread: (n: number) => void) {
  const ui = display(apps(now, unread)),
    root = new T.Group();
  root.name = "phone";
  const caseSocket = group(root, "caseSocket");
  const body = group(root, "chassis"),
    camera = group(root, "optics");
  const frame = new T.MeshStandardMaterial({
    color: 0x6c807d,
    roughness: 0.39,
    metalness: 0.8,
  });
  const ceramic = new T.MeshStandardMaterial({
    color: 0x425456,
    roughness: 0.47,
    metalness: 0.34,
  });
  const dark = new T.MeshStandardMaterial({ color: 0x080d0e, roughness: 0.36 });
  const chrome = new T.MeshStandardMaterial({
    color: 0x85968b,
    roughness: 0.26,
    metalness: 0.9,
  });
  const lens = new T.MeshPhysicalMaterial({
    color: 0x131d31,
    clearcoat: 1,
    metalness: 0.52,
    roughness: 0.18,
  });
  const white = new T.MeshStandardMaterial({ color: 0xf9e5c5 });
  function slab(
    parent: T.Group,
    m: T.Material,
    w: number,
    h: number,
    r: number,
    z: number,
    d: number,
    b: number,
    x = 0,
    y = 0,
  ) {
    const geo = new T.ExtrudeGeometry(contour(w - 2 * b, h - 2 * b, r - b), {
      depth: d - 2 * b,
      curveSegments: 9,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 3,
    });
    return mesh(parent, geo, m, x, y, z - d / 2 + b);
  }
  slab(body, frame, 71.8, 149.6, 10, -0.14, 7.95, 1.12);
  slab(body, ceramic, 70.1, 147.8, 9.3, -3.98, 0.7, 0.27);
  slab(body, dark, 70.6, 148.4, 9.6, 3.79, 1.13, 0.42);
  const buttons = group(root, "controls");
  for (const [x, y, l] of [
    [35.89, 17, 17],
    [-35.89, 31, 11],
    [-35.89, 16, 11],
  ]) {
    mesh(
      buttons,
      new RoundedBoxGeometry(1.45, l, 2.48, 2, 0.6),
      chrome,
      x,
      y,
      0,
    );
  }
  mesh(
    buttons,
    new RoundedBoxGeometry(9.8, 1.2, 3.1, 2, 0.59),
    dark,
    0,
    -74.5,
    -0.1,
  );
  mesh(
    buttons,
    new RoundedBoxGeometry(7, 0.64, 0.83, 1, 0.2),
    frame,
    0,
    -74.93,
    -0.1,
  );
  for (let i = 0; i < 6; i++)
    for (const side of [-1, 1])
      mesh(
        buttons,
        new T.CylinderGeometry(0.6, 0.6, 0.66, 10),
        dark,
        side * (11 + 2 * i),
        -74.6,
        0,
      );
  for (const x of [-35.8, 35.8])
    for (const y of [-52, 52])
      mesh(
        buttons,
        new RoundedBoxGeometry(0.45, 1.24, 6.9, 1, 0.2),
        ceramic,
        x,
        y,
        0,
      );
  slab(camera, ceramic, 29, 47, 10, -5.21, 2.25, 0.55, 16, 46);
  const disc = (
    p: T.Group,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    r: number,
    d: number,
  ) => {
    const o = mesh(p, new T.CylinderGeometry(r, r, d, 48), m, x, y, z);
    o.rotation.x = Math.PI / 2;
    return o;
  };
  for (const y of [36, 56]) {
    disc(camera, chrome, 19, y, -6.55, 9, 1.4);
    disc(camera, dark, 19, y, -7.12, 8.38, 0.54);
    disc(camera, lens, 19, y, -7.43, 6.78, 0.43);
    disc(camera, dark, 19, y, -7.69, 3.6, 0.23);
    disc(camera, lens, 19, y, -7.88, 2.7, 0.22);
    disc(camera, chrome, 17.8, y + 1.45, -8.02, 0.55, 0.14);
  }
  disc(camera, white, 6.2, 47, -6.47, 2.65, 0.48);
  disc(camera, dark, 6.2, 39, -6.45, 1, 0.5);
  // 磨砂背板上的短划痕和天线隔断。
  for (let i = 0; i < 6; i++)
    mesh(
      body,
      new T.BoxGeometry(2 + i * 0.53, 0.075, 0.03),
      frame,
      -19 + i * 0.72,
      -54 + Math.sin(i * 1.8) * 2,
      -4.334,
    ).rotation.z = 0.57;
  const front = group(root, "receiver");
  disc(front, dark, 0, 66, 4.57, 2.28, 0.26);
  disc(front, lens, 0, 66, 4.74, 1.36, 0.15);
  mesh(
    front,
    new RoundedBoxGeometry(13, 0.73, 0.48, 1, 0.23),
    frame,
    0,
    72.22,
    4.35,
  );
  const geo = new T.ShapeGeometry(contour(width, height, 8), 12);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++)
    geo.attributes.uv.setXY(
      i,
      p.getX(i) / width + 0.5,
      p.getY(i) / height + 0.5,
    );
  const light = new T.MeshBasicMaterial({ map: ui.texture });
  const screen = mesh(root, geo, light, 0, 0, face);
  screen.name = "display";
  const glass = mesh(
    root,
    new T.ShapeGeometry(contour(69.8, 147.45, 9.3), 10),
    new T.MeshPhysicalMaterial({
      color: 0xa9cfcf,
      transparent: true,
      opacity: 0.042,
      clearcoat: 0.46,
      roughness: 0.19,
      depthWrite: false,
    }),
    0,
    0,
    4.52,
  );
  glass.name = "coverGlass";
  for (const part of [body, camera, buttons, front]) batch(part);
  root.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.castShadow = false;
      o.receiveShadow = o !== screen && o !== glass;
    }
  });
  const ray = new T.Raycaster(),
    ndc = new T.Vector2();
  function pick(
    cam: T.Camera,
    canvas: HTMLCanvasElement,
    x: number,
    y: number,
  ) {
    const r = canvas.getBoundingClientRect();
    ndc.set((2 * (x - r.left)) / r.width - 1, 1 - (2 * (y - r.top)) / r.height);
    ray.layers.mask = cam.layers.mask;
    ray.setFromCamera(ndc, cam);
    const hit = ray.intersectObject(screen, false)[0];
    if (!hit?.uv) return;
    const u = hit.uv.x,
      v = hit.uv.y;
    if (Math.hypot((u - 0.5) * width, (v - 0.5) * height - 66) < 2.32) return;
    return { x: u * W, y: (1 - v) * H, key: ui.hit(u * W, (1 - v) * H) };
  }
  function update(night: boolean) {
    ui.draw();
    light.color.setScalar(night ? 0.53 : 1.12);
  }
  return { root, screen, ui, pick, update, frame, glass, caseSocket };
}
export type Phone = ReturnType<typeof phone>;
