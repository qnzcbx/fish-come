import * as T from "three";
import { mesh, tau } from "../model";
import { paint, canvasMap } from "../rendering/palette";

// 与青瓷杯内壁共用剖面尺寸。体积积分使用毫米，水量使用毫升。
const profile = [
  [13, 15],
  [14, 22],
  [19, 31],
  [26, 37],
  [39, 41],
  [56, 43],
  [71, 43.5],
];
function radius(y: number) {
  for (let i = 1; i < profile.length; i++) {
    const [h, r] = profile[i],
      [a, b] = profile[i - 1];
    if (y <= h) return b + ((y - a) * (r - b)) / (h - a);
  }
  return 43.5;
}
const slices = Array.from({ length: 116 }, (_, i) => radius(13.25 + i * 0.5));
function volume(level: number, slope: number) {
  let ml = 0;
  for (let i = 0; i < slices.length; i++) {
    const r = slices[i],
      x = (level - 13.25 - i * 0.5) / (r * Math.max(0.00001, slope));
    if (x >= 1) ml += Math.PI * r * r;
    else if (x > -1) ml += r * r * (Math.acos(-x) + x * Math.sqrt(1 - x * x));
  }
  return ml * 0.0005;
}
export function contents() {
  const capacity = Math.floor(volume(64, 0));
  let cup = Math.floor(volume(57, 0)),
    pot = 630,
    heat = 1;
  return {
    capacity,
    potCapacity: 760,
    get cup() {
      return cup;
    },
    get pot() {
      return pot;
    },
    get heat() {
      return heat;
    },
    reset() {
      cup = Math.floor(volume(57, 0));
      pot = 630;
      heat = 1;
    },
    cool(dt: number) {
      heat = Math.max(0, heat - dt / 600);
    },
    pour(amount: number) {
      const n = Math.max(0, Math.min(pot, capacity - cup, amount));
      pot -= n;
      cup += n;
      return n;
    },
    sip(amount: number) {
      const n = Math.max(0, Math.min(amount, cup));
      cup -= n;
      return n;
    },
    snapshot: () => ({ cup, pot, capacity, heat }),
  };
}
// 让液面在靠近嘴部的一侧抵达杯沿。
export function sipAngle(ml: number) {
  let a = 0,
    b = 1.06;
  for (let i = 0; i < 12; i++) {
    const m = (a + b) / 2,
      s = Math.tan(m);
    if (volume(70.5 - 43.5 * s, s) > ml) a = m;
    else b = m;
  }
  return (a + b) / 2;
}
// 壶腔按旋转椭球内壁近似。在每个高度用水平面截出的圆弓面积估计壶嘴以下容量。
// 启动时生成角度表，倒茶期间只做插值。壶嘴中心与壶模型的 pourLip 一致。
const underLip = Array.from({ length: 101 }, (_, j) => {
  const angle = j / 100,
    c = Math.cos(angle) * Math.cos(0.405 * Math.min(1, angle / 0.72));
  const s = Math.sqrt(Math.max(1e-10, 1 - c * c)),
    h = 122 * c - 120 * Math.sin(angle);
  let ml = 0;
  for (let y = 16; y < 120; y++) {
    const r = 65 * Math.sqrt(1 - ((y - 66) / 72) ** 2);
    const x = T.MathUtils.clamp((h - y * c) / (r * s), -1, 1);
    ml += 0.001 * r * r * (Math.acos(-x) + x * Math.sqrt(1 - x * x));
  }
  return ml;
});
export function pourAngle(ml: number) {
  return 0.72 + 0.28 * (1 - T.MathUtils.smoothstep(ml, 0, 210));
}
export function pourRate(progress: number, ml: number) {
  const angle = pourAngle(ml) * T.MathUtils.smoothstep(progress, 0, 1);
  const x = angle * 100,
    i = Math.min(99, Math.floor(x));
  const head = ml - T.MathUtils.lerp(underLip[i], underLip[i + 1], x - i);
  return (
    T.MathUtils.smoothstep(progress, 0.53, 1) *
    T.MathUtils.smoothstep(head, 0, Math.min(24, ml * 0.5) || 1)
  );
}
export function brew(root: T.Object3D, cup: T.Group) {
  const state = contents();
  const segments = 64,
    rings = 9,
    g = new T.PlaneGeometry(1, 1, segments, rings);
  const liquid = mesh(cup, g, paint(0x864015, 0.18, 0.15));
  liquid.name = "teaSurface";
  liquid.material.side = T.DoubleSide;
  liquid.castShadow = false;
  liquid.frustumCulled = false;
  const vertices = g.attributes.position;
  let updates = 0,
    old = -1,
    prev = 0,
    level = 0;
  function surface(slope: number, ripple: number) {
    if (old === state.cup && prev === slope && ripple === 0 && !wasMoving)
      return;
    old = state.cup;
    prev = slope;
    wasMoving = ripple !== 0;
    liquid.visible = old > 0.05;
    if (!liquid.visible) return;
    let lo = -46,
      hi = 72;
    if (Math.abs(slope) < 0.0001) {
      // 直立时用每层体积线性插值，避免半毫米的水位台阶。
      let n = old;
      level = 13;
      for (const r of slices) {
        const v = Math.PI * r * r * 0.0005;
        if (n < v) {
          level += (0.5 * n) / v;
          break;
        }
        n -= v;
        level += 0.5;
      }
    } else {
      for (let i = 0; i < 15; i++) {
        const mid = (lo + hi) / 2;
        if (volume(mid, Math.abs(slope)) < old) lo = mid;
        else hi = mid;
      }
      level = (lo + hi) / 2;
    }
    // 以液面和杯腔交集中的一点为圆心，沿各条射线二分搜索内壁。
    let center = 0;
    if (level < 13) {
      let margin = -Infinity;
      for (let z = 0; z <= 43; z += 0.5) {
        const y = level + z * Math.abs(slope),
          d = Math.min(y - 13, radius(y) - z);
        if (d > margin) {
          margin = d;
          center = z * Math.sign(slope);
        }
      }
    }
    for (let i = 0; i <= segments; i++) {
      const a = (tau * i) / segments,
        dx = Math.cos(a),
        dz = Math.sin(a);
      let l = 0,
        h = 96;
      for (let k = 0; k < 13; k++) {
        const m = (l + h) / 2,
          z = center + dz * m,
          y = level + z * slope;
        if (y < 13.01 || y > 70.96 || Math.hypot(m * dx, z) > radius(y) - 0.06)
          h = m;
        else l = m;
      }
      for (let j = 0; j <= rings; j++) {
        const f = j / rings,
          z = center + dz * l * f,
          y = level + slope * z;
        const wave =
          Math.sin(18 * f - ripple * 17) * Math.min(1, ripple) * 0.78 * (1 - f);
        vertices.setXYZ(
          j * (segments + 1) + i,
          dx * l * f * 0.001,
          Math.max(13.01, Math.min(70.97, y + wave)) * 0.001,
          z * 0.001,
        );
      }
    }
    vertices.needsUpdate = true;
    g.computeVertexNormals();
    updates++;
  }
  let wasMoving = false;
  surface(0, 0);
  const streamGeo = new T.PlaneGeometry(1, 1, 10, 24),
    pos = streamGeo.attributes.position;
  const stream = mesh(root, streamGeo, paint(0xba7630, 0.16, 0.22));
  stream.visible = false;
  stream.name = "pourStream";
  stream.castShadow = false;
  stream.frustumCulled = false;
  stream.material.side = T.DoubleSide;
  const impact = new T.Vector3();
  function flow(lip: T.Vector3, strength: number, t: number) {
    stream.visible = strength > 0.001;
    if (!stream.visible) return;
    impact.copy(cup.position);
    impact.y += level * 0.001;
    const fall = lip.y - impact.y;
    for (let i = 0; i <= 24; i++) {
      const u = i / 24,
        r =
          0.0038 *
          Math.sqrt(strength / (1 + 2.6 * u)) *
          (1 + 0.05 * Math.sin(23 * u - 29 * t));
      for (let j = 0; j <= 10; j++) {
        const a = (j * tau) / 10;
        pos.setXYZ(
          i * 11 + j,
          lip.x + (impact.x - lip.x) * u + r * Math.cos(a),
          lip.y - fall * (0.17 * u + 0.83 * u * u) - 0.001 * u,
          lip.z + (impact.z - lip.z) * u + r * Math.sin(a),
        );
      }
    }
    pos.needsUpdate = true;
    streamGeo.computeVertexNormals();
  }
  const haze = canvasMap(128, 256, (c) => {
    for (let i = 0; i < 140; i++) {
      const u = i / 140,
        x = 64 + 16 * Math.sin(7 * u),
        y = 235 - 211 * u,
        r = 8 + u * 30;
      const m = c.createRadialGradient(x, y, 0, x, y, r);
      m.addColorStop(0, "rgba(255,251,229,.08)");
      m.addColorStop(1, "rgba(255,252,231,0)");
      c.fillStyle = m;
      c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
  });
  const mist = new T.Sprite(
    new T.SpriteMaterial({ map: haze, depthWrite: false, transparent: true }),
  );
  mist.name = "steam";
  cup.add(mist);
  let clock = 0,
    ripple = 0;
  function update(dt: number, tilt = 0, shake = 0, hit = false) {
    state.cool(dt);
    clock += dt;
    ripple = hit
      ? 1.1 + 0.18 * Math.sin(clock * 8)
      : Math.max(0, ripple - 1.75 * dt);
    surface(Math.tan(tilt) + shake, ripple);
    mist.visible = state.cup > 12 && state.heat > 0.15 && tilt < 0.3;
    if (mist.visible) {
      mist.position.set(
        0.009 * Math.sin(clock * 1.8),
        level * 0.001 + 0.052,
        0.003,
      );
      mist.scale.set(0.048, 0.116 + 0.008 * Math.sin(clock * 2), 1);
      mist.material.opacity =
        0.115 *
        state.heat *
        (1 - tilt / 0.3) *
        (0.8 + 0.2 * Math.cos(clock * 2));
    }
  }
  // 第一次探针采集前就定位杯面与蒸汽，避免手部到达前按精灵默认的一米尺寸绘制。
  update(0);
  return {
    dispose() {
      mist.removeFromParent();
      haze.dispose();
      mist.geometry.dispose();
      mist.material.dispose();
    },
    state,
    liquid,
    stream,
    update,
    flow,
    impact,
    stats: () => ({ level, updates, slope: prev }),
  };
}
