import * as T from "three";
import { seconds } from "../characters/game/timing";
import type { Hold } from "../phone/hold";
import type { controller } from "../player";
import type { Stage } from "../walk/interactions";
import {
  motion,
  isDial,
  returnTime,
  smooth,
  type Task,
  type Props,
} from "./motion";
import { pourRate } from "./brew";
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
  h: Hold | undefined,
  p: Props,
  player: ReturnType<typeof controller>,
  cam: T.PerspectiveCamera,
  canvas: HTMLCanvasElement,
  tell: (s: string) => void,
  refresh: () => void,
  signal: AbortSignal,
  env: import("../environment").Environment,
  driver?: import("./motion").ReachDriver,
) {
  const { walk } = player,
    { radio, paper, drink } = p,
    { state } = drink,
    m = motion(h, p, driver);
  const sound = audio(cam, p, tell, signal, env, walk.use);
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
    resting = false,
    paused = false,
    after: (() => void) | undefined;
  let transfers = 0,
    error = 0,
    frames = 0,
    cpu = 0,
    shiver = 0,
    age = 0;
  const origin = new T.Vector3(),
    view = new T.Quaternion();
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
  // 停留阅读时继续通过原书页的射线拾取，沿用初次入座的视角和支撑姿态。
  let continuing = false;
  canvas.addEventListener(
    "click",
    (e) => {
      if (!driver || phase !== "Read" || !walk.seated || e.button !== 0) return;
      const box = canvas.getBoundingClientRect();
      const item = walk.use.picker?.pick(
        (2 * (e.clientX - box.left)) / box.width - 1,
        1 - (2 * (e.clientY - box.top)) / box.height,
      );
      if (item?.id === "next" || item?.id === "prev") begin(item.id);
    },
    { signal },
  );
  function begin(key: string) {
    const repeat =
      !!driver &&
      walk.seated &&
      phase === "Read" &&
      (key === "next" || key === "prev") &&
      !after;
    if (
      !Object.hasOwn(names, key) ||
      (active() && !repeat) ||
      walk.busy ||
      walk.use.busy ||
      player.free
    )
      return;
    const task = key as Task;
    if (
      driver &&
      walk.seated &&
      (task === "prev" || task === "next") &&
      walk.use.values.drawer > 0
    )
      return tell("请先合上抽屉，再移椅阅读");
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
    if (
      !m.begin(
        task,
        repeat ? origin : cam.position,
        repeat ? view : cam.quaternion,
        walk.seated,
      )
    )
      return tell("请再靠近一点");
    if (repeat) emit("complete");
    id = task;
    from = paper.spread;
    player.suspend(true);
    player.unlock();
    continuing = repeat;
    if (!repeat) {
      origin.copy(cam.position);
      view.copy(cam.quaternion);
    }

    if (h) {
      p.root.add(h.held);
      h.held.visible = true;
      h.device.root.visible = false;
    }
    u = sipping = flow = 0;
    t = repeat ? 0.33 : 0;
    cancelled = paused = resting = false;
    set("Reach");
    emit("start");
    sound.play("cloth", origin);
    draw();
  }
  function draw() {
    const reading =
      phase === "Read" || (phase === "Withdraw" && paper.spread !== from);
    const done = (id === "prev" || id === "next") && paper.spread !== from;
    const dial =
      id === "power"
        ? 0
        : (id === "volume" ? -0.66 * volumeDelta : -0.96 * channelDelta) *
          (smooth(u) - 0.5);
    const tilt =
      !resting && (!h || h.held.visible)
        ? m.pose(
            id,
            t,
            sipping,
            from,
            dial,
            done,
            reading,
            continuing &&
              (phase === "Reach" ||
                (!done && phase === "Withdraw" && !resting)),
          )
        : 0;
    if (resting) {
      m.body.update(t, 0, reading, done);
      driver?.reach(
        id === "prev" ? "prev" : "next",
        m.point,
        m.turn,
        t,
        1,
        m.body,
        t,
        true,
        false,
      );
    }
    cam.position.copy(m.body.eye);
    cam.quaternion.copy(m.body.rotation);
    return tilt;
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
    drink.liquid.rotation.y = 0;
    drink.update(0);
    if (h) {
      h.hand.root.position.setScalar(0);
      h.resetGrip();
      h.device.root.visible = true;
      h.held.visible = false;
      h.held.removeFromParent();
    }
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
        t = Math.min(1, t + dt / m.approachTime(id));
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
        flow = pourRate(t - 2, state.pot) * Math.min(1, Math.sqrt(space / 8));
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
        t = 1 + Math.min(1, elapsed / seconds.turn);
        if (contact && smooth(t - 1) >= m.releaseAt(id)) release();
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
        t = Math.max(0, t - dt / returnTime(id));
        if (!t) {
          if ((id === "next" || id === "prev") && paper.spread !== from) {
            resting = true;
            if (h) h.held.visible = false;
            set("Read");
            if (cancelled || after) elapsed = 10;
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
