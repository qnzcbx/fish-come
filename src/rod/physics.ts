import { Vector3 as V, MathUtils as M } from "three";
import { level } from "../walk/site";
import type { Basin } from "../pond/basin";

// 每节记录管长、收纳时近端位置、展开时近端位置、根径和先径，均为米。
export const pole = {
  id: "reed-36",
  mass: 0.079,
  balance: 1.04,
  grip: 0.152,
  radius: 0.014,
  sections: [
    [0.99, 0, 0, 0.0128, 0.0106],
    [0.96, 0.045, 0.896, 0.0098, 0.0077],
    [0.938, 0.082, 1.792, 0.0071, 0.0051],
    [0.905, 0.13, 2.695, 0.0046, 0.0011],
  ],
  cord: 0.034,
  packed: 1.035,
  length: 3.6,
};
export const settings = {
  length: 3.6,
  stiffness: 1,
  taper: 1.7,
  damping: 0.38,
  main: 3.34,
  leader: 0.12,
  segments: 20,
  steps: 2,
  buoyancy: 2.55,
  lead: 1.48,
  drag: 1,
  wind: 0.85,
  depth: 0,
};
export type Contact = "float" | "line" | "bait";
const up = new V(0, 1, 0),
  down = new V(0, -1, 0),
  count = 40;
