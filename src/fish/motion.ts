import { Vector3, Quaternion, Euler, Matrix4, MathUtils } from "three";
import { species, type Individual } from "./registry";

export const actions = {
  slow: "慢游",
  cruise: "巡游",
  glide: "滑行",
  hover: "悬停",
  turn: "缓转",
  hook: "急转",
  burst: "冲刺",
  recover: "恢复",
  rise: "上浮",
  dive: "下潜",
  feed: "觅食",
  escape: "受惊",
  air: "呼吸",
  fins: "展鳍",
};
export type Action = keyof typeof actions;
const pi = Math.PI,
  tau = 2 * pi,
  { damp, clamp, smoothstep } = MathUtils;
export const stations = 32,
  stride = stations + 5;
export type Point = [number, number, number];
export type Landmarks = {
  nose: Point;
  jaw: number;
  joint: number[];
  tail: Point[];
  weights: Point;
};
export type Controls = {
  speed?: number;
  turn?: number;
  depth?: number;
  surface?: number;
  frequency: number;
  amplitude: number;
  curve: number;
};
const soft = (x: number) => 0.5 - 0.5 * Math.cos(tau * x);
export class Swimmer {
  private distant = false;
  readonly pos = new Vector3();
  readonly rotation = new Quaternion();
  readonly matrix = new Matrix4();
  private angles = new Euler(0, 0, 0, "YXZ");
  private scale = new Vector3();
  readonly row = new Float32Array(stride * 4);
  readonly control: Controls = { frequency: 1, amplitude: 1, curve: 1 };
  state = {
    action: "cruise" as Action,
    age: 0,
    t: 0,
    phase: 0,
    fan: 0,
    breath: 0,
    speed: 0,
    bend: 0,
    effort: 0,
    rate: 1,
    pitch: 0,
    roll: 0,
    yaw: 0,
    gasp: 0,
    spread: 0,
  };
  constructor(readonly fish: Individual) {
    const { state: q } = this,
      s = species[fish.id];
    q.phase = fish.phase;
    q.fan = fish.air;
    q.breath = fish.phase * 0.67;
    q.effort = 0.75;
    q.speed = s.prop * fish.length;
    q.rate = s.beat * fish.tempo;
    this.pose();
  }
  setAction(a: Action) {
    this.state.action = a;
    this.state.age = 0;
    return this;
  }
  place(x: number, y: number, z: number, yaw = 0) {
    this.pos.set(x, y, z);
    this.state.yaw = yaw;
    this.pose();
    return this;
  }
  save() {
    return {
      fish: { ...this.fish },
      state: { ...this.state },
      distant: this.distant,
      position: this.pos.toArray(),
      control: { ...this.control },
    };
  }
  static restore(data: ReturnType<Swimmer["save"]>) {
    const f = new Swimmer({ ...data.fish });
    f.state = { ...data.state };
    f.pos.fromArray(data.position);
    Object.assign(f.control, data.control);
    f.pose(data.distant);
    return f;
  }
  advance(dt: number, move = true, distant = false) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    while (dt > 0) {
      const step = Math.min(dt, 1 / 60);
      this.integrate(step, move);
      dt -= step;
    }
    this.pose(distant);
  }
  private integrate(dt: number, move: boolean) {
    const { state: q, fish: f, control: c } = this,
      s = species[f.id],
      L = f.length;
    const t = (q.age += dt);
    q.t += dt;
    let v = 1,
      curve = 0,
      pitch = 0,
      power = 1,
      gasp = 0,
      spread = 0;
    const surge = (a: number, b: number) => 1 - smoothstep(t, a, b);
    switch (q.action) {
      case "slow":
        v = 0.39;
        break;
      case "hover":
        v = 0.016;
        power = 0.08;
        spread = 0.62;
        break;
      case "glide":
        v = 0.92 * Math.exp(-t / s.glide);
        power = 0.028;
        break;
      case "turn":
        curve = 0.46 * (0.86 + 0.14 * Math.sin(t * 1.53));
        v = 0.8;
        break;
      case "hook":
        curve = 1.46 * surge(0.54, 1.23);
        v = 1.45;
        break;
      case "burst":
        v = 1 + 3.4 * surge(0.56, 1.53);
        break;
      case "recover":
        v = 0.42 + 1.1 * surge(0, 1.6);
        power = 0.22 + 0.48 * smoothstep(t, 0.55, 2);
        break;
      case "rise":
      case "dive":
        pitch =
          (q.action === "rise" ? 1 : -1) * (0.36 + 0.055 * Math.sin(t * 2));
        v = 0.87;
        break;
      case "feed":
        pitch = -0.52 - 0.18 * soft(t * 0.83);
        v = 0.08;
        gasp = soft(t * 1.45);
        spread = 0.48;
        break;
      case "escape":
        curve = -1.91 * surge(0.12, 0.54);
        v = 1 + 4.4 * surge(0.49, 1.27);
        break;
      case "air":
        v = 0;
        power = 0;
        gasp = 0.5;
        break;
      case "fins":
        v = 0;
        power = 0;
        spread = 1;
        break;
    }
    if (c.depth !== undefined)
      pitch = clamp(((c.surface ?? 0) - c.depth - this.pos.y) / L, -0.6, 0.6);
    const target = c.speed ?? v * s.prop * L,
      relative = target / (s.prop * L);
    const drive = q.action === "escape" || q.action === "burst";
    const activity =
      power *
      (0.08 + 0.92 * Math.min(1.52, Math.sqrt(Math.max(0, relative)))) *
      (1 - 0.26 * soft(q.t / (2.7 + s.glide) + f.pattern));
    q.speed = damp(q.speed, target, drive ? 8 : 4, dt);
    q.rate = damp(
      q.rate,
      s.beat *
        f.tempo *
        c.frequency *
        (0.35 + 0.71 * Math.sqrt(Math.max(0, relative))),
      5,
      dt,
    );
    q.effort = damp(q.effort, activity, drive ? 13 : 6, dt);
    q.bend = damp(
      q.bend,
      clamp((c.turn ?? curve * s.turn) * c.curve, -2, 2),
      drive ? 14 : 7,
      dt,
    );
    q.pitch = damp(q.pitch, pitch, 3.6, dt);
    q.roll = damp(q.roll, -0.18 * q.bend, 4, dt);
    q.gasp = damp(q.gasp, gasp, 9, dt);
    q.spread = damp(q.spread, spread, 5, dt);
    // 只积分相位，切换动作和倍率时保留当前周期。
    q.phase = (q.phase + tau * q.rate * dt) % tau;
    q.fan =
      (q.fan +
        tau *
          s.fan *
          f.tempo *
          (0.83 + 0.2 * q.effort + 0.17 * q.spread) *
          dt) %
      tau;
    q.breath =
      (q.breath +
        tau *
          s.resp *
          f.tempo *
          (0.81 + 0.19 * q.effort + 0.12 * Math.sin(q.t + f.air)) *
          dt) %
      tau;
    if (move) {
      q.yaw += q.bend * dt * Math.min(2.7, q.speed / L);
      const dx = dt * q.speed * Math.cos(q.pitch);
      this.pos.x += dx * Math.cos(q.yaw);
      this.pos.z -= dx * Math.sin(q.yaw);
      this.pos.y += dt * q.speed * Math.sin(q.pitch);
    }
  }
  pose(distant = this.distant) {
    this.distant = distant;
    const { state: q, fish: f, row: r } = this,
      s = species[f.id],
      eel = f.id === "dojou";
    this.rotation.setFromEuler(this.angles.set(q.roll, q.yaw, q.pitch, "YXZ"));
    this.matrix.compose(
      this.pos,
      this.rotation,
      this.scale.setScalar(f.length),
    );
    // 沿中线积分切向角。以躯干前三分之一作为转弯支点，避免弯曲时拉长尾柄。
    let x = 0,
      z = 0,
      dx = 0,
      dz = 0;
    // 远处只计算隔站切角，中间站用相邻切向量插值，保留相同相位和锚点采样协议。
    const step = distant ? 2 : 1;
    for (let i = 0; i <= stations; i += step) {
      const u = i / stations;
      const amp = (eel ? 0.115 : 0.033) + (0.81 * u * u + 0.095 * u ** 4);
      const phase =
        q.phase - (tau * u) / s.wave - 0.66 * smoothstep(u, 0.77, 1);
      const angle =
        amp *
          s.flex *
          q.effort *
          this.control.amplitude *
          (Math.sin(phase) + 0.078 * Math.sin(2 * phase + 0.4)) +
        -q.bend * (u - 0.235) * (0.24 + 0.76 * smoothstep(u, 0, 0.55));
      const a = Math.cos(angle),
        b = Math.sin(angle);
      if (i) {
        if (distant) {
          const j = (i - 1) * 4;
          r[j] = x - (a + 3 * dx) / 128;
          r[j + 1] = z - (b + 3 * dz) / 128;
          r[j + 2] = (a + dx) / 2;
          r[j + 3] = (b + dz) / 2;
        }
        x -= (step * (a + dx)) / 64;
        z -= (step * (b + dz)) / 64;
      }
      dx = a;
      dz = b;
      r[i * 4] = x;
      r[i * 4 + 1] = z;
      r[i * 4 + 2] = a;
      r[i * 4 + 3] = b;
    }
    const ox = 0.15625 - r[44],
      oz = -r[45];
    for (let i = 0; i <= stations; i++) {
      r[i * 4] += ox;
      r[i * 4 + 1] += oz;
    }
    const j = 4 * (stations + 1);
    r[j] = q.fan;
    r[j + 1] = q.bend;
    r[j + 2] = q.spread;
    r[j + 3] = q.phase;
    r[j + 4] = 0.028 + 0.077 * (1 - Math.cos(q.breath)) + 0.165 * q.gasp;
    r[j + 5] = 0.016 + 0.032 * (1 - Math.cos(q.breath - 0.95)) + 0.04 * q.gasp;
    r[j + 6] = q.effort;
    r[j + 7] = f.fin;
    r[j + 8] = f.shape;
    r[j + 9] = f.width;
    r[j + 10] = f.hue;
    r[j + 11] = f.light;
    r[j + 12] = f.pattern;
    r[j + 13] = q.breath;
  }
  // 与顶点着色器共享同一行中线、下颌角及截面数据。入参已应用物种修形。
  point(x: number, y: number, z: number, out = new Vector3()) {
    const r = this.row,
      t = clamp((0.5 - x) * stations, 0, stations),
      i = Math.min(31, Math.floor(t)),
      w = t - i,
      k = i * 4;
    const lerp = (n: number) => r[k + n] + w * (r[k + n + 4] - r[k + n]);
    const a = lerp(2),
      b = lerp(3),
      delta = x - 0.5 + t / stations;
    return out
      .set(
        lerp(0) - z * this.fish.width * b + delta * a,
        y * this.fish.shape,
        lerp(1) + z * this.fish.width * a + delta * b,
      )
      .applyMatrix4(this.matrix);
  }
  mouth(m: Landmarks, out = new Vector3()) {
    const [x, y, z] = m.nose,
      [a, b] = m.joint,
      r = -m.jaw * this.row[136];
    return this.point(
      a + (x - a) * Math.cos(r) - (y - b) * Math.sin(r),
      b + (x - a) * Math.sin(r) + (y - b) * Math.cos(r),
      z,
      out,
    );
  }
  anchors(m: Landmarks) {
    const s = species[this.fish.id];
    return {
      mouth: this.mouth(m),
      center: this.point(0, 0, 0),
      tail: m.tail.reduce(
        (out, vertex, i) =>
          out.addScaledVector(this.point(...vertex), m.weights[i]),
        new Vector3(),
      ),
      capsules: [0.35, 0.14, -0.1, -0.31].map((x, i) => ({
        center: this.point(x, 0, 0),
        radius:
          this.fish.length *
          s.depth *
          this.fish.shape *
          [0.29, 0.51, 0.4, 0.15][i],
      })),
    };
  }
}
