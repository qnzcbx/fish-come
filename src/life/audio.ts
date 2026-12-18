import { ambience } from "../environment/ambientAudio";
import * as T from "three";
import type { Props } from "./motion";

export type Cue =
  | "wood"
  | "slide"
  | "lock"
  | "braid"
  | "nylon"
  | "air"
  | "drop"
  | "creak"
  | "china"
  | "pour"
  | "sip"
  | "leaf"
  | "cloth"
  | "switch"
  | "dial";
const sounds: Record<Cue, number[]> = {
  wood: [480, 0.16, 0.14],
  slide: [2050, 0.44, 0.094],
  lock: [1170, 0.073, 0.098],
  braid: [830, 0.19, 0.12],
  nylon: [3270, 0.115, 0.048],
  air: [610, 0.31, 0.087],
  drop: [1640, 0.24, 0.26],
  creak: [340, 0.32, 0.114],
  china: [2420, 0.24, 0.041],
  pour: [1550, 0.18, 0.21],
  sip: [860, 0.29, 0.11],
  leaf: [3220, 0.36, 0.15],
  cloth: [1060, 0.22, 0.063],
  switch: [1170, 0.062, 0.087],
  dial: [510, 0.051, 0.054],
};

// 一个上下文共享噪声采样和空间声道，短音源播放完毕即由浏览器释放。
function engine() {
  const ctx = new AudioContext(),
    main = ctx.createGain();
  main.connect(ctx.destination);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const raw = noise.getChannelData(0);
  for (let i = 0; i < raw.length; i++) raw[i] = 2 * Math.random() - 1;
  function channel() {
    const node = ctx.createPanner();
    node.refDistance = 0.5;
    node.rolloffFactor = 1.4;
    node.connect(main);
    return node;
  }
  let voices = 0;
  const nearby = channel(),
    speaker = channel();
  function hiss(hz: number, loop = false) {
    const source = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter();
    source.buffer = noise;
    source.loop = loop;
    filter.type = "bandpass";
    filter.frequency.value = hz;
    source.connect(filter);
    return { source, filter };
  }
  const station = hiss(740, true),
    gain = ctx.createGain();
  gain.gain.value = 0;
  station.filter.connect(gain).connect(speaker);
  station.source.start();
  let last = "";
  function radio({ on, volume, channel }: Props["radio"]["data"]) {
    const code = String(+on * 100 + volume * 10 + channel);
    if (last === code) return;
    last = code;
    const t = ctx.currentTime;
    gain.gain.setTargetAtTime(on ? (0.115 * volume) / 6 : 0, t, 0.045);
    station.filter.frequency.setTargetAtTime(
      [430, 950, 1850][channel],
      t,
      0.11,
    );
    station.filter.Q.setTargetAtTime([1.6, 0.85, 2.6][channel], t, 0.11);
  }
  function play(name: Cue, position: T.Vector3, weight = 1) {
    if (voices >= 12) return;
    const voice = channel();
    voice.setPosition(position.x, position.y, position.z);
    voices++;
    const [hz, length, level] = sounds[name];
    const t = ctx.currentTime,
      env = ctx.createGain(),
      peak = t + length * 0.15;
    env.connect(voice);
    function release() {
      env.disconnect();
      voice.disconnect();
      voices--;
    }
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(level * weight, peak);
    env.gain.exponentialRampToValueAtTime(0.00001, t + length);
    if (
      name === "wood" ||
      name === "creak" ||
      name === "lock" ||
      name === "drop"
    ) {
      const ping = ctx.createOscillator(),
        mix = ctx.createGain();
      const f =
        (name === "drop"
          ? 620
          : name === "creak"
            ? 168
            : name === "wood"
              ? 290
              : 680) *
        (0.91 + 0.17 * Math.random());
      ping.frequency.setValueAtTime(f, t);
      ping.frequency.exponentialRampToValueAtTime(
        name === "drop" ? f * 2.45 : f * 0.84,
        t + length,
      );
      mix.gain.value = name === "drop" ? 0.072 : 0.13;
      ping.connect(mix).connect(env);
      ping.start(t);
      ping.stop(t + length);
    }
    if (name === "china") {
      for (const ratio of [1, 1.56]) {
        const ping = ctx.createOscillator();
        ping.frequency.value = hz * ratio;
        ping.connect(env);
        ping.start(t);
        if (ratio === 1) ping.onended = release;
        ping.stop(t + length);
      }
    } else {
      const { source, filter } = hiss(hz * (0.86 + Math.random() * 0.28));
      filter.frequency.exponentialRampToValueAtTime(hz * 0.67, t + length);
      filter.connect(env);
      source.start(t, Math.random() * 2);
      source.onended = release;
      source.stop(t + length);
    }
  }
  return {
    play,
    get voices() {
      return voices;
    },
    radio,
    main,
    ctx,
    speaker,
    ambient: ambience(ctx, main, noise, speaker, nearby),
  };
}
export function audio(
  cam: T.Camera,
  p: Props,
  tell: (s: string) => void,
  signal: AbortSignal,
  env: import("../environment").Environment,
  use: ReturnType<typeof import("../walk/interactions").interactions>,
) {
  let sound: ReturnType<typeof engine> | undefined,
    muted = false,
    level = 0.62;
  const point = new T.Vector3(),
    front = new T.Vector3();
  function refresh() {
    if (sound)
      sound.main.gain.setTargetAtTime(
        muted ? 0 : level,
        sound.ctx.currentTime,
        0.03,
      );
  }
  function start() {
    if (!sound && window.AudioContext) {
      sound = engine();
      p.radio.body.getWorldPosition(point);
      sound.speaker.setPosition(point.x, point.y, point.z);
      refresh();
    }
    if (sound?.ctx.state === "suspended") void sound.ctx.resume();
  }
  window.addEventListener("pointerdown", start, { signal });
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      start();
      if (e.code === "KeyV") muted = !muted;
      else if (e.code === "Minus" || e.code === "Equal") {
        muted = false;
        level = T.MathUtils.clamp(
          level + (e.code === "Minus" ? -0.1 : 0.1),
          0,
          1,
        );
      } else return;
      refresh();
      tell(muted ? "声音已关闭" : "声音 " + Math.round(level * 100) + "%");
    },
    { signal },
  );
  document.addEventListener(
    "visibilitychange",
    () => {
      if (!sound) return;
      if (document.hidden) void sound.ctx.suspend();
      else void sound.ctx.resume();
    },
    { signal },
  );
  let next = 0;
  return {
    get mix() {
      return sound;
    },
    play: (name: Cue, pos: T.Vector3) => sound?.play(name, pos),
    tick(dt: number, flow: number) {
      if (!sound) return;
      const l = sound.ctx.listener,
        c = cam.position;
      cam.getWorldDirection(front);
      l.setPosition(c.x, c.y, c.z);
      l.setOrientation(front.x, front.y, front.z, 0, 1, 0);
      sound.radio(p.radio.data);
      sound.ambient.tick(cam, env, use);
      next -= dt;
      if (flow && next <= 0) {
        sound.play("pour", p.cup.position, Math.sqrt(flow));
        next = 0.052;
      }
    },
    stats: () => ({
      muted,
      level,
      context: sound?.ctx.state,
      ambient: sound?.ambient.stats(),
    }),
    dispose() {
      sound?.ambient.dispose();
      void sound?.ctx.close();
    },
  };
}
