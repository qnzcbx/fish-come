import * as T from "three";
import { random } from "../model";

// 云量、降水、局部雾、风速、雷暴活跃度，可以分别调节。
export const climates = {
  clear: [0.21, 0, 0, 0.86, 0],
  cloudy: [0.61, 0, 0.045, 1.15, 0],
  overcast: [0.91, 0, 0.12, 1.34, 0],
  mist: [0.37, 0, 0.68, 0.42, 0],
  drizzle: [0.74, 0.08, 0.16, 0.9, 0],
  light: [0.83, 0.2, 0.17, 1.18, 0],
  medium: [0.91, 0.44, 0.18, 1.52, 0],
  heavy: [0.97, 0.79, 0.22, 2.05, 0],
  storm: [1, 1, 0.28, 2.48, 0.85],
  after: [0.38, 0, 0.075, 0.67, 0],
};
export type Climate = keyof typeof climates;
const path: Climate[] = [
  "clear",
  "cloudy",
  "overcast",
  "drizzle",
  "light",
  "medium",
  "heavy",
  "medium",
  "light",
  "drizzle",
  "after",
  "clear",
];
const { lerp, clamp, smoothstep } = T.MathUtils;
export class WeatherSystem {
  cloud = 0.21;
  rain = 0;
  fog = 0;
  wind = 0.86;
  thunder = 0;
  direction = 20;
  wet = 0;
  pool = 0;
  glass = 0;
  drain = 0;
  ripples = 1;
  offset = new T.Vector2();
  vector = new T.Vector2();
  flash = 0;
  strike = 0;
  distance = 1500;
  allowFlash = true;
  mode: Climate = "clear";
  automatic = true;
  replay = false;
  seed = 7391;
  private rng = random(this.seed);
  private remaining = 480;
  private phase = 0;
  private age = 20;
  private interval = 8;
  private gust = 0;
  private heading = 20;
  private from = [...climates.clear];
  private duration = 0;
  private elapsed = 0;
  reseed(seed: number) {
    this.seed = seed >>> 0 || 1;
    this.rng = random(this.seed);
    this.offset.set(0, 0);
    this.gust = 0;
    this.heading = this.direction = 20;
    this.interval = 9;
    this.age = 20;
    this.remaining = 480;
    this.phase = 0;
    this.set("clear", true);
    this.automatic = true;
  }
  set(k: Climate, instant = false, seconds = 95) {
    if (!Object.hasOwn(climates, k)) return;
    this.mode = k;
    this.automatic = false;
    this.replay = false;
    this.from = [this.cloud, this.rain, this.fog, this.wind, this.thunder];
    this.duration = instant ? 0 : seconds;
    this.elapsed = 0;
    if (instant) {
      [this.cloud, this.rain, this.fog, this.wind, this.thunder] = climates[k];
      this.wet = k === "after" ? 0.8 : Math.sqrt(this.rain);
      this.pool = k === "after" ? 0.59 : this.rain * 0.93;
      this.glass = k === "after" ? 0.39 : this.wet;
      this.drain = k === "after" ? 0.54 : this.rain;
      this.flash = 0;
      this.age = 20;
    }
  }
  manual() {
    this.automatic = this.replay = false;
    this.duration = 0;
  }
  play() {
    this.set("clear", true);
    this.replay = true;
    this.phase = 0;
    this.remaining = 1;
  }
  resume() {
    this.replay = false;
    this.automatic = true;
    this.remaining = 220;
  }
  lightning() {
    this.distance = 520 + this.rng() * 1690;
    this.age = 0;
    this.strike++;
    this.interval = 14 + this.rng() * 29;
  }
  private advance() {
    const r = this.rng(),
      k = this.mode;
    if (this.replay) {
      const next = this.phase + 1;
      this.set(path[next], false, 4.5);
      this.phase = next;
      this.replay = next < path.length - 1;
      this.remaining = 6;
      return;
    }
    // 自动天气按分钟计，强降雨只停留很短一段，再逐级减弱。
    const next: Climate =
      k === "clear"
        ? r < 0.14
          ? "mist"
          : "cloudy"
        : k === "cloudy"
          ? r < 0.56
            ? "clear"
            : "overcast"
          : k === "overcast"
            ? r < 0.38
              ? "cloudy"
              : "drizzle"
            : k === "drizzle"
              ? r < 0.38
                ? "after"
                : "light"
              : k === "light"
                ? r < 0.53
                  ? "after"
                  : "medium"
                : k === "medium"
                  ? r < 0.11
                    ? "storm"
                    : r < 0.29
                      ? "heavy"
                      : "light"
                  : k === "storm" || k === "heavy"
                    ? "light"
                    : "clear";
    const strong = next === "storm" || next === "heavy";
    this.set(next, false, strong ? 48 : 85 + this.rng() * 85);
    this.automatic = true;
    this.remaining =
      this.duration +
      (strong
        ? 30 + 65 * this.rng()
        : next === "clear"
          ? 650 + 620 * this.rng()
          : 170 + 340 * this.rng());
    this.heading += 100 * this.rng() - 50;
  }
  update(dt: number) {
    if ((this.replay || this.automatic) && (this.remaining -= dt) <= 0)
      this.advance();
    if (this.duration > 0) {
      this.elapsed += dt;
      const t = smoothstep(this.elapsed, 0, this.duration),
        goal = climates[this.mode];
      this.cloud = lerp(this.from[0], goal[0], t);
      this.rain = lerp(this.from[1], goal[1], t);
      this.fog = lerp(this.from[2], goal[2], t);
      this.wind = lerp(this.from[3], goal[3], t);
      this.thunder = lerp(this.from[4], goal[4], t);
      if (t >= 1) this.duration = 0;
    }
    this.gust += dt;
    if (this.automatic)
      this.direction = T.MathUtils.damp(
        this.direction,
        this.heading,
        0.022,
        dt,
      );
    sampleWind(this.vector, this.gust, this.wind, this.direction);
    this.offset.addScaledVector(this.vector, dt);
    const scale = this.replay ? 8 : 1;
    const settle = (v: number, target: number, rise: number, dry: number) =>
      T.MathUtils.damp(v, target, scale / (v < target ? rise : dry), dt);
    this.wet = settle(
      this.wet,
      Math.min(1, Math.sqrt(this.rain) * 1.52),
      14,
      145,
    );
    this.pool = settle(this.pool, smoothstep(this.rain, 0.08, 0.79), 42, 191);
    this.glass = settle(
      this.glass,
      clamp(Math.sqrt(this.rain) * (0.86 + 0.21 * this.vector.y), 0, 1),
      4,
      45,
    );
    this.drain = settle(this.drain, this.rain, 5, 30);
    this.age += dt;
    if (this.thunder > 0.1 && (this.interval -= dt * this.thunder) <= 0)
      this.lightning();
    this.flash = this.allowFlash
      ? Math.exp(-this.age * 5) *
        smoothstep(this.age, 0, 0.068) *
        0.85 *
        this.thunder
      : 0;
  }
}

// 标本室和正式场景共用阵风采样。缓慢调制相位，避免两个固定节拍反复重合。
export function sampleWind(
  out: T.Vector2,
  t: number,
  speed: number,
  degrees: number,
) {
  const slow = Math.sin(t * 0.187);
  const h =
    (degrees * Math.PI) / 180 +
    0.11 * Math.sin(0.31 * t + 0.54 * slow) +
    0.024 * Math.sin(0.73 * t);
  const burst =
    0.15 * Math.sin(0.71 * t + 0.67 * slow) +
    0.08 * Math.sin(1.63 * t + 0.58 * Math.sin(0.48 * t));
  return out.set(Math.cos(h), Math.sin(h)).multiplyScalar(speed * (1 + burst));
}
