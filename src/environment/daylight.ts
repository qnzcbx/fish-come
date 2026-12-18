import * as T from "three";
import type { WeatherSystem } from "./weather";

// 小屋朝北偏东，太阳从窗左向窗右运行。关键色以 sRGB 编写，转换为线性光后插值。
const keys = [
  [0, 0x081329, 0x283953, 0x91b6ff, 0.37, 0.38, 1],
  [4.5, 0x10244b, 0x655d77, 0x8aaef4, 0.24, 0.45, 0.96],
  [5.5, 0x365587, 0xffad85, 0xffad90, 0.12, 0.49, 0.66],
  [6.5, 0x5085bc, 0xffc788, 0xffa561, 2.45, 0.59, 0.24],
  [8, 0x5385cc, 0xffedca, 0xffd89f, 3.65, 0.73, 0.05],
  [10, 0x548fdb, 0xcfe4ff, 0xffebc4, 4.25, 0.81, 0],
  [12.5, 0x437dc8, 0xc6e1ff, 0xfff7e1, 4.75, 0.93, 0],
  [15.5, 0x558bcb, 0xf8e5ca, 0xffdfae, 4.02, 0.76, 0.03],
  [17.5, 0x5276ae, 0xff9751, 0xffae65, 3.28, 0.63, 0.18],
  [18.5, 0x394d87, 0xff7350, 0xff8953, 1.13, 0.54, 0.45],
  [19.25, 0x182d65, 0x916f96, 0x8599db, 0.17, 0.51, 0.79],
  [21, 0x0f2040, 0x354965, 0x87adff, 0.42, 0.43, 1],
  [24, 0x081329, 0x283953, 0x91b6ff, 0.37, 0.38, 1],
].map(([h, zenith, horizon, sun, direct, ambient, dark]) => ({
  h,
  zenith: new T.Color(zenith),
  horizon: new T.Color(horizon),
  sun: new T.Color(sun),
  direct,
  ambient,
  dark,
}));
const { lerp, smoothstep } = T.MathUtils;
export class Daylight {
  zenith = new T.Color();
  horizon = new T.Color();
  light = new T.Color();
  fog = new T.Color();
  sun = new T.Vector3();
  moon = new T.Vector3();
  axis = new T.Vector3();
  dark = 0;
  direct = 0;
  ambient = 0;
  mist = 0;
  elevation = 0;
  cloud = 0;
  flash = 0;
  update(hour: number, w: WeatherSystem, t: number) {
    const i = keys.findIndex((k) => k.h > hour);
    const a = keys[i - 1],
      b = keys[i],
      f = smoothstep(hour, a.h, b.h);
    const theta = ((hour - 12.5) * Math.PI) / 12;
    this.sun
      .set(
        0.93 * Math.sin(theta),
        0.79 * Math.cos(theta),
        -0.82 - 0.18 * Math.cos(theta),
      )
      .normalize();
    this.elevation = Math.asin(this.sun.y);
    const m = ((hour + 1) * Math.PI) / 12;
    this.moon.set(0.72 * Math.sin(m), 0.57 * Math.cos(m), -1).normalize();
    this.dark = lerp(a.dark, b.dark, f);
    this.axis
      .lerpVectors(this.sun, this.moon, smoothstep(this.dark, 0.48, 0.93))
      .normalize();
    this.mist = Math.min(
      1,
      w.fog + 0.44 * Math.exp(-(((hour - 6.45) / 1.18) ** 2)) * (1 - w.rain),
    );
    const cloud = (this.cloud = w.cloud);
    const overcast = smoothstep(cloud, 0.24, 1);
    const shade =
      overcast * (0.86 + 0.13 * Math.sin(0.034 * t + Math.sin(0.071 * t)));
    this.flash = w.flash;
    this.light.lerpColors(a.sun, b.sun, f).lerp(grey, 0.65 * overcast);
    this.direct =
      lerp(a.direct, b.direct, f) * (1 - 0.93 * shade) * (1 - 0.52 * this.mist);
    this.ambient =
      lerp(a.ambient, b.ambient, f) * (1 - 0.18 * overcast) + this.flash;
    this.zenith
      .lerpColors(a.zenith, b.zenith, f)
      .lerp(storm, overcast * (1 - this.dark * 0.94));
    this.horizon
      .lerpColors(a.horizon, b.horizon, f)
      .lerp(grey, overcast * (1 - this.dark * 0.92));
    this.fog
      .copy(this.horizon)
      .lerp(this.zenith, 0.23)
      .multiplyScalar(1 - 0.41 * w.rain + this.flash);
  }
}
const storm = new T.Color(0x50627a),
  grey = new T.Color(0xa9b6c3);
