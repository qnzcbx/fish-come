import * as T from "three";
import type { Environment } from "./index";
import { random } from "../model";

type Portal = ReturnType<typeof import("../walk/interactions").interactions>;
export function ambience(
  ctx: AudioContext,
  main: GainNode,
  noise: AudioBuffer,
  radio: PannerNode,
  interaction: PannerNode,
) {
  const channels = [
    "风叶",
    "水岸",
    "鸟虫",
    "屋内",
    "降雨",
    "雷声",
    "电台",
    "动作",
  ];
  const bus = channels.map(() => {
    const b = ctx.createGain();
    b.connect(main);
    return b;
  });
  const abort = new AbortController(),
    r = random(4187);
  const recording: Record<string, AudioBuffer> = {};
  let failure = "",
    solo = -1;
  function isolate(i: number) {
    solo = i;
    bus.forEach((b, j) =>
      b.gain.setTargetAtTime(i < 0 || i === j ? 1 : 0, ctx.currentTime, 0.06),
    );
  }
  // 近距离房间早期反射，只回送室内声和动作。
  const echo = ctx.createDelay(0.12),
    send = ctx.createGain();
  echo.delayTime.value = 0.043;
  send.gain.value = 0.078;
  bus[3].connect(echo);
  bus[7].connect(echo);
  echo.connect(send).connect(main);
  const room = ctx.createBiquadFilter(),
    inside = ctx.createGain();
  room.Q.value = -3;
  radio.disconnect();
  radio.connect(room).connect(inside).connect(bus[6]);
  interaction.disconnect();
  interaction.connect(bus[7]);
  const sources: AudioBufferSourceNode[] = [];
  const beds: {
    id: string;
    gain: GainNode;
    pan: PannerNode;
    level: number;
    x: number;
    external: boolean;
  }[] = [];
  function path(
    id: string,
    group: number,
    x: number,
    y: number,
    z: number,
    external = true,
  ) {
    const gain = ctx.createGain(),
      pan = ctx.createPanner();
    pan.refDistance = 2;
    pan.rolloffFactor = 0.48;
    pan.setPosition(x, y, z);
    gain.gain.value = 0;
    gain.connect(pan);
    if (external) {
      const eq = ctx.createBiquadFilter(),
        wall = ctx.createGain();
      eq.Q.value = -3;
      screens.push({ eq, wall });
      pan.connect(eq).connect(wall).connect(bus[group]);
    } else pan.connect(bus[group]);
    const bed = { id, gain, pan, level: 0, x, external };
    beds.push(bed);
    return bed;
  }
  const screens: { eq: BiquadFilterNode; wall: GainNode }[] = [];
  function loop(b: ReturnType<typeof path>, buffer: AudioBuffer, hz = 0) {
    if (abort.signal.aborted) return;
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    s.playbackRate.value = 0.92 + r() * 0.15;
    if (hz) {
      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = hz;
      f.Q.value = 0.82;
      s.connect(f).connect(b.gain);
    } else s.connect(b.gain);
    s.start(0, r() * buffer.duration);
    sources.push(s);
  }
  async function load(name: string, ...targets: ReturnType<typeof path>[]) {
    try {
      const res = await fetch("/assets/ambience/" + name + ".ogg", {
        signal: abort.signal,
      });
      if (!res.ok) throw Error(name);
      const b = await ctx.decodeAudioData(await res.arrayBuffer());
      if (abort.signal.aborted) return;
      recording[name] = b;
      for (const t of targets) loop(t, b);
    } catch (e) {
      if (!abort.signal.aborted) failure = String(e);
    }
  }
  const bird = path("birds", 2, -0.2, 3, -2.1),
    far = path("distant", 2, 9, 3, -6);
  void load("birds");
  void load("shore", path("shore", 1, 2, -0.45, -4));
  void load(
    "leaves",
    path("leaves", 0, -0.35, 2.8, -2.2),
    path("reed", 0, 5, 0.17, -3.25),
  );
  void load("night", path("night", 2, -2, 0.14, -1.7));
  void load(
    "rain",
    path("rain", 4, 3, 1, -6),
    path("pond", 4, 1, -0.5, -3),
    path("canopy", 4, -0.2, 3, -1.8),
  );
  void load("roof", path("roof", 4, 2, 3.36, 2, false));
  loop(path("wind", 0, 4, 2, -3), noise, 230);
  loop(path("linen", 3, 1, 1.6, 0.2, false), noise, 820);
  loop(path("glass", 4, 2, 1.6, -0.12, false), noise, 3100);
  const wood = path("wood", 3, 4, 1, 3, false),
    frog = path("frog", 2, 3, -0.2, -3.4);
  const drip = path("drip", 4, 1, 0.1, -0.62),
    splash = path("splash", 4, 0.92, -0.35, 6.3);
  const wake = path("fish", 1, 2, -0.61, -4);
  const roll = path("thunder", 5, 4, 5, -9);
  roll.pan.rolloffFactor = 0.065;
  let live = 0,
    played = 0;
  // 单次短声与常驻声道分离，限定同时发声数量。每个结束事件断开自己的连接。
  function fire(
    b: typeof wood,
    duration: number,
    hz: number,
    amp: number,
    delay = 0,
    buffer = noise,
  ) {
    if (live >= 14) return;
    const g = ctx.createGain(),
      f = ctx.createBiquadFilter(),
      s = ctx.createBufferSource(),
      t = ctx.currentTime + delay;
    f.type = "bandpass";
    f.frequency.setValueAtTime(hz, t);
    f.Q.value = b === frog ? 11 : 0.65;
    f.frequency.exponentialRampToValueAtTime(
      hz * (b === frog ? 0.53 : 0.82),
      t + duration,
    );
    s.buffer = buffer;
    s.loop = duration > 2 && buffer === noise;
    s.playbackRate.value = 0.89 + r() * 0.22;
    if (buffer === noise) s.connect(f).connect(g);
    else s.connect(g);
    g.connect(b.gain);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(
      amp,
      t + duration * (buffer === noise ? 0.085 : 0.28),
    );
    g.gain.setValueAtTime(amp, t + duration * 0.57);
    g.gain.exponentialRampToValueAtTime(0.00001, t + duration);
    s.start(t, r() * Math.max(0, buffer.duration - duration * 1.15));
    s.stop(t + duration);
    live++;
    played++;
    s.onended = () => {
      live--;
      s.disconnect();
      f.disconnect();
      g.disconnect();
    };
  }
  let nextBird = 0,
    nextWood = 3,
    nextFrog = 1,
    nextDrop = 0,
    last = -1,
    opened = 0,
    indoor = 0,
    cutoff = 0,
    cue = 0,
    delay = 0;
  const smooth = T.MathUtils.smoothstep;
  const target = (p: AudioParam, v: number) =>
    p.setTargetAtTime(v, ctx.currentTime, 0.115);
  function tick(cam: T.Camera, e: Environment, u: Portal) {
    const t = ctx.currentTime;
    if (t - last < 0.065) return;
    last = t;
    const { x, z } = cam.position,
      w = e.weather,
      h = e.clock.hour,
      d = e.sky.dark;
    indoor = 1 - smooth(Math.max(-x, x - 6, -z, z - 5), -0.28, 0.75);
    const l = u.values.window,
      a = u.right,
      door = u.values.door;
    opened = Math.min(1, (l + a) * 0.64 + door * 0.53 * smooth(z, 1, 5));
    const wall = indoor * (1 - 0.9 * opened);
    cutoff = 16900 - 15000 * wall;
    for (const { eq, wall: level } of screens) {
      target(eq.frequency, cutoff);
      target(level.gain, 1 - 0.7 * wall);
    }
    target(room.frequency, 14500 - 13000 * (1 - indoor) * (1 - 0.67 * door));
    target(inside.gain, 0.14 + 0.86 * Math.max(indoor, 0.65 * door));
    const wind = w.wind,
      wet = Math.sqrt(w.rain),
      night = smooth(d, 0.39, 0.95),
      calm = 1 - w.rain * 0.93;
    const morning = Math.exp(-(((h - 6.7) / 2.5) ** 2));
    const gust = 0.74 + 0.19 * Math.sin(t * 0.72) + 0.07 * Math.sin(t * 1.71);
    const levels: Record<string, number> = {
      birds: (0.45 + 0.39 * morning) * (1 - night) * calm,
      distant: 0.68 * (1 - night) * calm,
      night: night * 0.39 * calm,
      shore: 0.13 + 0.042 * wind,
      wind: wind * 0.038 * gust,
      leaves: 0.092 * wind * gust,
      reed: 0.046 * wind * (1.2 - gust * 0.45),
      linen: 0.009 * wind * (l + a) * gust,
      wood: 0.127 * indoor,
      frog: 0.62 * night * calm,
      rain: 0.54 * wet,
      pond: 0.18 * wet,
      canopy: 0.26 * wet,
      roof: wet * (0.04 + 0.29 * indoor),
      glass: 0.021 * wet * indoor * (1 - 0.34 * (l + a)),
      drip: 0.095 * w.wet,
      splash: 0.1 * wet,
      thunder: 1,
      fish: 0.19,
    };
    for (const b of beds) {
      b.level = levels[b.id];
      target(b.gain.gain, b.level);
      // 朝开窗侧移动虚拟声源。离屋后回到树冠或水边。
      if (b.external) target(b.pan.positionX, b.x + indoor * (a - l) * 2.4);
    }
    if (t > nextBird && recording.birds && night < 0.93) {
      fire(
        r() < 0.53 ? bird : far,
        3.1 + 4 * r(),
        3200,
        0.85,
        0,
        recording.birds,
      );
      nextBird = t + 5 + (1 - morning) * 9 + 10 * r() + wet * 16;
    }
    if (night > 0.38 && t > nextFrog) {
      fire(frog, 0.24, 580, 0.84);
      fire(frog, 0.21, 530, 0.54, 0.31);
      nextFrog = t + 8 + 16 * r();
    }
    if (t > nextWood && indoor > 0.2) {
      fire(wood, 0.22, 370, 0.49);
      nextWood = t + 13 + 36 * r();
    }
    if (t > nextDrop && w.wet > 0.04) {
      fire(drip, 0.08, 1830, 0.87);
      if (w.rain > 0.2) fire(splash, 0.14, 970, 0.75, 0.2);
      nextDrop = t + (0.11 + r() * 1.86) / (w.wet + 0.2);
    }
    if (cue !== w.strike) {
      cue = w.strike;
      delay = w.distance / 343;
      const amp = Math.min(1, 1200 / w.distance);
      fire(roll, 4.6, 133, 0.93 * amp, delay);
      fire(roll, 2.7, 74, 1.37 * amp, delay + 0.62);
      if (w.distance < 1200) fire(roll, 0.45, 380, 0.45 * amp, delay);
    }
  }
  return {
    tick,
    isolate,
    fish(x: number, z: number, size: number) {
      wake.x = x;
      wake.pan.setPosition(x, -0.61, z);
      fire(wake, 0.18, 870, 0.36 * size);
      fire(wake, 0.09, 1580, 0.25 * size, 0.06);
    },
    stats: () => ({
      opened,
      indoor,
      cutoff,
      solo,
      played,
      delay,
      cue,
      live,
      loops: sources.length,
      loaded: Object.keys(recording),
      failure,
      levels: Object.fromEntries(beds.map((b) => [b.id, b.level])),
    }),
    dispose() {
      abort.abort();
      for (const s of sources) {
        s.stop();
        s.disconnect();
      }
    },
  };
}
