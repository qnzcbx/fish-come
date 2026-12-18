import * as T from "three";
import {
  individual,
  species,
  waters,
  type Detail,
  type Species,
} from "../fish/registry";
import { Swimmer } from "../fish/motion";
import { random, tau } from "../model";
import { Basin, level, weeds, cover } from "./basin";
const { clamp } = T.MathUtils;
const { cos, sin, max, min, abs } = Math;
const homes = {
  ginbuna: [
    [3.95, -5.35],
    [5.8, -6.54],
    [2.86, -4.16],
    [-2, -6],
    [6, -8],
    [0.3, -5.5],
    [-6, -8],
    [8, -5.2],
    [4.9, -8.6],
    [1.35, -4.56],
    [6.9, -6],
    [10, -10],
  ],
  magoi: [
    [2.24, -6.87],
    [6.45, -10.8],
    [-4.8, -13.2],
  ],
  motsugo: [
    [1.95, -3.87],
    [4.9, -5.05],
    [-2.5, -4.62],
    [7.8, -5.93],
  ],
  dojou: [
    [1.5, -3.68],
    [3, -4.19],
    [0.74, -4.48],
    [4.57, -5.33],
    [-0.6, -5.61],
    [7, -4],
    [6, -7],
  ],
};
export class Resident {
  readonly body: Swimmer;
  readonly rand: () => number;
  readonly home = new T.Vector3();
  readonly goal = new T.Vector3();
  readonly last = new T.Vector3();
  readonly alarm = new T.Vector3();
  readonly id: string;
  readonly L: number;
  readonly radius: number;
  lod: Detail = 2;
  next = 0;
  fear = 0;
  reaction = -1;
  alarmSize = 0;
  cooldown = 0;
  stuck = 0;
  wait = 0;
  depth = 0.2;
  controlled = false;
  think = 0;
  lastWake = 0;
  active = false;
  heading = 0;
  panic = 0;
  constructor(
    readonly kind: Species,
    seed: number,
    readonly group: number,
  ) {
    this.rand = random(seed);
    const s = species[kind];
    this.L = T.MathUtils.lerp(s.range[0], s.range[1], this.rand());
    this.body = new Swimmer(individual(kind, seed, this.L));
    this.radius = this.L * s.depth * this.body.fish.shape * 0.63 + 0.007;
    this.id = this.body.fish.individualId;
  }
}
export class Wild {
  readonly fish: Resident[] = [];
  readonly ids = new Map<string, Resident>();
  time = 0;
  private left = 0;
  private tip = new T.Vector3();
  constructor(
    readonly basin: Basin,
    count = 56,
    seed = 731,
  ) {
    const totals = [12, 3, 34, 7];
    const counts = totals.map((n) => Math.round((n * count) / 56));
    counts[2] += count - counts.reduce((s, n) => s + n, 0);
    for (const [index, kind] of waters.pond.entries()) {
      for (let i = 0; i < counts[index]; i++) {
        const group = kind === "motsugo" ? i % 4 : i % homes[kind].length;
        const f = new Resident(kind, seed + index * 1000 + i, group);
        const [x, z] = homes[kind][group],
          r = f.rand;
        for (let n = 0; n < 140; n++) {
          const w = (kind === "motsugo" ? 0.82 : 0.32) * (1 + n * 0.083);
          const a = x + w * (r() - 0.5),
            b = z + w * (r() - 0.5);
          const low = basin.floor(a, b, 0.08) + f.radius;
          const y =
            kind === "dojou"
              ? low + 0.017
              : kind === "magoi"
                ? level - 0.46 - r() * 0.32
                : level - 0.105 - r() * (kind === "motsugo" ? 0.12 : 0.26);
          f.body.place(
            a,
            max(y, low),
            b,
            kind === "motsugo" ? group * 1.6 + r() * 0.58 - 0.29 : r() * tau,
          );
          if (
            this.limit(f) &&
            this.fish.every(
              (o) =>
                o.body.pos.distanceToSquared(f.body.pos) >
                ((o.L + f.L) * 0.5) ** 2,
            )
          )
            break;
        }
        f.home.copy(f.body.pos);
        f.goal.copy(f.home);
        f.next = r() * 0.95;
        this.ids.set(f.id, f);
        this.fish.push(f);
      }
    }
  }
  // 沿变形中线取七个截面，预测边界并求整条鱼可用的高度区间。
  limit(f: Resident) {
    const b = f.body;
    // 鲤的腹鳍向下探出，泥鳅胸鳍张开时略低于腹线，尾端还需为转弯预留空间。
    const fin =
      f.kind === "magoi" ? 0.075 * f.L : f.kind === "dojou" ? 0.006 : 0.002;
    let low = -Infinity,
      high = level;
    for (let j = 0; j <= 6; j++) {
      const p = b.point(0.5 - j / 6, 0, 0, this.tip);
      const pad = f.radius * (j === 0 || j >= 5 ? 0.72 : 1);
      if (this.basin.distance(p.x, p.z) < pad) return false;
      const dy = p.y - b.pos.y;
      const clearance = (j >= 5 ? f.radius : pad) + fin;
      low = max(low, this.basin.floor(p.x, p.z, clearance) + clearance - dy);
      high = min(high, level - pad - dy);
    }
    if (low > high) return false;
    b.pos.y = clamp(b.pos.y, low, high);
    if (f.kind === "dojou") b.pos.y = min(b.pos.y, low + 0.029);
    b.matrix.setPosition(b.pos);
    return true;
  }

