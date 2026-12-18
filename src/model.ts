import { begin } from "./startup/trace";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type P = T.Object3D;
export type V = [number, number, number];
export type M = T.Material;
export const pi = Math.PI,
  tau = 2 * pi;
export function random(seed: number) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
let rng = random(81);
export function group(p: P, name: string, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.name = name;
  g.position.set(x, y, z);
  p.add(g);
  return g;
}
export function mesh(p: P, geo: T.BufferGeometry, m: M, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = !m.transparent;
  p.add(o);
  return o;
}
const boxes = new Map<string, T.BufferGeometry>();
// Long grain along the longest dimension. Sample different faces from the board.
export function box(
  p: P,
  m: M,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0,
) {
  const wood = m.userData.wood;
  const k = [w, h, d, r, wood ? Math.floor(rng() * 12) : 0].join();
  if (!boxes.has(k)) {
    const geo = r
      ? new RoundedBoxGeometry(w, h, d, r >= 0.009 ? 3 : 1, r)
      : new T.BoxGeometry(w, h, d);
    if (wood) {
      const { position: q, uv, normal: n } = geo.attributes,
        sz = [w, h, d],
        a = sz.indexOf(Math.max(...sz)),
        s = rng(),
        t = rng(),
        color = [];
      for (let i = 0; i < q.count; i++) {
        const nn = [
          Math.abs(n.getX(i)),
          Math.abs(n.getY(i)),
          Math.abs(n.getZ(i)),
        ];
        const axis = nn.indexOf(Math.max(...nn)),
          u = axis === a ? (a + 1) % 3 : a,
          v = 3 - axis - u;
        uv.setXY(
          i,
          s + q.getComponent(i, u) / 2.08,
          t + q.getComponent(i, v) / 1.04,
        );
        const edge = 1 - nn[axis],
          fade = 0.83 + 0.19 * s;
        color.push(fade + edge * 1.1, fade + edge * 1.38, fade + edge * 1.52);
      }
      geo.setAttribute("color", new T.Float32BufferAttribute(color, 3));
    }
    boxes.set(k, geo);
  }
  return mesh(p, boxes.get(k)!, m, x, y, z);
}
export function reset() {
  boxes.clear();
  rng = random(81);
}
export function cyl(
  p: P,
  m: M,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  top = r,
  n = 32,
) {
  return mesh(p, new T.CylinderGeometry(top, r, h, n), m, x, y, z);
}
export function rod(p: P, m: M, a: V, b: V, r: number, t = r, n = 16) {
  const v = new T.Vector3(...b).sub(new T.Vector3(...a)),
    o = cyl(
      p,
      m,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      r,
      v.length(),
      t,
      n,
    );
  o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize());
  return o;
}
export function oval(
  p: P,
  m: M,
  x: number,
  y: number,
  z: number,
  a: number,
  b = a,
  c = a,
  n = 24,
) {
  const o = mesh(p, new T.SphereGeometry(1, n, Math.max(6, n / 2)), m, x, y, z);
  o.scale.set(a, b, c);
  return o;
}
export function tube(p: P, m: M, path: V[], r: number, n = 24, sides = 10) {
  return mesh(
    p,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(path.map((v) => new T.Vector3(...v))),
      n,
      r,
      sides,
    ),
    m,
  );
}
export function lathe(
  p: P,
  m: M,
  profile: number[][],
  x = 0,
  y = 0,
  z = 0,
  s = 64,
) {
  return mesh(
    p,
    new T.LatheGeometry(
      profile.map(([r, h]) => new T.Vector2(r, h)),
      s,
    ),
    m,
    x,
    y,
    z,
  );
}
export function ring(
  p: P,
  m: M,
  x: number,
  y: number,
  z: number,
  r: number,
  t: number,
  n = 56,
) {
  const o = mesh(p, new T.TorusGeometry(r, t, 8, n), m, x, y, z);
  o.rotation.x = pi / 2;
  return o;
}
export function surface(
  p: P,
  m: M,
  w: number,
  h: number,
  fn: (u: number, v: number) => V,
) {
  const geo = new T.PlaneGeometry(1, 1, w, h),
    { uv, position } = geo.attributes;
  for (let i = 0; i < uv.count; i++)
    position.setXYZ(i, ...fn(uv.getX(i), uv.getY(i)));
  geo.computeVertexNormals();
  return mesh(p, geo, m);
}
// Only collapse explicitly static subtrees. Keep hinges and pickup origins intact.
export function batch(p: P) {
  const end = begin("batch." + p.name);
  p.updateWorldMatrix(true, true);
  const inv = p.matrixWorld.clone().invert(),
    sets = new Map<M, T.Mesh[]>();
  p.traverse((o) => {
    if (
      o instanceof T.Mesh &&
      !o.material.transparent &&
      !(o instanceof T.InstancedMesh)
    ) {
      if (!sets.has(o.material)) sets.set(o.material, []);
      sets.get(o.material)!.push(o);
    }
  });
  for (const [m, list] of sets) {
    if (list.length < 2) continue;
    // 这些静态模型使用浮点位置、法线、UV 及可选顶点色。一次分配最终缓冲，直接写入父空间。
    let count = 0,
      indices = 0,
      hasIndex = false;
    const channels = new Map<string, number>();
    for (const { geometry: g } of list) {
      count += g.attributes.position.count;
      indices += g.index?.count ?? g.attributes.position.count;
      hasIndex ||= !!g.index;
      for (const [key, attribute] of Object.entries(g.attributes))
        channels.set(key, attribute.itemSize);
    }
    if (m.userData.wood) channels.set("color", 3);
    const result = new T.BufferGeometry();
    for (const [key, size] of channels) {
      const data = new Float32Array(count * size);
      if (key === "color") data.fill(1);
      result.setAttribute(key, new T.BufferAttribute(data, size));
    }
    const index = hasIndex
      ? count > 65535
        ? new Uint32Array(indices)
        : new Uint16Array(indices)
      : null;
    const matrix = new T.Matrix4(),
      normal = new T.Matrix3(),
      v = new T.Vector3();
    let vertex = 0,
      cursor = 0;
    for (const o of list) {
      const g = o.geometry,
        attrs = g.attributes,
        n = attrs.position.count;
      matrix.multiplyMatrices(inv, o.matrixWorld);
      normal.getNormalMatrix(matrix);
      for (const [key, a] of Object.entries(attrs)) {
        const dest = result.attributes[key].array;
        if (key === "position" || key === "normal") {
          const point = key === "position";
          for (let i = 0; i < n; i++) {
            v.fromBufferAttribute(a, i);
            if (point) v.applyMatrix4(matrix);
            else v.applyNormalMatrix(normal);
            v.toArray(dest, (vertex + i) * 3);
          }
        } else {
          if (a instanceof T.InterleavedBufferAttribute || a.normalized) {
            for (let i = 0; i < n; i++)
              for (let j = 0; j < a.itemSize; j++)
                dest[(vertex + i) * a.itemSize + j] = a.getComponent(i, j);
          } else dest.set(a.array, vertex * a.itemSize);
        }
      }
      if (index) {
        const source = g.index;
        if (source)
          for (let j = 0; j < source.count; j++)
            index[cursor++] = vertex + source.getX(j);
        else for (let j = 0; j < n; j++) index[cursor++] = vertex + j;
      }
      vertex += n;
      o.removeFromParent();
    }
    if (index) result.setIndex(new T.BufferAttribute(index, 1));
    mesh(p, result, m);
  }
  end();
}
