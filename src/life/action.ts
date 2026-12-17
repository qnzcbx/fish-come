import * as T from "three";
import type { Hold } from "../phone/hold";
import type { controller } from "../player";
import type { Stage } from "../walk/interactions";
import { motion, isDial, smooth, type Task, type Props } from "./motion";
import { audio } from "./audio";

const names = {
  cup: "拿杯",
  pot: "倒茶",
  next: "下一页",
  prev: "上一页",
  power: "收音机开关",
  volume: "调整音量",
  tune: "调频",
};
type Phase =
  | "Idle"
  | "Reach"
  | "Lift"
  | "Hold"
  | "Sip"
  | "Tip"
  | "Pour"
  | "Lower"
  | "Withdraw"
  | "Turn"
  | "Dial"
  | "Read";
export function living(
  h: Hold,
  p: Props,
  player: ReturnType<typeof controller>,
  cam: T.PerspectiveCamera,
  canvas: HTMLCanvasElement,
  tell: (s: string) => void,
  refresh: () => void,
  signal: AbortSignal,
) {
  const { walk } = player,
    { radio, paper, drink } = p,
    { state } = drink,
    m = motion(h, p);
  const sound = audio(cam, p, tell, signal);
  const bar = canvas.parentElement!.querySelector<HTMLElement>(".tea-actions")!;
  const [first, back] = bar.querySelectorAll("button");
  let id: Task = "cup",
    phase: Phase = "Idle",
    t = 0,
    u = 0,
    sipping = 0,
    flow = 0,
    elapsed = 0,
    from = 0,
    held = false,
    contact = false,
    cancelled = false,
    paused = false,
    after: (() => void) | undefined;
  let transfers = 0,
    error = 0,
    frames = 0,
    cpu = 0,
    shiver = 0,
    age = 0;
  const origin = new T.Vector3(),
    view = new T.Quaternion(),
    eye = new T.Vector3(),
    aim = new T.Vector3(),
    close = new T.Quaternion(),
    temp = new T.Vector3();
  const returning = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    look = new T.Matrix4();
  const active = () => phase !== "Idle";
  function emit(stage: Stage, name: string = names[id]) {
    walk.use.notify({ id }, name, stage);
  }
  function set(next: Phase) {
    phase = next;
    elapsed = 0;
    bar.hidden = next !== "Hold" && next !== "Read";
    if (!bar.hidden) {
      first.textContent = next === "Read" ? "停留阅读 · E" : "喝一口 · E";
      back.textContent = next === "Read" ? "结束 · Esc" : "放回 · Esc";
    }
  }
  function begin(key: string) {
    if (
      !Object.hasOwn(names, key) ||
      active() ||
      walk.busy ||
      walk.use.busy ||
      player.free
    )
      return;
    const task = key as Task;
    const { x, z } = walk.p;
    if (
      isDial(task)
        ? x > 5.33 || Math.abs(z - 4.04) > 0.92
        : !walk.seated &&
          (z < 0.94 ||
            z > 1.74 ||
            Math.abs(x - (task === "next" || task === "prev" ? 1.91 : 2.37)) >
              0.85)
    )
      return tell("请靠近正面再试");
    if (
      task === "pot" &&
      (state.pot <= 0.001 || state.capacity - state.cup < 0.001)
    )
      return tell(state.pot <= 0.001 ? "茶壶已空" : "杯中已满");
    if (task === "prev" && paper.spread === 0) return tell("已经是第一页");
    if (task === "next" && paper.spread === 2) return tell("已经是末页");
    if (radio.data.volume === 6 || radio.data.volume === 0)
      volumeDelta = radio.data.volume === 6 ? -1 : 1;
    if (radio.data.channel === 2 || radio.data.channel === 0)
      channelDelta = radio.data.channel === 2 ? -1 : 1;
    id = task;
    from = paper.spread;
    player.suspend(true);
    player.unlock();
    origin.copy(cam.position);
    view.copy(cam.quaternion);
    if (isDial(id)) {
      eye.set(5.037, 1.159, 4.043);
      aim.set(5.54, 0.943, 4.043);
    } else if (id === "cup") {
      eye.set(2.146, 1.153, 1.115);
      aim.set(2.31, 0.838, 0.466);
    } else if (id === "pot") {
      eye.set(2.297, 1.184, 1.065);
      aim.set(2.44, 0.964, 0.419);
    } else {
      eye.set(1.906, 1.224, 0.737);
      aim.set(1.906, 0.836, 0.397);
    }
    close.setFromRotationMatrix(look.lookAt(eye, aim, up));
    p.root.add(h.held);
    h.held.visible = true;
    h.device.root.visible = false;
    t = u = sipping = flow = 0;
    cancelled = paused = false;
    set("Reach");
    emit("start");
    sound.play("cloth", eye);
    draw();
  }
  function draw() {
    const k =
        phase === "Withdraw" && paper.spread !== from && !cancelled && !after
          ? 1
          : smooth(t),
      lift = smooth(t - 1);
    cam.position.lerpVectors(origin, eye, k);
    cam.quaternion.slerpQuaternions(view, close, k);
    if (id === "cup") {
      temp.set(walk.seated ? 2.032 : 2.34, walk.seated ? 1.163 : 1.45, 1.241);
      cam.position.lerp(temp, lift);
      returning.setFromAxisAngle(
        temp.set(1, 0, 0),
        -0.333 - 0.112 * smooth(sipping),
      );
      cam.quaternion.slerp(returning, lift);
    }
    if (phase === "Read" || !h.held.visible) return 0;
    const page = id === "prev" || id === "next";
    const done = page && paper.spread !== from;
    const task = done ? (id === "next" ? "prev" : "next") : id;
    const dial =
      id === "power"
        ? 0
        : (id === "volume" ? -0.66 * volumeDelta : -0.96 * channelDelta) *
          (smooth(u) - 0.5);
    return m.pose(
      task,
      t,
      cam.position,
      isDial(id) ? -Math.PI / 2 : 0,
      sipping,
      done ? paper.spread : from,
      dial,
    );
  }
  const casters = new Set<T.Mesh>();
  function transfer(take: boolean) {
    if (id !== "cup" && id !== "pot") return;
    error = Math.max(error, m.transfer(id, take));
    transfers++;
    held = take;
    if (take) {
      p[id].traverse((o) => {
        if (o instanceof T.Mesh && o.castShadow) {
          casters.add(o);
          o.castShadow = false;
        }
      });
    } else {
      for (const o of casters) o.castShadow = true;
      casters.clear();
      sound.play("china", p[id].position);
    }
    if (id === "pot") p.mat.visible = !take;
    refresh();
  }
  function release() {
    if (held) transfer(false);
    if (contact) emit("release");
    contact = false;
  }
  function finish() {
    if (phase === "Sip") emit("cancel", "饮茶");
    release();
    radio.pose();
    paper.rest(paper.spread);
    flow = 0;
    drink.flow(m.out, 0, age);
    drink.update(0);
    h.hand.root.position.setScalar(0);
    h.resetGrip();
    h.device.root.visible = true;
    h.held.visible = false;
    h.held.removeFromParent();
    cam.position.copy(origin);
    cam.quaternion.copy(view);
    player.suspend(false);
    set("Idle");
    t = sipping = shiver = 0;
    emit(cancelled ? "cancel" : "complete");
    const cb = after;
    after = undefined;
    cb?.();
  }
  function cancel(immediate = false, cb?: () => void) {
    if (!active()) return;
    after = cb;
    cancelled =
      cancelled || immediate || !["Hold", "Read", "Withdraw"].includes(phase);
    flow = 0;
    drink.flow(m.out, 0, age);
    if (immediate) {
      // 切相机或失焦时，在下一帧绘制前完成归位，防止把借来的手臂留在世界里。
      if (held) {
        t = 1;
        sipping = 0;
        draw();
      }
      return finish();
    }
    if (
      phase === "Turn" ||
      phase === "Dial" ||
      phase === "Withdraw" ||
      phase === "Lower"
    )
      return;
    if (phase === "Sip") emit("cancel", "饮茶");
    if (phase === "Read") {
      paused = false;
      elapsed = 10;
      return;
    }
    set(held ? "Lower" : "Withdraw");
  }
  function sip() {
    if (phase === "Read") {
      paused = !paused;
      first.textContent = paused ? "继续 · E" : "停留阅读 · E";
      return;
    }
    if (phase !== "Hold") return;
    if (state.cup <= 0.001) return tell("杯中已空");
    set("Sip");
    emit("start", "饮茶");
  }
  first.addEventListener(
    "click",
    () => {
      first.blur();
      sip();
    },
    { signal },
  );
  back.addEventListener(
    "click",
    () => {
      back.blur();
      cancel();
    },
    { signal },
  );
  let volumeDelta = 1,
    channelDelta = 1;
  function grab() {
    contact = true;
    emit("contact");
    if (id === "cup" || id === "pot") {
      transfer(true);
      set("Lift");
    } else if (isDial(id)) set("Dial");
    else set("Turn");
    emit("grab");
  }
  function dial() {
    const data = radio.data;
    u = Math.min(1, elapsed / 0.52);
    const v = data.volume + (id === "volume" ? volumeDelta * smooth(u) : 0);
    const c = data.channel + (id === "tune" ? channelDelta * smooth(u) : 0);
    radio.pose(v, c, id === "power" ? Math.sin(Math.PI * u) : 0);
    draw();
    if (u < 1) return;
    if (id === "power") data.on = !data.on;
    data.volume = v;
    data.channel = c;

    radio.pose();
    sound.play(id === "power" ? "switch" : "dial", m.point);
    tell(
      id === "power"
        ? data.on
          ? "收音机已打开"
          : "收音机已关闭"
        : id === "volume"
          ? "音量 " + v + " / 6"
          : "频道 " + (c + 1),
    );
    release();
    set("Withdraw");
  }
  function advance(dt: number) {
    elapsed += dt;
    switch (phase) {
      case "Reach":
        t = Math.min(1, t + dt / 0.86);
        if (t === 1) {
          draw();
          grab();
        }
        break;
      case "Lift":
        t = Math.min(2, t + dt / 0.84);
        if (t === 2) set(id === "cup" ? "Hold" : "Tip");
        break;
      case "Sip": {
        const old = sipping;
        sipping = Math.min(
          1,
          elapsed / 0.9,
          Math.max(0, (2.28 - elapsed) / 0.83),
        );
        if (old < 1 && sipping === 1) sound.play("sip", m.point);
        const portion = Math.max(
          0,
          Math.min(elapsed, 1.45) - Math.max(0.9, elapsed - dt),
        );
        if (portion) state.sip((52 * portion) / 0.55);
        if (elapsed >= 2.28) {
          emit("complete", "饮茶");
          set("Hold");
        }
        break;
      }
      case "Tip":
      case "Pour": {
        t = Math.min(3, t + dt / 0.86);
        if (t === 3 && phase === "Tip") set("Pour");
        const space = Math.min(state.pot, state.capacity - state.cup);
        flow = smooth((t - 2.53) / 0.47) * Math.min(1, Math.sqrt(space / 8));
        state.pour(62 * flow * dt);
        if (Math.min(state.pot, state.capacity - state.cup) < 0.001) {
          state.pour(0.001);
          flow = 0;
          set("Lower");
        }
        break;
      }
      case "Lower":
        if (sipping > 0) {
          sipping = Math.max(0, sipping - dt / 0.74);
          break;
        }
        t = Math.max(1, t - dt / 0.78);
        if (t === 1) {
          draw();
          release();
          set("Withdraw");
        }
        break;
      case "Turn":
        if (elapsed - dt < 0.21 && elapsed >= 0.21) sound.play("leaf", m.point);
        t = 1 + Math.min(1, elapsed / 1.35);
        if (t === 2) {
          draw();
          paper.rest(from + (id === "next" ? 1 : -1));
          release();
          t = 1;
          set("Withdraw");
        }
        break;
      case "Dial":
        dial();
        break;
      case "Withdraw":
        t = Math.max(0, t - dt / 0.77);
        if (!t) {
          if (
            (id === "next" || id === "prev") &&
            paper.spread !== from &&
            !cancelled &&
            !after
          ) {
            h.held.visible = false;
            set("Read");
            t = 1;
          } else finish();
        }
        break;
      case "Read":
        if (paused) elapsed = 0;
        if (elapsed > 1.65) {
          set("Withdraw");
          from = paper.spread;
        }
    }
  }
  function tick(dt: number) {
    age += dt;
    let tilt = 0;
    if (active()) {
      const start = performance.now();
      advance(dt);
      if (active()) tilt = draw();
      frames++;
      cpu += performance.now() - start;
    }
    const moving =
      active() &&
      id === "cup" &&
      (phase === "Lift" || phase === "Lower" || phase === "Sip");
    shiver = moving ? 0.027 * Math.sin(age * 11) : shiver * Math.exp(-dt * 7);
    if (Math.abs(shiver) < 0.00025) shiver = 0;
    drink.update(dt, tilt, shiver * (1 - smooth(sipping)), flow > 0);
    drink.flow(m.out, flow, age);
    sound.tick(dt, flow);
  }
  return {
    begin,
    active,
    cancel,
    sip,
    tick,
    m,
    p,
    sound,
    state: () => ({
      id,
      phase,
      t,
      sipping,
      flow,
      held,
      contact,
      transfers,
      error,
      frames,
      cpu,
    }),
    dispose() {
      cancel(true);
      sound.dispose();
    },
  };
}
