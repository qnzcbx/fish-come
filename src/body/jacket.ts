import * as T from "three";
import { grain, type Arm } from "../hands/rig";
import { profile } from "../hands/sleeve";
import { armBounds } from "./frame";
import pattern from "./pattern.json";

const V = T.Vector3,
  Q = T.Quaternion,
  M = T.MathUtils;
const down = new V(0, -1, 0),
  pi = Math.PI;
const smooth = (x: number, l = 0, h = 1) => M.smoothstep(x, l, h);
const n = 16,
  cols = 20,
  neck = 8,
  segments = n * 2;

// 每个动作的手腕和手指仍由原 IK 控制。把两条链投到同一个胸腔坐标系，
// 在毫米空间里计算锁骨、肩袖和肘弯，再整体变换到世界空间。
export function jacket(left: Arm, right: Arm) {
  const root = new T.Group();
  root.name = "upper-body";
  root.scale.setScalar(0.001);
  const positions: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    indices: number[] = [],
    influences: number[] = [];
  const seams: [number, number][] = [];
  function vertex(u: number, v: number, shade: number, clav = 0, arm = 0) {
    const i = positions.length / 3;
    positions.push(0, 0, 0);
    uv.push(u / 43, v / 43);
    colors.push(shade, shade, shade);
    influences.push(1 - clav - arm, clav, arm);
    return i;
  }
  function quad(a: number, b: number, c: number, d: number, reverse: boolean) {
    if (reverse) indices.push(a, d, c, c, b, a);
    else indices.push(a, b, c, c, d, a);
  }
  function grid(
    rows: number,
    cols: number,
    reverse: boolean,
    fn: (i: number, j: number) => number,
  ) {
    const ids: number[][] = [];
    for (let i = 0; i <= rows; i++) {
      const row: number[] = [];
      ids.push(row);
      for (let j = 0; j <= cols; j++) {
        row.push(fn(i, j));
        if (i && j)
          quad(ids[i - 1][j - 1], ids[i - 1][j], row[j], row[j - 1], reverse);
      }
    }
    return ids;
  }
  const bone = (name: string, parent: T.Object3D) => {
    const b = new T.Bone();
    b.name = name;
    parent.add(b);
    return b;
  };
  const spine = bone("spine", root),
    chest = bone("chest", spine),
    neckBone = bone("neck", chest);
  spine.position.set(0, -565, pattern.spine);
  chest.position.set(0, 290, -8);
  neckBone.position.set(0, 275 - pattern.neck, 8);
  const p = new V(),
    q = new V(),
    tmp = new V(),
    inv = new T.Matrix4();
  const rows = n + 18;
  function panel(s: number, f: number) {
    // 前后身在肩斜线上合片。袖窿两侧各十六段，侧缝从腋窝以下开始。
    const rest: T.Vector3[] = [],
      weights: number[] = [];
    const ids = grid(rows, cols, s * f < 0, (i, j) => {
      const u = j / cols,
        t = Math.min(i / n, 1),
        a = pi * t;
      const side = j >= neck,
        angle = Math.min(1, j / neck) * pi * 0.5;
      const h = i <= n ? M.lerp(144, 320, t) : 320 + 20 * (i - n);
      const lt = Math.max(0, (h - 320) / 40),
        k = Math.min(Math.floor(lt), pattern.sections.length - 2);
      const lower = (d: number) =>
        M.lerp(
          pattern.sections[k][d],
          pattern.sections[k + 1][d],
          Math.min(1, lt - k),
        );
      const w =
        i < n
          ? M.lerp(171, pattern.sections[0][1], t) - 19 * Math.sin(a)
          : 151 + 9 * Math.cos((h - 325) * 0.017) + 6 * smooth(h, 460, 540);
      const depth =
        i < n
          ? M.lerp(87, pattern.depth, smooth(t, 0, 0.98))
          : Math.min(115, lower(2));
      const curve = (u * pi) / 2;
      const shoulder = (j - neck) / (cols - neck);
      const mix = 1 - (1 - t) ** 1.62;
      const x0 = side ? 70 + 101 * shoulder : 70 * Math.sin(angle);
      const y0 = side
        ? 118 + 26 * shoulder
        : 118 + (f > 0 ? 55 : 5) * Math.cos(angle) ** 2;
      const z0 = side ? 152 - 63 * shoulder : 152 - f * 62 * Math.cos(angle);
      const edge = 91 + 39 * t;
      const half = Math.asin(Math.min(0.99, (78 * Math.sin(a)) / depth));
      const z1 = edge - f * depth * Math.cos((pi * 0.5 - half) * u);
      const x1 = (w * Math.sin((pi * 0.5 - half) * u)) / Math.cos(half);
      let x = M.lerp(x0, x1, mix),
        y = M.lerp(y0 + 176 * t, h, mix),
        z = M.lerp(z0, z1, mix);
      const outside = smooth(u, 0.46, 1) * smooth(t, 0, 0.29);
      z = M.lerp(z, z1, outside * (1 - mix));
      x = M.lerp(x, x1, outside * (1 - mix));
      if (i === 0) {
        x = x0;
        y = y0;
        z = z0;
      }
      if (i > n) {
        z += 0.02 * (h - 320);
        y = h + 4 * Math.cos(3 * u) * smooth(h, 540, 660);
      }
      if (f > 0 && j < 4) x *= [1, 0.73, 0.65, 0.84][j];
      // 门襟双压线、胸前纵褶和后背的少量松量。
      const ripple =
        (Math.sin(x * 0.095 + y * 0.011) +
          0.53 * Math.sin(x * 0.171 - y * 0.019)) *
        smooth(x, 18, 48) *
        (1 - u * u);
      const drape = (1.35 + 2.7 * smooth(y, 315, 600)) * smooth(i, 0, 7);
      const placket = f > 0 ? (j < 2 ? 2.1 : j === 2 ? -0.6 : 0) : 0;
      z -=
        f *
        (ripple * drape +
          placket +
          2 * Math.sin(y * 0.112 + u * 4) * smooth(y, 430, 595) * (1 - u));
      const clav = smooth(u, 0.22, 1) * (1 - smooth(h, 178, 380));
      const tint =
        (j === 2 && f > 0 ? 0.82 : j === 1 && f > 0 ? 1.07 : 1) *
        (i === 0 ? 0.85 : i === 1 ? 1.03 : i === rows - 1 ? 0.85 : 1);
      rest.push(new V(s * x, -y, z));
      weights.push(clav);
      return vertex(s * (x0 * (1 - mix) + curve * 155 * mix), y, tint, clav);
    });
    const collar = grid(6, neck, s * f > 0, (i, j) =>
      vertex(s * j * 13, -i * 6, [0.76, 1.05, 1, 0.99, 1.05, 0.88, 0.64][i]),
    );
    for (let j = 0; j <= neck; j++) seams.push([ids[0][j], collar[0][j]]);
    return { ids, collar, rest, weights, s, f };
  }
  const panels = [panel(-1, 1), panel(-1, -1), panel(1, 1), panel(1, -1)];
  for (const f of [0, 1]) {
    const l = panels[f],
      r = panels[f + 2];
    for (let i = 0; i <= rows; i++) seams.push([l.ids[i][0], r.ids[i][0]]);
    for (let i = 0; i <= 6; i++) seams.push([l.collar[i][0], r.collar[i][0]]);
  }
  // 门襟上的浅色扣与衣片共用一个绘制批次，扣边沿前胸斜率放置。
  [4, 10, 16, 20, 24, 28].forEach((row) => {
    const mid = panels[0].rest[row * (cols + 1)],
      tangent = panels[0].rest[(row + 1) * (cols + 1)]
        .clone()
        .sub(panels[0].rest[(row - 1) * (cols + 1)])
        .normalize();
    const out = new V(0, -tangent.z, tangent.y);
    const pts = grid(3, 12, true, (i, j) => {
      const a = (j * pi) / 6,
        r = [5.4, 5.2, 4.1, 0.82][i];
      const k = vertex(
        Math.sin(a) * r,
        Math.cos(a) * r,
        [0.22, 0.64, 0.82, 0.32][i],
      );
      const point = mid
        .clone()
        .addScaledVector(tangent, r * Math.cos(a))
        .addScaledVector(out, [0.3, 2, 2.45, 1.91][i]);
      point.x += r * Math.sin(a);
      point.toArray(positions, 3 * k);
      return k;
    });
    for (const ring of pts) seams.push([ring[0], ring[12]]);
  });
  const sections = [-381, -362, -339, ...profile.slice(4).map(([x]) => x)];
  const radii = [
    60,
    58,
    56,
    ...profile
      .slice(4)
      .map(([, r], i) => r + (i >= 28 ? 3 : i >= 5 && i <= 6 ? -2 : 0)),
  ];
  const bridge = 9;
  function side(s: number, arm: Arm) {
    const front = panels[s < 0 ? 0 : 2],
      back = panels[s < 0 ? 1 : 3];
    for (let i = n; i <= rows; i++)
      seams.push([front.ids[i][cols], back.ids[i][cols]]);
    for (let j = neck; j <= cols; j++)
      seams.push([front.ids[0][j], back.ids[0][j]]);
    for (let i = 0; i <= 6; i++)
      seams.push([front.collar[i][neck], back.collar[i][neck]]);
    const edge = Array.from({ length: segments + 1 }, (_, j) =>
      j <= n ? front.ids[j][cols] : back.ids[segments - j][cols],
    );
    const rings = grid(
      bridge + sections.length - 1,
      segments,
      s > 0,
      (i, j) => {
        const a = (j * pi) / n,
          step = i - bridge;
        const hem = step + 4;
        const shade =
          step < 0
            ? [0.63, 1.08, 0.97, 1, 1, 1, 1, 1, 1][i]
            : hem >= 36
              ? 0.58
              : hem === 31 || hem === 24
                ? 0.78
                : hem === 19
                  ? 0.59
                  : hem === 30 || hem === 32
                    ? 1.1
                    : 1;
        const y =
          i < bridge
            ? M.lerp(-539 - 44 * Math.cos(a), sections[0], i / bridge)
            : sections[step];
        const k = smooth(i, 0, bridge);
        const clav = (1 - k) * (1 - smooth((1 - Math.cos(a)) * 0.5, 0.32, 1));
        return vertex((j * 408) / segments, y, shade, clav, k);
      },
    );
    for (const row of rings) seams.push([row[0], row[segments]]);
    for (let j = 0; j <= segments; j++) seams.push([edge[j], rings[0][j]]);
    const clavicle = bone(s > 0 ? "clavicle.R" : "clavicle.L", chest);
    const joint = bone("shoulder", clavicle),
      elbow = bone("elbow", joint),
      wrist = bone("wrist", elbow);
    return {
      s,
      arm,
      bounds: armBounds(arm),
      edge,
      rings,
      front,
      back,
      clavicle,
      joint,
      elbow,
      wrist,
      shoulder: new V(),
      e: new V(),
      w: new V(),
      delta: new V(),
      upper: new V(),
      lower: new V(),
    };
  }
  const sides = [side(-1, left), side(1, right)];
  const geo = new T.BufferGeometry();
  const pos = new T.Float32BufferAttribute(positions, 3).setUsage(
    T.DynamicDrawUsage,
  );
  geo.setAttribute("position", pos);
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  const cloth = grain(128, "linen");
  cloth.anisotropy = 4;
  const texels = cloth.image.data as Uint8Array;
  for (let i = 0; i < texels.length; i += 4) {
    const value = 190 + (texels[i] - 186) * 0.54;
    texels[i] = texels[i + 1] = texels[i + 2] = value;
  }
  const material = new T.MeshStandardMaterial({
    color: 0xe6dfca,
    vertexColors: true,
    map: cloth,
    roughness: 0.94,
    side: T.DoubleSide,
  });
  const mesh = new T.Mesh(geo, material);
  mesh.name = "linen-shirt";
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  material.onBeforeCompile = left.skin.material.onBeforeCompile;
  mesh.layers.set(2);
  root.add(mesh);
  const set = (i: number, v: T.Vector3) => pos.setXYZ(i, v.x, v.y, v.z);
  type Side = (typeof sides)[number];
  function solve(b: Side, active: boolean) {
    const { arm, s, shoulder, e, w, upper, lower, delta } = b;
    if (active) {
      arm.root.updateWorldMatrix(true, true);
      b.bounds();
      shoulder.setFromMatrixPosition(arm.upper.matrixWorld).applyMatrix4(inv);
      e.setFromMatrixPosition(arm.fore.matrixWorld).applyMatrix4(inv);
      w.setFromMatrixPosition(arm.wrist.matrixWorld).applyMatrix4(inv);
    } else {
      shoulder.set(s * pattern.span, -pattern.shoulder, 62);
      e.set(s * 250, -494, 95);
      w.set(s * 245, -728, 7);
    }
    upper.subVectors(e, shoulder).normalize();
    lower.subVectors(w, e).normalize();
    // 锁骨随外展抬升，前伸时肩胛前引。胸骨不随手腕平移。
    const raise = smooth(upper.y, -1, 0.2);
    delta.set(
      s * (M.clamp(s * shoulder.x - pattern.span, -26, 46) * 0.74 - 5 * raise),
      M.clamp(shoulder.y + 190, -28, 32) * 0.57 + raise * 14,
      M.clamp((shoulder.z - 50) * 0.52, -47, 30) + Math.min(0, upper.z) * 13,
    );
    b.clavicle.position.set(s * 25, 68, -22);
    // 锁骨局部 X 轴沿胸锁关节至肩点，前臂链继承肩点的局部方向。
    const reach = p
      .copy(shoulder)
      .sub(b.clavicle.position)
      .sub(chest.position)
      .sub(spine.position);
    b.joint.position.set(s * reach.length(), 0, 0);
    b.clavicle.quaternion.setFromUnitVectors(q.set(s, 0, 0), reach.normalize());
    b.joint.quaternion
      .copy(b.clavicle.quaternion)
      .invert()
      .multiply(rot.setFromUnitVectors(down, upper));
    b.elbow.position.set(0, -shoulder.distanceTo(e), 0);
    b.elbow.quaternion
      .copy(rot)
      .invert()
      .multiply(turn.setFromUnitVectors(down, lower));
    b.wrist.position.set(0, -e.distanceTo(w), 0);
  }
  function drape({ front, back, delta }: Side) {
    for (const { ids, collar, rest, weights, f } of [front, back]) {
      for (let i = 0, k = 0; i <= rows; i++)
        for (let j = 0; j <= cols; j++, k++) {
          p.copy(rest[k]).addScaledVector(delta, weights[k]);
          set(ids[i][j], p);
        }
      for (let j = 0; j <= neck; j++) {
        const roll = f > 0 ? smooth(j, 0, 4) : 1;
        p.fromBufferAttribute(pos, ids[0][j]);
        for (let i = 0; i <= 6; i++) {
          q.copy(p);
          const fold = [0, 1, 3, 3, 4, 1, -2][i];
          q.y += [0, 3, 7, 14, 18, 19, 13][i] * (0.26 + 0.74 * roll);
          q.z -= f * fold * Math.cos((j * pi) / 16);
          q.x += Math.sign(p.x) * fold * Math.sin((j * pi) / 16);
          set(collar[i][j], q);
        }
      }
    }
  }
  const turn = new Q(),
    bend = new Q(),
    rot = new Q(),
    outer = new V(),
    forward = new V(),
    center = new V(),
    axis = new V();
  const c1 = new V(),
    c2 = new V(),
    tip = new V();
  // 褶纹和卷边在衣片局部坐标中只制作一次，逐帧仅变换各截面基向量。
  const cut = sections.map((x, i) => {
    const cuff = i >= 16;
    return Array.from({ length: segments + 1 }, (_, j) => {
      const a = (j * pi) / n,
        fold = cuff ? 1.6 : 4.8;
      const ripple =
        Math.sin(a * 5 + 0.019 * x) +
        0.57 * Math.sin(a * 8 - 0.033 * x) +
        0.35 * Math.cos(a * 11 + 0.06 * x);
      const r =
        radii[i] +
        ripple * fold * 0.42 +
        Math.sin(2 * a - 0.006 * x) * 1.5 +
        (cuff ? 0 : 1.85 * Math.sin(0.039 * x + 3 * a));
      const u =
        Math.sin(a + 0.6) * fold * 1.6 +
        Math.cos(a * 3 + x * 0.013) * fold * 0.74;
      return new V(Math.cos(a) * r, Math.sin(a) * r, u);
    });
  });
  function sleeve({ s, e, upper, lower, edge, rings }: Side) {
    // 将上臂的横截面沿肘弯平行移动。袖布不承担来自手掌旋转的全部扭转。
    turn.setFromUnitVectors(down, upper);
    bend.setFromUnitVectors(upper, lower);
    for (let i = 0; i < sections.length; i++) {
      const x = sections[i],
        d = x + 250;
      const t = smooth(d, -97, 97);
      rot.identity().slerp(bend, t).multiply(turn);
      outer.set(s, 0, 0).applyQuaternion(rot);
      forward.set(0, 0, -1).applyQuaternion(rot);
      axis.copy(down).applyQuaternion(rot);
      center
        .copy(e)
        .addScaledVector(upper, d * (1 - t))
        .addScaledVector(lower, d * t);
      center.addScaledVector(tmp.subVectors(lower, upper), t * (1 - t) * 32);
      for (let j = 0; j <= segments; j++) {
        const local = cut[i][j];
        p.copy(center)
          .addScaledVector(outer, local.x)
          .addScaledVector(forward, local.y)
          .addScaledVector(axis, local.z);
        set(rings[i + bridge][j], p);
      }
    }
    // 袖窿到肱骨截面按三次曲线过渡。腋下留短楔形布片，肩线方向留出袖山长度。
    for (let j = 0; j <= segments; j++) {
      const a = (j * pi) / n,
        h = (1 + Math.cos(a)) * 0.5;
      p.fromBufferAttribute(pos, edge[j]);
      tip.fromBufferAttribute(pos, rings[bridge][j]);
      const span = p.distanceTo(tip);
      c1.copy(p).addScaledVector(
        tmp.set(s * (0.75 + 0.25 * h), 0.09 * h - 0.34, Math.sin(a) * 0.24),
        span * (0.19 + 0.21 * h),
      );
      c2.copy(tip).addScaledVector(upper, -span * (0.24 + 0.23 * h));
      for (let i = 0; i < bridge; i++) {
        const t = i / bridge,
          r = 1 - t;
        q.copy(p)
          .multiplyScalar(r * r * r)
          .addScaledVector(c1, 3 * r * r * t)
          .addScaledVector(c2, 3 * r * t * t)
          .addScaledVector(tip, t * t * t);
        const wrinkle =
          (Math.sin(5 * a + 1.7 * t) + 0.6 * Math.cos(8 * a - 2 * t)) *
          Math.sin(pi * t) *
          2.45;
        q.x += s * wrinkle * h;
        q.z -= wrinkle * Math.sin(a);
        q.y += wrinkle * h * 0.7;
        set(rings[i][j], q);
      }
    }
  }
  // 缝合 UV 分片的同位点。只对袖窿和肩线使用四邻域松弛，避免压平卷袖细节。
  const links = Array.from({ length: pos.count }, (_, i) => i);
  const find = (i: number): number =>
    links[i] === i ? i : (links[i] = find(links[i]));
  for (const [a, b] of seams) links[find(a)] = find(b);
  const adjacent = Array.from({ length: pos.count }, () => new Set<number>()),
    strength = new Float32Array(pos.count);
  for (let i = 0; i < indices.length; i += 6) {
    const [a, b, c, , d] = indices.slice(i, i + 6).map(find);
    for (const [j, k] of [
      [a, b],
      [b, c],
      [c, d],
      [d, a],
    ]) {
      adjacent[j].add(k);
      adjacent[k].add(j);
    }
  }
  for (const panel of panels)
    panel.ids.forEach((row, i) =>
      row.forEach((id, j) => {
        strength[find(id)] = 0.66 * smooth(j, 5, 17) * (1 - smooth(i, 14, 22));
      }),
    );
  for (const side of sides)
    side.rings.forEach((row, i) =>
      row.forEach((id) => (strength[find(id)] = 0.72 * (1 - smooth(i, 3, 9)))),
    );
  const weights: number[] = [],
    offsets: number[] = [],
    pair: number[] = [];
  for (let j = 0; j < pos.count; j++) {
    if (find(j) !== j) {
      pair.push(j * 3, find(j) * 3);
      continue;
    }
    if (!strength[j]) continue;
    const list = [...adjacent[j]];
    offsets.push(j * 3, list.length, ...list.map((i) => 3 * i));
    weights.push(strength[j]);
  }
  const buf = pos.array,
    work = new Float32Array(buf.length);
  function relax() {
    for (let pass = 0; pass < 7; pass++) {
      let j = 0;
      for (let i = 0; i < weights.length; i++) {
        const id = offsets[j++],
          n = offsets[j++],
          w = weights[i];
        let x = 0,
          y = 0,
          z = 0;
        for (let k = 0; k < n; k++) {
          const a = offsets[j++];
          x += buf[a];
          y += buf[a + 1];
          z += buf[a + 2];
        }
        work[id] = M.lerp(buf[id], x / n, w);
        work[id + 1] = M.lerp(buf[id + 1], y / n, w);
        work[id + 2] = M.lerp(buf[id + 2], z / n, w);
      }
      for (let k = 0; k < offsets.length; k += 2 + offsets[k + 1]) {
        const id = offsets[k];
        buf[id] = work[id];
        buf[id + 1] = work[id + 1];
        buf[id + 2] = work[id + 2];
      }
    }
    for (let k = 0; k < pair.length; k += 2) {
      const id = pair[k],
        a = pair[k + 1];
      buf[id] = buf[a];
      buf[id + 1] = buf[a + 1];
      buf[id + 2] = buf[a + 2];
    }
  }
  let ms = 0,
    frames = 0;
  const viewEye = new V();
  function update(eye: T.Vector3, yaw: number, l = true, r = true) {
    const start = performance.now();
    viewEye.copy(eye);
    root.position.copy(eye);
    root.rotation.y = yaw;
    root.updateWorldMatrix(true, false);
    inv.copy(root.matrixWorld).invert();
    for (const b of sides) {
      solve(b, b.s < 0 ? l : r);
      drape(b);
      sleeve(b);
    }
    relax();
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    const normals = geo.attributes.normal;
    // 三块裁片交会时统一向代表点累加，最后一次写回，避免次序造成法线裂缝。
    for (let k = 0; k < pair.length; k += 2) {
      const a = pair[k] / 3,
        b = pair[k + 1] / 3;
      p.fromBufferAttribute(normals, a).add(q.fromBufferAttribute(normals, b));
      normals.setXYZ(b, p.x, p.y, p.z);
    }
    for (let k = 0; k < pair.length; k += 2) {
      const a = pair[k] / 3,
        b = pair[k + 1] / 3;
      p.fromBufferAttribute(normals, b).normalize();
      normals.setXYZ(a, p.x, p.y, p.z);
      normals.setXYZ(b, p.x, p.y, p.z);
    }
    frames++;
    ms += performance.now() - start;
  }
  function dispose() {
    root.removeFromParent();
    geo.dispose();
    material.dispose();
    cloth.dispose();
  }
  return {
    root,
    mesh,
    spine,
    chest,
    neckBone,
    influences,
    sides,
    seams,
    update,
    dispose,
    viewEye,
    stats: () => ({ frames, ms }),
  };
}