const vectors = (n: number) => Array.from({ length: n }, () => new V());
export class Tackle {
  cfg = { ...settings };
  base = new V();
  axis = new V(0, 1, 0);
  side = new V(1, 0, 0);
  private winding = new V();
  force = new V();
  wind = new V();
  // 分布弯矩用一阶主振型近似，积分切向量而非拉伸网格。外力在梢端施加一次。
  spine = vectors(count + 1);
  tip = new V();
  bend = new V();
  velocity = new V();
  private last = new V();
  private speed = new V();
  private target = new V();
  private tmp = new V();
  private dir = new V();
  private pull = new V();
  private started = false;
  private returning = false;
  private stored = vectors(70);
  private previousRelease = 0;
  private debt = 0;
  private cooldown = [0, 0, 0];
  elapsed = 0;
  cpu = 0;
  length = pole.packed;
  extension = 0;
  release = 0;
  tension = 0;
  tilt = new V();
  lean = new V();
  floatAxis = new V(0, 1, 0);
  immersion = 0;
  nodes = vectors(70);
  private tangent = vectors(70);
  private diagonal = new Float64Array(70);
  private lambda = new Float64Array(70);
  private previous = vectors(70);
  private speeds = vectors(70);
  private rest = new Float64Array(70);
  private inv = new Float64Array(70);
  get seat() {
    return this.cfg.segments;
  }
  get end() {
    return this.seat + 4;
  }
  get float() {
    return this.nodes[this.seat];
  }
  get lead() {
    return this.nodes[this.seat + 2];
  }
  get hook() {
    return this.nodes[this.end];
  }
  get line() {
    return this.cfg.main + this.cfg.leader;
  }
  contact?: (point: V, type: Contact, speed: number) => void;
  basin?: Basin;
  reset() {
    this.previousRelease = 0;
    this.returning = false;
    this.started = false;
    this.debt = this.elapsed = this.tension = this.immersion = 0;
    for (const a of [
      this.bend,
      this.velocity,
      this.pull,
      this.speed,
      this.tilt,
      this.lean,
      ...this.speeds,
    ])
      a.setScalar(0);
    this.cooldown.fill(0);
  }
  offset(i: number): number {
    const [, closed, open] = pole.sections[i];
    const t = M.clamp(this.extension * 3 - (3 - i), 0, 1);
    // 先抽梢节。外管移动时带着已经锁定的内管一起前进。
    return i === 0
      ? 0
      : this.offset(i - 1) +
          closed -
          pole.sections[i - 1][1] +
          t *
            (((open -
              pole.sections[i - 1][2] -
              closed +
              pole.sections[i - 1][1]) *
              (this.cfg.length - pole.packed)) /
              (pole.length - pole.packed));
  }
  at(s: number, p: V) {
    const f = M.clamp((s / this.length) * count, 0, count),
      i = Math.min(count - 1, Math.floor(f));
    return p.lerpVectors(this.spine[i], this.spine[i + 1], f - i);
  }
  private beam(dt: number) {
    const { axis, base, cfg, tmp, dir, velocity, bend } = this;
    const l = (this.length = this.offset(3) + pole.sections[3][0]),
      scale = (l / cfg.length) ** 3;
    const straight = this.target.copy(base).addScaledVector(axis, l);
    if (!this.started) this.last.copy(straight);
    tmp.subVectors(straight, this.last).multiplyScalar(1 / dt);
    this.last.copy(straight);
    dir
      .subVectors(tmp, this.speed)
      .multiplyScalar(1 / dt)
      .clampLength(0, 26);
    this.speed.copy(tmp);
    // 弯曲受自重、梢部惯性、线组反力与实验台外力共同影响。轴向力不弯曲竿。
    const w = 17 * Math.sqrt(cfg.stiffness);
    tmp
      .copy(this.force)
      .add(this.pull)
      .addScaledVector(up, -0.073)
      .addScaledVector(dir, -0.012)
      .multiplyScalar((scale * 1.25) / cfg.stiffness);
    tmp.addScaledVector(axis, -tmp.dot(axis)).clampLength(0, 1.06);
    velocity
      .addScaledVector(tmp.sub(bend), dt * w * w)
      .multiplyScalar(Math.exp(-2 * cfg.damping * w * dt));
    bend.addScaledVector(velocity, dt).clampLength(0, 1.18);
    bend.addScaledVector(axis, -bend.dot(axis));
    const step = l / count;
    this.spine[0].copy(base);
    for (let i = 1; i <= count; i++) {
      const k = Math.max(0, ((i - 0.5) / count - 0.12) / 0.88);
      dir
        .copy(axis)
        .addScaledVector(
          bend,
          (Math.pow(k, cfg.taper) * (cfg.taper + 1)) / (0.88 * l),
        )
        .normalize();
      this.spine[i].copy(this.spine[i - 1]).addScaledVector(dir, step);
    }
    this.tip.copy(this.spine[count]).addScaledVector(dir, pole.cord);
  }
  private floor(p: V) {
    return this.cfg.depth > 0
      ? level - this.cfg.depth
      : (this.basin?.floor(p.x, p.z, 0.016) ?? level - 2);
  }
  // 漂脚套在主线两枚太空豆之间。浮心在漂脚之上，倾斜使排水量、回复力矩同时变化。
  private buoy(dt: number) {
    const { float: f, tilt, lean, floatAxis: u, cfg } = this;
    const wave = 0.0028 * Math.sin(3 * this.elapsed + 2 * f.x + f.z);
    const h = (this.immersion = (level + wave - f.y) / Math.max(0.4, u.y));
    const body = M.smoothstep(h, 0.06, 0.165);
    const displaced =
      cfg.buoyancy * (body * 0.89 + 0.11 * M.smoothstep(h, 0.16, 0.31));
    const wet = M.smoothstep(h, 0, 0.085);
    const v = this.speeds[this.seat];
    const bottom =
      M.smoothstep(level - this.lead.y, 0, 0.1) *
      (1 - M.smoothstep(this.lead.y - this.floor(this.lead), 0.012, 0.046));
    this.tmp.copy(v).multiplyScalar(-0.28).addScaledVector(this.wind, 0.03);
    this.tmp.x += 0.24 * (1 - body) + 0.63 * bottom;
    this.tmp.z -= 0.18 * (1 - body) + 0.01 * Math.cos(this.elapsed);
    this.tmp.y = 0;
    const drive = this.tmp.sub(tilt).multiplyScalar(42 + body * 65);
    lean
      .addScaledVector(drive, dt)
      .multiplyScalar(Math.exp(-dt * (4 + wet * 6)));
    tilt.addScaledVector(lean, dt).clampLength(0, 1.4);
    u.copy(up).add(tilt).normalize();
    return displaced;
  }
  private event(i: number, k: number, kind: Contact, dt: number) {
    const p = this.nodes[i],
      y = this.previous[i].y,
      speed = (y - p.y) / dt;
    if (
      (p.y - level) * (y - level) > 0 ||
      Math.abs(speed) < 0.065 ||
      this.cooldown[k] > this.elapsed
    )
      return;
    this.cooldown[k] = this.elapsed + 0.64;
    if (kind === "float") this.lean.x += Math.min(2, Math.abs(speed));
    this.contact?.(p, kind, speed);
  }
  // 沿线相邻约束只共享一个节点，质量加权的投影方程是三对角矩阵。
  // 局部等长保留自然折叠。这里的带符号误差只用于线形，竿梢只接收前一阶段的正张力。
  private tighten() {
    const {
      nodes: p,
      end,
      inv,
      rest,
      tangent: d,
      diagonal: b,
      lambda: f,
    } = this;
    for (let i = 1; i <= end; i++) {
      const len = d[i].subVectors(p[i], p[i - 1]).length();
      if (len < 0.000001) {
        d[i].setScalar(0);
        f[i] = 0;
        b[i] = 1;
        continue;
      }
      d[i].multiplyScalar(1 / len);
      const off = inv[i - 1] * d[i - 1].dot(d[i]);
      const ratio = i > 1 ? off / b[i - 1] : 0;
      b[i] = inv[i] + inv[i - 1] - ratio * off;
      f[i] = len - rest[i] + ratio * f[i - 1];
    }
    for (let i = end; i > 0; i--) {
      const off = i === end ? 0 : inv[i] * d[i].dot(d[i + 1]) * f[i + 1];
      f[i] = (f[i] + off) / b[i];
      p[i].addScaledVector(d[i], -inv[i] * f[i]);
      p[i - 1].addScaledVector(d[i], inv[i - 1] * f[i]);
    }
  }
  // 理线前主线在手的外侧留一段垂弧，随展竿和出线连续收放，不让线切过夹持的拇指。
  private clippedLine(end: V, n: number) {
    const slack =
      (0.045 + 0.059 * M.smoothstep(this.extension, 0, 0.64)) *
      (1 - this.release);
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      this.nodes[i]
        .lerpVectors(this.tip, end, u)
        .addScaledVector(this.winding, slack * 4 * u * (1 - u))
        .addScaledVector(
          this.side,
          // 只在线夹前绕过竿身，峰值约 17 毫米，留出左手换握空间。
          0.017 * u ** 13 * (1 - u) * 36 * (1 - this.release),
        );
    }
  }
  private rig(dt: number) {
    const {
      nodes: p,
      speeds: v,
      previous: old,
      rest,
      inv,
      cfg,
      seat: n,
      end,
      dir,
      tmp,
    } = this;
    const above = cfg.main - 0.19,
      step = above / n;
    p[0].copy(this.tip);
    this.winding.crossVectors(this.side, this.axis);
    // 预绕线板在竿身下侧。抽节时放出主线，理线时从固定夹中逐渐释放末端，反向即收纳。
    if (this.previousRelease === 1 && this.release < 1) {
      for (let i = 1; i <= end; i++) this.stored[i].subVectors(p[i], this.tip);
      this.returning = true;
    }
    if (this.release === 0 || this.release === 1) this.returning = false;
    this.previousRelease = this.release;
    if (this.release === 0) {
      this.at(0.61, dir).addScaledVector(this.winding, -0.031);
      this.clippedLine(dir, n);
      for (let i = n + 1; i <= end; i++)
        p[i]
          .copy(dir)
          .addScaledVector(
            this.axis,
            -(i <= n + 2
              ? 0.095 * (i - n)
              : 0.19 + (cfg.leader * (i - n - 2)) / 2),
          );
      this.floatAxis.copy(this.axis);
      for (let i = 1; i <= end; i++) v[i].setScalar(0);
      this.pull.setScalar(0);
      this.tension = this.immersion = 0;
      return;
    }
    const buoy = this.buoy(dt);
    const guide = 1 - this.release;
    if (guide > 0) {
      // 理线时手指控制漂座离夹距离，线尾沿同一路径收入护钩槽。
      this.at(0.61, dir).addScaledVector(this.winding, -0.031);
      const radial = tmp
        .copy(this.axis)
        .multiplyScalar(-1)
        .lerp(down, this.release)
        .normalize();
      const radius = M.lerp(this.tip.distanceTo(dir), above, this.release);
      dir
        .sub(this.tip)
        .normalize()
        .lerp(radial, this.release)
        .normalize()
        .multiplyScalar(radius)
        .add(this.tip);
      this.clippedLine(dir, n);
      for (let i = n + 1; i <= end; i++)
        p[i]
          .copy(dir)
          .addScaledVector(
            radial,
            i <= n + 2
              ? 0.095 * (i - n)
              : 0.19 + (cfg.leader * (i - n - 2)) / 2,
          );
      if (this.returning) {
        const back = M.smoothstep(this.release, 0.36, 1);
        for (let i = 1; i <= end; i++)
          p[i].lerp(tmp.copy(this.tip).add(this.stored[i]), back);
        radial.subVectors(p[end], p[n]).normalize();
      }
      this.floatAxis.copy(radial).negate();
      for (let i = 1; i <= end; i++) v[i].setScalar(0);
      return;
    }
    for (let i = 1; i <= end; i++) {
      let mass =
        i === n ? 0.84 : i === n + 2 ? cfg.lead : i === end ? 0.095 : 0.028;
      rest[i] = i <= n ? step : i <= n + 2 ? 0.095 : cfg.leader / 2;
      inv[i] = 1 / mass;
      const a = p[i],
        s = v[i],
        wet = M.smoothstep(level - a.y, -0.002, 0.02);
      old[i].copy(a);
      s.y +=
        dt *
        9.81 *
        ((i === n
          ? buoy / mass
          : wet * (i === n + 2 || i === end ? 0.1 : 0.85)) -
          1);
      s.addScaledVector(
        this.wind,
        dt * (i < n ? 0.21 : 0.026) * (1 - 0.94 * wet),
      );
      s.multiplyScalar(
        Math.exp(
          -dt * ((i < n ? 1.7 : 0.72) + wet * cfg.drag * (i === n ? 13 : 6)),
        ),
      );
      a.addScaledVector(s, dt);
    }
    // 长程单侧约束抑制质量差导致的伸长；局部双向扫掠使松弛段可折叠，不把压缩传给竿梢。
    let impulse = 0;
    for (let pass = 0; pass < 8; pass++) {
      for (let i = end; i >= n; i -= 2) {
        const j = i === n ? 0 : i - 2;
        const len = dir.subVectors(p[i], p[j]).length();
        const excess = len - (j === 0 ? above : rest[i] * 2);
        if (excess <= 0) continue;
        if (!j && pass === 0) impulse += excess * (0.84 + cfg.lead + 0.095);
        dir.multiplyScalar(excess / len / (inv[i] + inv[j]));
        p[i].addScaledVector(dir, -inv[i]);
        p[j].addScaledVector(dir, inv[j]);
      }
      for (let j = 1; j <= end; j++) {
        const i = pass % 2 ? j : end + 1 - j;
        const d = dir.subVectors(p[i], p[i - 1]).length();
        if (d < 1e-9) continue;
        const delta = (d - rest[i]) / (inv[i] + inv[i - 1]);
        if (i === 1) impulse += Math.max(0, delta);
        dir.multiplyScalar(delta / d);
        p[i].addScaledVector(dir, -inv[i]);
        p[i - 1].addScaledVector(dir, inv[i - 1]);
      }
      for (let i = n; i <= end; i++)
        if (p[i].y < level + 0.03)
          p[i].y = Math.max(
            this.floor(p[i]) + (i === end ? 0.023 : 0.012),
            p[i].y,
          );
    }
    this.tighten();
    this.tighten();
    for (let i = 1; i <= end; i++) {
      const a = p[i];

      if (a.y < level + 0.03)
        a.y = Math.max(a.y, this.floor(a) + (i === end ? 0.023 : 0.01));
      v[i]
        .subVectors(a, old[i])
        .multiplyScalar(1 / dt)
        .clampLength(0, 5);
    }
    const k = 1 - Math.exp(-dt * 7);
    this.tension = M.lerp(
      this.tension,
      Math.min(0.32, (0.001 * impulse) / (dt * dt)),
      k,
    );
    this.pull
      .copy(tmp.subVectors(p[1], p[0]).normalize())
      .multiplyScalar(this.tension);
    this.event(n, 0, "float", dt);
    this.event(n + 2, 1, "bait", dt);
    this.event(n - 1, 2, "line", dt);
  }
  step(dt: number) {
    this.elapsed += dt;
    this.beam(dt);
    this.rig(dt);
    this.started = true;
  }
  // 动作与物理共享时间。后台恢复最多追 100 毫秒，不在渲染帧之间积压历史输入。
  advance(dt: number, pose?: (dt: number) => void) {
    const t = performance.now(),
      h = 1 / (60 * this.cfg.steps);
    this.debt += M.clamp(dt, 0, 0.1);
    while (this.debt >= h - 1e-9) {
      pose?.(h);
      this.step(h);
      this.debt -= h;
    }
    this.cpu = performance.now() - t;
  }
  errors() {
    let max = 0,
      avg = 0,
      len = 0;
    for (let i = 1; i <= this.end; i++) {
      const d = this.nodes[i - 1].distanceTo(this.nodes[i]),
        e = Math.abs(d - this.rest[i]);
      max = Math.max(max, e);
      avg += e;
      len += d;
    }
    let rod = 0;
    for (let i = 1; i <= count; i++)
      rod += this.spine[i - 1].distanceTo(this.spine[i]);
    return {
      rod,
      len,
      max,
      avg: avg / this.end,
      connection: this.nodes[0].distanceTo(this.tip),
      angle: (Math.acos(this.floatAxis.y) * 180) / Math.PI,
      immersion: this.immersion,
      hook: this.hook.y,
      clearance: this.hook.y - this.floor(this.hook),
      tension: this.tension,
    };
  }
}
