import * as T from "three";
import { random, tau, type P } from "../model";
import { ground, level, pathDist, roots } from "../walk/site";

// 沿中脉卷起，两层叶面沿外缘缝合。叶宽和曲率由实例缩放控制。
function blade() {
  const xyz: number[] = [],
    idx: number[] = [],
    colors: number[] = [];
  for (const side of [1, -1])
    for (let i = 0; i <= 8; i++) {
      const u = i / 8,
        w = 0.25 * Math.sin(u * Math.PI) ** 0.74 + 0.004;
      for (let j = -1; j <= 1; j++) {
        const t = 0.68 + 0.22 * u + (j === 0 ? 0.16 : 0);
        colors.push(t, t, t * 0.86);
        xyz.push(
          w * j,
          0.32 * (u - 0.44) ** 2 +
            Math.abs(j) * w * (0.14 + 0.11 * u) +
            j * 0.025 * (u - 0.5) +
            side * 0.004,
          u - 0.5,
        );
      }
    }
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 2; j++) {
      const a = i * 3 + j,
        b = a + 27;
      idx.push(
        a,
        a + 3,
        a + 1,
        a + 1,
        a + 3,
        a + 4,
        b,
        b + 1,
        b + 3,
        b + 1,
        b + 4,
        b + 3,
      );
    }
  const edge = [
    0, 1, 2, 5, 8, 11, 14, 17, 20, 23, 26, 25, 24, 21, 18, 15, 12, 9, 6, 3, 0,
  ];
  for (let i = 1; i < edge.length; i++) {
    const a = edge[i - 1],
      b = edge[i];
    idx.push(a, b, a + 27, b, b + 27, a + 27);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export function falling(parent: P, foliage: T.Material) {
  const rng = random(530),
    geometry = blade(),
    mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  // 以未变形的局部坐标画中脉和侧脉，远处按像素宽度平滑淡出。
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec2 bladeXZ;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nbladeXZ=position.xz;",
      );
    shader.fragmentShader =
      "varying vec2 bladeXZ;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
      #include <color_fragment>
      float rib=abs(bladeXZ.x);
      float z=bladeXZ.y+.5;
      float px=max(fwidth(bladeXZ.x),.0001);
      float midrib=(1.-smoothstep(.002,.011+px,rib))*clamp(.014/px,0.,1.);
      float vein=abs(fract(9.*(z-rib*(.6+.47*z)-.35*rib*rib)+.12*sin(z*31.))-.5);
      float fine=(1.-smoothstep(.008,.038+px*6.,vein))*clamp(.006/px,0.,1.);
      diffuseColor.rgb*=.91-.56*rib+.05*sin(7.*z+9.*bladeXZ.x);
      diffuseColor.rgb+=vec3(.13,.123,.032)*(midrib+fine*.42)*(1.-.6*z);
    `,
      );
  };
  function batch(n: number, name: string) {
    const o = new T.InstancedMesh(geometry, mat, n);
    o.name = name;
    o.count = 0;
    o.receiveShadow = true;
    o.userData.budget = name;
    parent.add(o);
    return o;
  }
  const still = batch(172, "litter"),
    active = batch(24, "drift"),
    tmp = new T.Object3D(),
    v = new T.Vector3();
  const pos = geometry.attributes.position;
  function rest(
    x: number,
    z: number,
    yaw: number,
    size: number,
    width: number,
    curl: number,
    wet = false,
  ) {
    tmp.position.set(x, 0, z);
    tmp.scale.set(size * width, size * curl, size);
    tmp.rotation.set(0, yaw, 0, "YXZ");
    if (!wet) {
      const up = new T.Vector3(
        ground(x - 0.04, z) - ground(x + 0.04, z),
        0.08,
        ground(x, z - 0.04) - ground(x, z + 0.04),
      ).normalize();
      tmp.quaternion.premultiply(
        new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), up),
      );
    }
    tmp.updateMatrix();
    let lift = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(tmp.matrix);
      lift = Math.max(lift, (wet ? level : ground(v.x, v.z)) - v.y);
    }
    tmp.position.y = lift + 0.00065;
    tmp.updateMatrix();
  }
  for (let i = 0; i < 1300 && still.count < 172; i++) {
    let x = rng() * 13 - 4,
      z = rng() * 10 - 2.8;
    if (i % 3 === 0) {
      const [a, b] = roots[Math.floor(rng() * roots.length)],
        angle = tau * rng(),
        r = 0.48 + rng() * 1.26;
      x = a + r * Math.cos(angle);
      z = b + r * Math.sin(angle);
    }
    const wall = Math.max(Math.abs(x - 3) - 3.2, Math.abs(z - 2.5) - 2.7);
    if (
      wall < 0.08 ||
      (z > 5 && z < 6.45 && Math.abs(x - 1.1) < 0.72) ||
      ground(x, z) < level + 0.035
    )
      continue;
    const d = pathDist(x, z);
    if (d < 0.32 || (i % 3 && wall > 0.66 && d > 1 && rng() > 0.12)) continue;
    rest(
      x,
      z,
      rng() * tau,
      0.058 + rng() * 0.064,
      0.53 + rng() * 0.65,
      0.45 + rng() * 1.07,
    );
    still.setMatrixAt(still.count, tmp.matrix);
    still.setColorAt(
      still.count++,
      new T.Color().setHSL(
        0.068 + rng() * 0.13,
        0.41 + 0.44 * rng(),
        0.195 + rng() * 0.24,
      ),
    );
  }
  // 从现有树冠顶点采样，限制下落通道，避开屋顶及墙壁。
  const seeds: { p: T.Vector3; width: number }[] = [];
  parent.updateWorldMatrix(true, true);
  parent.traverse((o) => {
    if (!(o instanceof T.Mesh) || o.material !== foliage) return;
    const a = o.geometry.attributes.position;
    for (let i = 0; i < (o instanceof T.InstancedMesh ? o.count : 1); i++) {
      const matrix = new T.Matrix4();
      if (o instanceof T.InstancedMesh) o.getMatrixAt(i, matrix);
      matrix.premultiply(o.matrixWorld);
      for (let j = 0; j < a.count; j += 19) {
        const p = new T.Vector3()
          .fromBufferAttribute(a, j)
          .applyMatrix4(matrix);
        if (
          p.y < 1.9 ||
          p.y > 6.3 ||
          (p.x > -3.4 && p.x < 6.9 && p.z > -2.06 && p.z < 6.52)
        )
          continue;
        seeds.push({
          p,
          width: o.name === "willow" ? 0.36 : o.name === "oak" ? 1.08 : 0.84,
        });
      }
    }
  });
  const water = seeds.filter((s) => s.p.z < -3.4 && s.p.x > -2 && s.p.x < 2.5);
  const pool = Array.from({ length: active.instanceMatrix.count }, () => ({
    phase: 0,
    p: new T.Vector3(),
    angle: 0,
    size: 0,
    width: 1,
    age: 0,
    speed: 0,
    spin: 0,
    color: new T.Color(),
    matrix: new T.Matrix4(),
  }));
  let enabled = true,
    next = 0.4,
    born = 0,
    landed = 0,
    floated = 0,
    expired = 0;
  active.frustumCulled = false;
  active.instanceMatrix.setUsage(T.DynamicDrawUsage);
  function spawn() {
    const item = pool.find((o) => !o.phase);
    if (!item) return;
    const list = born % 3 === 0 && water.length ? water : seeds,
      s = list[Math.floor(list.length * rng())];
    item.p.copy(s.p);
    item.width = s.width;
    item.angle = rng() * tau;
    item.size = 0.076 + rng() * 0.039;
    item.speed = 0.05;
    item.spin = 0.87 + 1.9 * rng();
    item.phase = 1;
    item.age = 0;
    item.color.setHSL(
      0.168 + rng() * 0.107,
      0.58 + rng() * 0.27,
      0.24 + rng() * 0.14,
    );
    born++;
  }
  function update(
    dt: number,
    time: number,
    wind: T.Vector2,
    emit: (x: number, z: number) => void,
  ) {
    if (!enabled) return;
    next -= dt;
    if (next <= 0) {
      spawn();
      next = 3.7 + 4.9 * rng();
    }
    active.count = 0;
    for (const o of pool) {
      if (!o.phase) continue;
      o.age += dt;
      if (o.age > 78) {
        o.phase = 0;
        expired++;
        continue;
      }
      const p = o.p,
        t = o.age,
        phase = t * o.spin + o.angle;
      if (o.phase === 1) {
        const drag = 5.8 + 3.4 * Math.cos(phase) ** 2;
        o.speed += (4.8 - drag * o.speed) * dt;
        const h = Math.max(level, ground(p.x, p.z)),
          factor = T.MathUtils.smoothstep(p.y - h, 0.012, 0.43);
        p.x += dt * factor * (0.135 * wind.x + 0.24 * Math.sin(phase * 1.34));
        p.z += dt * factor * (0.135 * wind.y + 0.17 * Math.cos(phase));
        p.y -= o.speed * dt * (0.36 + 0.64 * factor);
        const wet = ground(p.x, p.z) < level;
        if (p.y < h + 0.05) rest(p.x, p.z, o.angle, o.size, o.width, 0.64, wet);
        if (p.y < h + 0.05 && p.y <= tmp.position.y) {
          o.phase = wet ? 3 : 2;
          if (wet) {
            floated++;
            emit(p.x, p.z);
          } else landed++;
          o.matrix.copy(tmp.matrix);
          o.color.multiplyScalar(0.76);
        } else {
          tmp.position.copy(p);
          tmp.scale.set(o.size * o.width, o.size * 0.64, o.size);
          tmp.rotation.set(
            1.41 * Math.cos(phase) * factor,
            o.angle + 0.82 * Math.sin(phase * 0.7) * factor,
            2.62 * Math.sin(phase) * factor,
            "YXZ",
          );
          tmp.updateMatrix();
        }
      }
      if (o.phase === 3) {
        const x = p.x - 0.012 * dt,
          z = p.z + 0.005 * dt;
        if (ground(x, z) < level - 0.018) {
          p.x = x;
          p.z = z;
        }
        rest(
          p.x + 0.012 * Math.sin(0.53 * t),
          p.z + 0.009 * Math.cos(0.53 * t),
          o.angle + t * 0.08,
          o.size,
          o.width,
          0.47,
          true,
        );
        tmp.matrix.elements[13] +=
          0.00045 * Math.sin(1.37 * time + 0.64 * p.x - 0.31 * p.z);
      }
      active.setMatrixAt(active.count, o.phase === 2 ? o.matrix : tmp.matrix);
      active.setColorAt(active.count++, o.color);
    }
    active.instanceMatrix.needsUpdate = true;
    if (active.instanceColor) active.instanceColor.needsUpdate = true;
  }
  return {
    still,
    active,
    update,
    toggle() {
      enabled = !enabled;
      active.visible = enabled;
    },
    stats: () => ({
      enabled,
      born,
      landed,
      floated,
      expired,
      alive: active.count,
      static: still.count,
      water: water.length,
    }),
    positions: () =>
      pool
        .filter((o) => o.phase)
        .map((o) => [o.phase, ...o.p.toArray(), o.age]),
  };
}
