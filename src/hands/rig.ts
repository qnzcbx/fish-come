import * as T from "three";
import { random } from "../model";

export const poses = [
  "自然放松",
  "张开手掌",
  "握拳",
  "手腕屈伸",
  "旋前与旋后",
  "拇指对掌",
  "双指捏合",
  "圆柱抓握",
  "抬腕看表",
];
export const limits = (index: number): [number, number] =>
  index === 4
    ? [-36, 38]
    : index < 4
      ? [-26, 26]
      : index < 9
        ? [-6, 10]
        : index < 12
          ? [-20, 35]
          : index < 24
            ? [-10, 40]
            : [-32, 32];
export const digits = ["thumb", "index", "middle", "ring", "little"];
const V = T.Vector3,
  Q = T.Quaternion,
  rad = Math.PI / 180;
const xAxis = new V(1, 0, 0),
  yAxis = new V(0, 1, 0),
  zAxis = new V(0, 0, 1);
const smooth = (t: number) => T.MathUtils.smoothstep(t, 0, 1);

export function grain(n: number, kind: "linen" | "skin" | "strap") {
  const data = new Uint8Array(n * n * 4),
    rng = random(99);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (x + n * y) * 4;
      const h =
        kind === "linen"
          ? 158 +
            22 * Math.cos((Math.PI * x) / 2) +
            19 * Math.sin((Math.PI * y) / 3.2) +
            rng() * 56
          : kind === "strap"
            ? 145 + rng() * 76 + 18 * Math.sin(x * 0.36 + Math.sin(y * 0.3) * 2)
            : 150 + rng() * 80;
      data[i] = data[i + 1] = data[i + 2] = h;
      data[i + 3] = 255;
    }
  const tex = new T.DataTexture(data, n, n);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export async function createArm(study = false, supplied?: ArrayBuffer) {
  const base = "/assets/hands/";
  const [buf, map] = await Promise.all([
    supplied ??
      fetch(base + (study ? "study" : "arm") + ".bin").then((r) => {
        if (!r.ok) throw Error(r.url);
        return r.arrayBuffer();
      }),
    study ? new T.TextureLoader().loadAsync(base + "study.png") : null,
  ]);
  if (map) map.colorSpace = T.SRGBColorSpace;
  const len = new DataView(buf).getUint32(0, true);
  const { count: n, j }: { count: number; j: number[][] } = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buf, 4, len)),
  );
  const geo = new T.BufferGeometry();
  let off = 4 + len;
  function attr(
    name: string,
    a: Float32Array | Uint16Array | Uint8Array,
    size: number,
    normalize = false,
  ) {
    geo.setAttribute(name, new T.BufferAttribute(a, size, normalize));
    off += a.byteLength;
  }
  attr("position", new Float32Array(buf, off, n * 3), 3);
  attr("uv", new Float32Array(buf, off, n * 2), 2);
  attr("skinIndex", new Uint8Array(buf, off, n * 4), 4);
  attr("skinWeight", new Uint16Array(buf, off, n * 4), 4, true);
  const col = new Uint8Array(buf, off, n * 3);
  const colors = new Float32Array(n * 3),
    sample = new T.Color();
  for (let i = 0; i < n; i++)
    sample
      .setRGB(
        col[i * 3] / 255,
        col[i * 3 + 1] / 255,
        col[i * 3 + 2] / 255,
        T.SRGBColorSpace,
      )
      .toArray(colors, i * 3);
  geo.setAttribute("color", new T.BufferAttribute(colors, 3));
  off += 4 * n;
  geo.setIndex(new T.BufferAttribute(new Uint16Array(buf, off), 1));
  // FBX 导出拆开了每个三角形。在保留 UV 接缝时共用同位置的平滑法线。
  if (study) {
    const p = geo.getAttribute("position");
    const ids = new Map<string, number>();
    const index: number[] = [];
    for (let i = 0; i < n; i++) {
      const key = [p.getX(i), p.getY(i), p.getZ(i)].join();
      if (!ids.has(key)) ids.set(key, i);
      index.push(ids.get(key)!);
    }
    const proxy = new T.BufferGeometry();
    proxy.setAttribute("position", p);
    proxy.setIndex(index);
    proxy.computeVertexNormals();
    const normals = proxy.getAttribute("normal"),
      out = new T.Float32BufferAttribute(new Float32Array(n * 3), 3);
    index.forEach((k, i) => out.copyAt(i, normals as T.BufferAttribute, k));
    geo.setAttribute("normal", out);
    proxy.dispose();
  } else geo.computeVertexNormals();
  const noise = grain(128, "skin");
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    map,
    roughness: 0.91,
    roughnessMap: noise,
    bumpMap: noise,
    bumpScale: 0.000025,
  });
  // 近景皮肤用固定方向的五点盘采样，避免逐像素随机旋转把叶影印成网格。
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <shadowmap_pars_fragment>",
      T.ShaderChunk.shadowmap_pars_fragment.replaceAll(
        "interleavedGradientNoise( gl_FragCoord.xy )",
        "0.36",
      ),
    );
  };
  return bindArm(geo, material, j);
}
// 镜像手共享两张网格和材质，每侧独立持有骨骼矩阵。
function bindArm(
  geo: T.BufferGeometry,
  material: T.MeshStandardMaterial,
  j: number[][],
) {
  const skin = new T.SkinnedMesh(geo, material);
  const root = new T.Group();
  skin.name = "skin";
  skin.frustumCulled = false;
  skin.receiveShadow = true;
  const bones: T.Bone[] = [];
  function bone(name: string, pos: number[], parent?: T.Bone) {
    const b = new T.Bone();
    b.name = name;
    b.position.fromArray(pos);
    b.userData.bind = b.position.clone();
    if (parent) b.position.sub(parent.userData.bind);
    (parent ?? root).add(b);
    return b;
  }
  // 绑定方向为 +X 指向指尖，+Y 指向小指，+Z 指向手背。骨骼和表具均以毫米建模。
  const upper = bone("upper", [-548, 0, 0]);
  let parent = upper;
  for (const [i, x] of [-250, -165, -115, -65].entries()) {
    parent = bone(i ? "twist" + i : "forearm", [x, 0, 0], parent);
    bones.push(parent);
  }
  const wrist = bone("wrist", j[0], parent);
  bones.push(wrist);
  const socket = new T.Group();
  socket.name = "watchSocket";
  socket.position.set(23, 0, -5);
  parent.add(socket);
  for (let i = 1; i < 5; i++)
    bones.push(bone("palm-" + digits[i], j[i], wrist));
  for (let i = 0; i < 5; i++)
    for (let k = 0; k < 3; k++) {
      bones.push(
        bone(
          digits[i] + (k + 1),
          j[5 + i * 3 + k],
          k ? bones.at(-1) : i ? bones[4 + i] : wrist,
        ),
      );
    }
  bones.push(upper);
  root.add(skin);
  root.updateMatrixWorld(true);
  const skeleton = new T.Skeleton(bones);
  skin.bind(skeleton);
  root.scale.setScalar(0.001);
  const fore = bones[0],
    a = new V(),
    dir = new V(),
    pole = new V(),
    elbow = new V(),
    goal = new V();
  const qt = new Q(),
    turn = new Q(),
    basis = new T.Matrix4(),
    up = new V(),
    out = new V();
  let ikTime = 0,
    solves = 0;
  // 解析肩肘链。肘在球面相交圆上沿外下方极向量取点，前臂局部扭转逐段分摊。
  function reach(t: number, breath: number, depth: number) {
    const start = performance.now();
    upper.position.set(-183, -163, 35);
    goal.set(
      -54 + 96 * t,
      -214 + 188 * t + breath,
      -201 + (-depth + 201) * t - 16 * Math.sin(t * Math.PI),
    );
    solve(goal, -1, -0.32);
    ikTime += performance.now() - start;
    solves++;
  }
  // 生活动作使用屈肘平面作前臂零扭转参考。旧实验、腕表及手机保留原绑定参考。
  const previousPole = new V(),
    previousAxis = new V(),
    projected = new V(),
    travel = new Q();
  const report = {
    distance: 0,
    extension: 0,
    flex: 0,
    deviation: 0,
    twist: 0,
    elbow: 0,
    limited: false,
  };
  let previousRoll = 0,
    tracking = false;
  function resetPlane() {
    tracking = false;
    previousRoll = 0;
  }
  function solve(
    point: T.Vector3,
    side: number,
    drop: number,
    assist = false,
    guide?: T.Vector3,
    natural = false,
  ) {
    // 辅助触屏时躯干略向后，左肘向外展开，给贴近视线的腕表和手背留出空间。
    if (assist) upper.position.set(-155, -208, 115);
    else upper.position.set(-183, -163, 35);
    dir.subVectors(point, upper.position);
    let d = dir.length();
    const upperLength = fore.position.length(),
      lowerLength = -fore.userData.bind.x;
    if (natural) {
      report.distance = d;
      if (d < 1e-5) dir.copy(tracking ? previousAxis : zAxis);
      // 软组织为屈肘和伸直保留余量，目标越界时也不拉长骨骼。
      d = T.MathUtils.clamp(d, 145, upperLength + lowerLength - 2);
      report.extension = report.distance - d;
      report.elbow =
        Math.acos(
          T.MathUtils.clamp(
            (upperLength ** 2 + lowerLength ** 2 - d * d) /
              (2 * upperLength * lowerLength),
            -1,
            1,
          ),
        ) / rad;
    }
    dir.normalize();
    if (guide) pole.copy(guide);
    else pole.set(side, drop, assist ? 0.17 : 0);
    pole.addScaledVector(dir, -dir.dot(pole));
    if (natural) {
      // 在接近极点时平行移动上一帧的弯曲平面，避免向量退化或肘尖跳到另一侧。
      if (tracking)
        projected
          .copy(previousPole)
          .applyQuaternion(travel.setFromUnitVectors(previousAxis, dir));
      else {
        projected.copy(Math.abs(dir.y) < 0.86 ? yAxis : xAxis).negate();
        projected.addScaledVector(dir, -projected.dot(dir)).normalize();
      }
      const k = T.MathUtils.smoothstep(pole.length(), 0.02, 0.26);
      pole.normalize();
      if (tracking && projected.dot(pole) < -0.5) {
        // 过极点后沿同一侧逐步回到引导方向，不能逐帧把新引导永久取反。
        const angle = Math.atan2(
          dir.dot(out.crossVectors(projected, pole)),
          projected.dot(pole),
        );
        pole.copy(projected).applyAxisAngle(dir, Math.sign(angle) * 0.12 * k);
      } else pole.lerp(projected, 1 - k);
      previousPole.copy(pole).normalize();
      previousAxis.copy(dir);
    }
    pole.normalize();
    const along = (upperLength ** 2 - lowerLength ** 2 + d * d) / (2 * d);
    elbow
      .copy(upper.position)
      .addScaledVector(dir, along)
      .addScaledVector(
        pole,
        Math.sqrt(Math.max(0, upperLength ** 2 - along * along)),
      );
    upper.quaternion.setFromUnitVectors(
      xAxis,
      a.subVectors(elbow, upper.position).normalize(),
    );
    if (natural) {
      dir.multiplyScalar(d).add(upper.position).sub(elbow).normalize();
      up.subVectors(elbow, upper.position);
      up.addScaledVector(dir, -up.dot(dir)).normalize();
    } else {
      dir.subVectors(point, elbow).normalize();
      up.crossVectors(zAxis, dir).normalize();
    }
    out.crossVectors(dir, up);
    qt.setFromRotationMatrix(basis.makeBasis(dir, up, out));
    fore.quaternion.copy(upper.quaternion).invert().multiply(qt);
  }
  // 先定位手腕，再分解相对前臂的旋转。轴向分量分给三段扭转骨，余量由腕关节承担。
  const relative = new Q();
  function place(
    point: T.Vector3,
    orientation: T.Quaternion,
    right: boolean,
    guide?: T.Vector3,
    natural = false,
    contact = false,
  ) {
    const start = performance.now();
    solve(
      point,
      right ? -0.48 : -0.92,
      right ? -1 : -0.38,
      !right,
      guide,
      natural,
    );
    relative.copy(qt).invert().multiply(orientation);
    let roll = 2 * Math.atan2(relative.x, relative.w);
    if (natural) {
      // 在前臂坐标分离旋前和腕部摆动，先连续展开角度，再对摆动分量限幅。
      const near = tracking ? previousRoll : 35 * rad;
      roll =
        near +
        T.MathUtils.euclideanModulo(roll - near + Math.PI, 2 * Math.PI) -
        Math.PI;
      previousRoll = roll;
      tracking = true;
      relative.premultiply(travel.setFromAxisAngle(xAxis, -roll));
      if (relative.w < 0)
        relative.set(-relative.x, -relative.y, -relative.z, -relative.w);
      const mag = Math.hypot(relative.y, relative.z);
      const scale = mag > 1e-7 ? (2 * Math.atan2(mag, relative.w)) / mag : 2;
      const flex = scale * relative.y,
        dev = scale * relative.z;
      report.flex = flex / rad;
      report.deviation = dev / rad;
      report.twist = roll / rad;
      // 闭合接触由握点确定腕姿，保留实际角度供逐帧检验。
      const ratio = contact
        ? 1
        : Math.max(1, Math.hypot(flex / (70 * rad), dev / (42 * rad)));
      const clamped = contact
        ? roll
        : T.MathUtils.clamp(roll, -95 * rad, 110 * rad);
      report.limited = ratio > 1 || clamped !== roll;
      report.flex /= ratio;
      report.deviation /= ratio;
      report.twist = clamped / rad;
      if (ratio > 1)
        relative.setFromAxisAngle(
          projected.set(0, flex, dev).normalize(),
          Math.hypot(flex, dev) / ratio,
        );
      roll = clamped;
      twist(roll);
      wrist.quaternion.copy(relative);
      ikTime += performance.now() - start;
      solves++;
      return;
    }
    if (right)
      roll =
        T.MathUtils.euclideanModulo(roll + Math.PI / 2, Math.PI * 2) -
        Math.PI / 2;
    else
      roll = T.MathUtils.euclideanModulo(roll + Math.PI, Math.PI * 2) - Math.PI;
    twist(roll);
    wrist.quaternion.setFromAxisAngle(xAxis, -roll).multiply(relative);
    ikTime += performance.now() - start;
    solves++;
  }
  function fingerPose(i: number, angles: readonly number[], spread: number) {
    prev.identity();
    for (let m = 0; m < 3; m++) {
      target
        .setFromAxisAngle(yAxis, angles[m] * rad)
        .multiply(turn.setFromAxisAngle(zAxis, spread * rad))
        .multiply(rest[i * 3 + m]);
      bones[12 + i * 3 + m].quaternion.copy(prev).invert().multiply(target);
      prev.copy(target);
    }
  }
  function thumbPose(
    from: readonly number[],
    to: readonly number[],
    t: number,
  ) {
    for (let i = 0; i < 9; i += 3) {
      const b = bones[9 + i / 3];
      bend(b, from[i + 1], from[i], from[i + 2]);
      finger.copy(b.quaternion);
      bend(b, to[i + 1], to[i], to[i + 2]);
      b.quaternion.slerp(finger, 1 - t);
    }
  }
  function twist(angle: number) {
    for (let i = 1; i <= 3; i++)
      bones[i].quaternion.setFromAxisAngle(xAxis, angle / 3);
  }
  function bend(b: T.Bone, curl: number, spread = 0, roll = 0) {
    b.quaternion
      .setFromAxisAngle(zAxis, spread * rad)
      .multiply(turn.setFromAxisAngle(yAxis, curl * rad))
      .multiply(turn.setFromAxisAngle(xAxis, roll * rad));
  }
  // 从各指本身的静止方向解出关节弯曲平面，避免大角度握拳时侧向张开。
  const rest = bones.slice(12, 24).map((b, i) => {
    const v = (i % 3 === 2 ? b.position : bones[i + 13].position)
      .clone()
      .normalize();
    up.crossVectors(zAxis, v).normalize();
    out.crossVectors(v, up);
    return new Q().setFromRotationMatrix(basis.makeBasis(v, up, out)).invert();
  });
  const prev = new Q(),
    target = new Q();
  const curls = [
    [22, 49, 58],
    [7, 5, 3],
    [78, 163, 227],
    [22, 49, 58],
    [22, 49, 58],
    [36, 70, 92],
    [53, 118, 158],
    [51, 116, 161],
    [28, 63, 83],
  ];
  const thumbs = [
    [5, 3, 5, 4, 0, 0, 6, 0, 0],
    [-10, -15, -5, 0, 0, 0, 0, 0, 0],
    [3, 13, 24, 13, 4, 6, 39, -13, 6],
    [],
    [],
    [15, 17, 36, 39, -13, 12, 29, -30, 8],
    [2, 8.4, 15, 8, 7, 12, 44, -26, 10],
    [7, 6, 9, 7, 4, 11, 24, -14, 10],
    [6, 6, 12, 9, 2, 3, 10, -4, 3],
  ];
  const finger = new Q();
  function segment(i: number, m: number, id: number) {
    const curled = id === 6 && i !== 0 ? 0 : id;
    const angle =
      curls[curled][m] +
      i * (curled === 0 || curled === 8 ? 5 : curled === 1 ? 0 : 1);
    const spread =
      (i - 1.5) *
      (curled === 1 ? 10 : curled === 0 ? 2.5 : curled === 8 ? -2.9 : -1.1);
    target
      .setFromAxisAngle(yAxis, angle * rad)
      .multiply(turn.setFromAxisAngle(zAxis, spread * rad))
      .multiply(rest[i * 3 + m]);
  }
  function pose(id: number, t: number, breath = 0, depth = 268) {
    const k = smooth(t);
    if (id === 8) reach(smooth(t ** 0.82), breath, depth);
    else {
      upper.position.set(-548, 0, 0);
      upper.quaternion.identity();
      fore.quaternion.identity();
    }
    twist(
      rad *
        (id === 4
          ? -78 + 156 * k
          : id === 8
            ? -68 + 65 * smooth((t - 0.19) / 0.72)
            : 0),
    );
    bend(
      wrist,
      id === 3 ? -32 + 65 * k : id === 8 ? 6 - 16 * k : -6,
      id === 8 ? -17 + 6 * k : 0,
    );
    const phase = id === 8 ? 0.45 + 0.39 * k : k;
    for (let i = 0; i < 4; i++) {
      bend(bones[5 + i], i * (id === 2 || id === 7 ? k : 0) * 1.2);
      prev.identity();
      for (let m = 0; m < 3; m++) {
        segment(i, m, 0);
        finger.copy(target);
        segment(i, m, id);
        target.slerp(finger, 1 - phase);
        bones[12 + i * 3 + m].quaternion.copy(prev).invert().multiply(target);
        prev.copy(target);
      }
    }
    const profile = thumbs[id].length ? thumbs[id] : thumbs[0];
    for (let m = 0; m < 9; m += 3) {
      const b = bones[9 + m / 3];
      bend(b, thumbs[0][m + 1], thumbs[0][m], thumbs[0][m + 2]);
      finger.copy(b.quaternion);
      bend(b, profile[m + 1], profile[m], profile[m + 2]);
      b.quaternion.slerp(finger, 1 - phase);
    }
  }
  return {
    root,
    upper,
    fore,
    wrist,
    bones,
    skin,
    socket,
    pose,
    place,
    resetPlane,
    report,
    fingerPose,
    thumbPose,
    binding: { geo, material, j },
    stats: () => ({ ikTime, solves }),
    skeleton,
  };
}
export function copyArm(source: ReturnType<typeof bindArm>) {
  const { geo, material, j } = source.binding;
  return bindArm(geo, material, j);
}
export type Arm = Awaited<ReturnType<typeof createArm>>;