  private grid = new Map<number, Resident[]>();
  private lookup(x: number, z: number) {
    return Math.floor(x) * 128 + Math.floor(z);
  }
  active = 0;
  night = 0;
  twilight = 0;
  rain = 0;
  // 预看目的地及沿程水柱。短距离候选保留在草丛之间绕行的余地。
  choose(f: Resident) {
    const { body: b, rand: r, kind: k, L } = f,
      p = b.pos;
    const small = k === "motsugo",
      eel = k === "dojou",
      big = k === "magoi",
      run = f.fear > 0.19;
    const radius = big ? 7 : small ? 2.25 : eel ? 1.25 : 3.55;
    const range =
      (big ? 2.4 : small ? 0.69 : eel ? 0.52 : 1.17) * (run ? 1.56 : 1);
    let best = -Infinity;
    for (let i = 0; i < 10; i++) {
      const yaw = b.state.yaw + (r() - 0.5) * (i < 4 ? 1.55 : tau),
        t = range * (0.42 + 0.86 * r());
      const x = p.x + cos(yaw) * t,
        z = p.z - sin(yaw) * t;
      if (this.basin.distance(x, z) < L * 0.85) continue;
      const bottom = this.basin.floor(x, z, f.radius),
        d = level - bottom;
      const mx = (p.x + x) * 0.5,
        mz = (p.z + z) * 0.5;
      if (
        d < f.radius * 2 + 0.055 ||
        level - this.basin.floor(mx, mz, f.radius) < 2 * f.radius + 0.062
      )
        continue;
      const grass = weeds(x, z, d),
        shelter = cover(x, z);
      const hd = Math.hypot(x - f.home.x, z - f.home.z) / radius;
      const ideal =
        (big ? 1.68 : small ? 0.42 : eel ? 0.53 : 0.71) +
        this.rain * 0.27 -
        this.twilight * 0.19;
      let score =
        r() * 0.74 +
        cos(yaw - b.state.yaw) * (big ? 0.66 : 0.31) -
        abs(d - ideal) * 0.5;
      score +=
        shelter * (small ? 0.23 : big ? 0.08 : 0.53) +
        grass * (eel ? 0.81 : small ? 0.28 : 0.16);
      if (run)
        score +=
          Math.hypot(x - f.alarm.x, z - f.alarm.z) / range +
          min(d, 1.36) * 0.75 +
          shelter * 0.4;
      else score -= hd * hd * 1.35;
      if (score > best) {
        best = score;
        f.goal.set(x, bottom, z);
      }
    }
    if (best === -Infinity) f.goal.copy(f.home);
    const next = run
      ? 0.6 + r() * 0.57
      : (0.9 + r() * 2.95) * (big ? 1.45 : small ? 0.69 : 1);
    f.next = this.time + next;
    const luck = r(),
      feed = eel ? 0.27 : big ? 0.145 : small ? 0.06 : 0.21;
    const action = run
      ? "escape"
      : f.panic > 0
        ? "recover"
        : luck < feed * (0.82 + 0.52 * this.twilight)
          ? "feed"
          : luck < 0.29
            ? "hover"
            : luck < 0.44
              ? "glide"
              : luck < 0.5 && small
                ? "burst"
                : luck < 0.72
                  ? "slow"
                  : "cruise";
    if (b.state.action !== action) b.setAction(action);
    f.panic = run ? 1 : 0;
    const bottom = this.basin.floor(p.x, p.z, f.radius);
    f.depth =
      eel || action === "feed"
        ? level - bottom
        : run
          ? min(0.72, level - bottom - 0.06)
          : (small ? 0.085 : big ? 0.31 : 0.15) +
            r() * (small ? 0.15 : big ? 0.53 : 0.27) +
            this.rain * 0.13 +
            0.09 * this.night;
  }
  // 邻域只访问相交的米格。个体的决策时点、目标和相位均相互独立。
  steer(f: Resident) {
    const b = f.body,
      p = b.pos,
      L = f.L,
      k = f.kind,
      q = b.state;
    if (
      this.time >= f.next ||
      ((p.x - f.goal.x) ** 2 + (p.z - f.goal.z) ** 2 < 0.014 && q.age > 0.58)
    )
      this.choose(f);
    const small = k === "motsugo",
      eel = k === "dojou",
      big = k === "magoi";
    let vx = f.goal.x - p.x,
      vz = f.goal.z - p.z;
    const d = Math.max(0.01, Math.hypot(vx, vz));
    vx /= d;
    vz /= d;
    let social = 0,
      sx = 0,
      sz = 0;
    const cell = this.lookup(p.x, p.z);
    for (let a = -1; a <= 1; a++)
      for (let j = -1; j <= 1; j++) {
        const group = this.grid.get(cell + 128 * a + j);
        if (!group) continue;
        for (const other of group) {
          if (f === other) continue;
          const op = other.body.pos,
            dx = p.x - op.x,
            dz = p.z - op.z,
            dy = p.y - op.y;
          const dist = Math.sqrt(dx * dx + dz * dz + dy * dy) + 0.00001;
          const space = 0.63 * (L + other.L);
          if (dist < space) {
            const push = ((1 - dist / space) * 4.8) / dist;
            vx += dx * push;
            vz += dz * push;
          }
          if (
            f.fear < 0.16 &&
            (small || k === "ginbuna") &&
            other.kind === k &&
            dist < 0.86
          ) {
            sx += cos(other.body.state.yaw) * 0.42 - dx * 1.67;
            sz -= sin(other.body.state.yaw) * 0.42 + dz * 1.67;
            social++;
          }
        }
      }
    if (social) {
      vx += (sx / social) * (small ? 1.36 : 0.37);
      vz += (sz / social) * (small ? 1.36 : 0.37);
    }
    const look = L * 1.07 + q.speed * 0.63,
      x = p.x + look * cos(q.yaw),
      z = p.z - look * sin(q.yaw);
    const next = this.basin.floor(x, z, f.radius);
    const blocked =
      this.basin.distance(x, z) < L * 0.7 ||
      next + f.radius * 2 + 0.06 > level ||
      next + f.radius > p.y + 0.06;
    if (blocked || f.stuck > 0) {
      const side = (sign: number) => {
        const dir = q.yaw + sign * 1.16;
        return this.basin.floor(
          p.x + cos(dir) * look,
          p.z - sin(dir) * look,
          f.radius,
        );
      };
      if (this.time > f.wait) {
        f.heading = side(1) < side(-1) ? 1 : -1;
        f.wait = this.time + 0.78;
      }
      vx = cos(q.yaw + f.heading * 1.74);
      vz = -sin(q.yaw + f.heading * 1.74);
      f.next = min(f.next, this.time + 0.7);
    }
    const delta = Math.atan2(-vz, vx) - q.yaw;
    const curve = Math.atan2(sin(delta), cos(delta));
    const turn = big ? 0.87 : small ? 1.87 : 1.31;
    b.control.turn = clamp(curve * 1.85, -turn, turn);
    const rate = species[k].prop * L;
    const activity =
      (eel ? 0.55 + this.night * 0.56 : 1 - 0.58 * this.night) +
      this.twilight * 0.29 -
      this.rain * 0.13;
    const v =
      q.action === "escape"
        ? 1 + 3.6 * Math.exp(-q.age * 2)
        : q.action === "recover"
          ? 0.68
          : q.action === "hover"
            ? 0.035
            : q.action === "glide"
              ? 0.86 * Math.exp(-q.age * 0.98)
              : q.action === "burst"
                ? 2.56
                : q.action === "slow"
                  ? 0.51
                  : q.action === "feed"
                    ? 0.19
                    : 1;
    b.control.speed =
      rate *
      v *
      (f.fear > 0.25 ? 1 : activity) *
      (blocked ? 0.44 : 1) *
      (1 - 0.23 * min(1, abs(curve)));
    b.control.surface = level;
    b.control.depth = min(
      f.depth,
      level -
        max(this.basin.floor(p.x, p.z, f.radius), next - 0.04) -
        f.radius -
        0.007,
    );
    if (q.action === "feed")
      b.control.depth = level - this.basin.floor(p.x, p.z) + L * 0.36;
  }
  step(dt: number, cam: T.Vector3, active = true) {
    this.time += dt;
    for (const row of this.grid.values()) row.length = 0;
    for (const f of this.fish) {
      const p = f.body.pos,
        key = this.lookup(p.x, p.z);
      let group = this.grid.get(key);
      if (!group) {
        group = [];
        this.grid.set(key, group);
      }
      group.push(f);
    }
    this.active = 0;
    for (const f of this.fish) {
      const b = f.body,
        q = b.state;
      const d = b.pos.distanceToSquared(cam);
      f.active = d < 64;
      if (f.active) this.active++;
      if (active && !f.controlled) {
        f.fear *= Math.exp(-dt * 0.53);
        if (f.reaction >= 0 && this.time >= f.reaction) {
          f.fear = max(f.fear, f.alarmSize);
          f.reaction = -1;
          f.next = f.think = 0;
        }
        if (this.time >= f.think) {
          this.steer(f);
          f.think =
            this.time +
            (f.fear > 0.2 ? 0.048 : d < 36 ? 0.096 : d < 100 ? 0.21 : 0.44) *
              (0.8 + 0.4 * f.rand());
        }
      }
      f.last.copy(b.pos);
      const yaw = q.yaw;
      // 位置只交给 Swimmer 积分。低速时胸鳍辅助转身，避免贴岸停死。
      if (active && !f.controlled)
        q.yaw += q.bend * max(0, 0.59 - q.speed / f.L) * dt;
      b.advance(dt, active && !f.controlled, d > 49);
      if (!this.limit(f)) {
        b.pos.copy(f.last);
        q.yaw = yaw;
        q.speed = 0;
        q.pitch = 0;
        q.bend *= 0.6;
        b.pose();
        this.limit(f);
        f.next = f.think = 0;
        f.stuck = 0.58;
      } else f.stuck = max(0, f.stuck - dt);
    }
  }
  tick(dt: number, cam: T.Vector3, active = true) {
    this.left += min(0.12, dt);
    while (this.left >= 1 / 30) {
      this.step(1 / 30, cam, active);
      this.left -= 1 / 30;
    }
  }
  stimulate(x: number, z: number, radius: number, strength: number) {
    let affected = 0;
    if (!Number.isFinite(x + z + radius + strength) || radius <= 0) return 0;
    for (const f of this.near(x, z, radius)) {
      if (f.controlled || f.cooldown > this.time) continue;
      const b = f.body,
        dist = Math.hypot(b.pos.x - x, b.pos.z - z);
      const weight = clamp(
        strength *
          (1 - dist / radius) *
          (0.85 + f.rand() * 0.5) *
          Math.exp((b.pos.y - level) * 0.74),
        0,
        1,
      );
      if (weight < 0.14 + f.rand() * 0.12) continue;
      f.alarm.set(x, level, z);
      f.alarmSize = weight;
      f.reaction = this.time + 0.05 + dist * 0.042 + f.rand() * 0.21;
      f.cooldown = this.time + 1.25 + f.rand() * 1.6;
      affected++;
    }
    return affected;
  }
  near(x: number, z: number, radius: number) {
    return this.fish.filter(
      (f) =>
        (f.body.pos.x - x) ** 2 + (f.body.pos.z - z) ** 2 < radius * radius,
    );
  }
  take(id: string) {
    const f = this.ids.get(id);
    if (f) f.controlled = true;
    return f?.body;
  }
  release(id: string) {
    const f = this.ids.get(id);
    if (f) {
      f.controlled = false;
      f.think = f.next = 0;
    }
  }
  snapshot() {
    return this.fish.map((f) => ({
      id: f.id,
      goal: f.goal.toArray(),
      fear: f.fear,
      home: f.home.toArray(),
      ...f.body.save(),
    }));
  }
}
