import type { Assets } from "../startup/resources";
import { disposeTree } from "../character-core/assets";
import { begin, mark } from "../startup/trace";
import * as T from "three";
import { seconds } from "../characters/game/timing";
import { living } from "../life/action";
import type { Props } from "../life/motion";
import { gazeOffset } from "../body/frame";
import { createArm } from "./rig";
import { watch } from "./watch";

import { phone } from "../phone/model";
import { hold, type Tap } from "../phone/hold";
import { screenInput } from "../phone/input";
import type { controller } from "../player";

type Item = "phone" | "watch";
type Phase =
  | "Idle"
  | "RaiseWatch"
  | "InspectWatch"
  | "LowerWatch"
  | "Cancel"
  | "ReachPhone"
  | "RaisePhone"
  | "InspectPhone"
  | "TouchPhone"
  | "LowerPhone";
const actions: Partial<Record<Phase, string>> = {
  RaiseWatch: "抬腕",
  LowerWatch: "放下手臂",
  Cancel: "取消查看",
  ReachPhone: "取出手机",
  RaisePhone: "举起手机",
  TouchPhone: "点按屏幕",
  LowerPhone: "收起手机",
};
export function watchAction(
  cam: T.PerspectiveCamera,
  player: ReturnType<typeof controller>,
  button: HTMLButtonElement,
  mobile: HTMLButtonElement,
  canvas: HTMLCanvasElement,
  notice: HTMLElement,
  enabled: () => boolean,
  env: import("../environment").Environment,
  world: T.Scene,
  renderer: T.WebGLRenderer,
  selection: "balanced" | "tall" | "r3",
) {
  const { walk } = player;
  let phase: Phase = "Idle",
    item: Item = "watch",
    queued: Item | undefined,
    progress = 0,
    time = 0,
    frames = 0,
    cpu = 0,
    timer = 0,
    press: { tap: Tap; key: string; t: number } | undefined,
    input: ReturnType<typeof screenInput> | undefined;
  let props: Props | undefined,
    refresh: () => void,
    life: ReturnType<typeof living> | undefined;
  const active = () => phase !== "Idle" || !!life?.active();
  const lowering = () =>
    phase === "Cancel" || phase === "LowerWatch" || phase === "LowerPhone";
  const signal = new AbortController();
  function tell(s: string) {
    notice.textContent = s;
    clearTimeout(timer);
    timer = window.setTimeout(() => (notice.textContent = ""), 1800);
  }
  let reserve: ((item: Item) => boolean) | undefined;
  let loading = false,
    pool: Assets | undefined;
  let pending: { item: Item } | { id: string } | undefined;
  // 腕表与手机由交互控制器唯一持有。R7.C 移除借臂路径后不再构造旧衣片。
  function tools() {
    const piece = watch();
    piece.clock.setSource(env.clock.now);
    const device = phone(
      piece.clock.now,
      (n) => (mobile.dataset.unread = String(n > 0)),
    );
    return { piece, device };
  }
  type Tools = ReturnType<typeof tools>;
  type Avatar = Awaited<
    ReturnType<typeof import("../characters/game/avatar").avatar>
  >;
  async function borrow(assets: Assets, items: Tools, valid?: () => boolean) {
    const bytes = await assets.bytes("/assets/hands/arm.bin");
    const { jacket } = await import("../body/jacket");
    signal.signal.throwIfAborted();
    const arm = await createArm(false, bytes);
    if (signal.signal.aborted || (valid && !valid())) {
      disposeTree(arm.root);
      throw new DOMException("取竿请求已取消", "AbortError");
    }
    const { piece, device } = items;
    arm.socket.add(piece.root);
    piece.root.scale.setScalar(1);
    piece.root.position.setScalar(0);
    piece.root.quaternion.identity();
    device.root.scale.setScalar(1);
    device.root.position.setScalar(0);
    device.root.quaternion.identity();
    const grip = hold(arm, device),
      body = jacket(arm, grip.hand);
    for (const root of [arm.root, grip.held]) {
      root.traverse((o) => o.layers.set(2));
      root.visible = false;
    }
    return { arm, grip, body, ...items };
  }
  type Legacy = Awaited<ReturnType<typeof borrow>>;
  let old: Legacy | undefined,
    full: Avatar | undefined,
    model: Tools | undefined,
    waiting = false;
  function drop(m: Legacy) {
    m.piece.root.removeFromParent();
    m.device.root.removeFromParent();
    m.body.dispose();
    disposeTree(m.arm.root);
    disposeTree(m.grip.held);
  }
  function returnRod() {
    if (!full || !old) return;
    drop(old);
    old = undefined;
    full.resume();
  }
  async function prepareRod(valid: () => boolean, ready: () => void) {
    if (!model || !pool || !full || waiting) return;
    waiting = true;
    try {
      const m = await borrow(pool, model, valid);
      if (signal.signal.aborted) {
        drop(m);
        return;
      }
      old = m;
      if (!valid()) {
        returnRod();
        return;
      }
      full.pause();
      ready();
    } catch (error) {
      if (
        !signal.signal.aborted &&
        !(error instanceof DOMException && error.name === "AbortError")
      ) {
        returnRod();
        tell("钓具手部加载失败，请重试");
      }
    } finally {
      waiting = false;
    }
  }
  function release(m: Tools) {
    if (old) drop(old);
    old = undefined;
    m.device.root.removeFromParent();
    m.piece.root.removeFromParent();
    full?.dispose();
    full = undefined;
    disposeTree(m.device.root);
    disposeTree(m.piece.root);
  }
  async function load(assets: Assets) {
    const end = begin("arm"),
      items = tools();
    try {
      if (selection !== "r3") {
        try {
          const { avatar } = await import("../characters/game/avatar");
          full = await avatar(
            selection,
            world,
            renderer,
            cam,
            player,
            items,
            signal.signal,
          );
        } catch (error) {
          signal.signal.throwIfAborted();
          console.warn("完整人物未能加载，已回退", error);
          tell("人物加载失败，本次使用备用人物");
        }
      }
      if (!full) old = await borrow(assets, items);
      return items;
    } catch (e) {
      release(items);
      throw e;
    } finally {
      end();
    }
  }
  function prepare(assets: Assets) {
    if (model || loading || signal.signal.aborted) return;
    loading = true;
    pool = assets;
    button.hidden = mobile.hidden = false;
    walk.use.setLife((id) => {
      if (enabled() && !active()) enqueue({ id });
    });
    load(assets)
      .then((m) => {
        if (signal.signal.aborted) {
          release(m);
          return;
        }
        model = m;
        if (props) {
          life = living(
            old?.grip,
            props,
            player,
            cam,
            canvas,
            tell,
            refresh,
            signal.signal,
            env,
            full,
          );
          walk.use.setLife((id) => {
            if (!active() && enabled()) life?.begin(id);
          });
        }
        cam.layers.enable(2);
        input = screenInput(
          m.device,
          cam,
          canvas,
          () => phase === "InspectPhone",
          (tap, key) => {
            press = { tap: old ? tap : { ...tap, thumb: false }, key, t: 0 };
            change("TouchPhone");
          },
        );
        mark("tools");
        button.dataset.available = "true";
        const task = pending;
        pending = undefined;
        if (task && enabled()) {
          notice.textContent = "";
          if ("item" in task) toggle(task.item);
          else life?.begin(task.id);
        }
      })
      .catch(() => {
        pending = undefined;
        if (!signal.signal.aborted) tell("随身物品未能载入，请再试一次");
      })
      .finally(() => (loading = false));
  }
  // 只保留最后一次明确请求。模型完成后再按当前姿势、距离和占用状态验证。
  function enqueue(task: NonNullable<typeof pending>) {
    if (!pool) return;
    pending = task;
    tell("正在准备随身物品…");
    prepare(pool);
  }
  function show(root: T.Group, on: boolean) {
    root.visible = on;
    if (on && !root.parent) cam.add(root);
    if (!on) root.removeFromParent();
  }
  function change(next: Phase) {
    const before = actions[phase];
    phase = next;
    if (phase !== "InspectPhone") input?.clear();
    if (phase !== "TouchPhone") pendingTap = undefined;
    // 点按尚未提交时收到取消，手指沿原路离开，禁止补发命令。
    if (phase === "Idle" || phase === "InspectPhone") press = undefined;
    else if (press && lowering() && press.t < 0.5) press.t = 1 - press.t;
    const up = active() && !lowering();
    for (const [name, btn] of [
      ["watch", button],
      ["phone", mobile],
    ] as const) {
      const open = up && item === name;
      btn.setAttribute("aria-pressed", String(open));
      btn.title =
        name === "watch"
          ? open
            ? "放下手臂 · T"
            : "查看腕表 · T"
          : open
            ? "收起手机 · B"
            : "查看手机 · B";
      btn.setAttribute("aria-label", btn.title);
    }
    player.suspend(active());
    if (phase === "Idle" && !old) full?.restoreView();
    if (old) {
      const model = old;
      // 持竿时左手也有自然下垂的姿势。看表前把同一只手交回相机空间。
      if (active() && item === "watch" && model.arm.root.parent !== cam) {
        model.arm.root.removeFromParent();
        model.arm.root.position.setScalar(0);
        model.arm.root.quaternion.identity();
      }
      show(
        model.arm.root,
        active() && (item === "watch" || (!!press && !press.tap.thumb)),
      );
      if (!reserve?.("phone"))
        show(model.grip.held, active() && item === "phone");
    }
    const action = actions[phase];
    if (before)
      walk.use.notify(
        { id: item },
        before,
        !action || (phase === "RaisePhone" && before === actions.ReachPhone)
          ? "complete"
          : "cancel",
      );
    if (action) walk.use.notify({ id: item }, action, "start");
  }
  function raise() {
    change(
      item === "watch"
        ? "RaiseWatch"
        : progress < 0.13
          ? "ReachPhone"
          : "RaisePhone",
    );
  }
  function start(next: Item) {
    if (player.free || walk.busy || walk.use.busy)
      return tell("请先结束当前操作");
    if (Math.abs(cam.rotation.x) > 0.58) return tell("请先平视前方");
    if (
      !(full && !old && walk.seated) &&
      walk.use.picker?.blocked(walk.seated, next === "phone")
    )
      return tell("请退开一步，给手臂留些空间");
    notice.textContent = "";
    if (!old) full?.saveView();
    returning = 0;
    item = next;
    if (item === "phone") player.unlock();
    raise();
  }
  function toggle(next: Item = "watch") {
    if (!enabled()) return;
    if (reserve?.(next))
      return tell(
        next === "phone" ? "右手正握竿，请先放回竿架" : "请等双手空闲",
      );
    if (!model) return enqueue({ item: next });
    if (life?.active())
      return life.cancel(false, () => {
        if (enabled()) start(next);
      });
    if (!active()) return start(next);
    // 切换只排队一件物品，当前手臂完全退到画外后再做空间检测。
    if (next !== item) {
      queued = queued === next ? undefined : next;
    } else {
      queued = undefined;
      if (lowering())
        return progress === 1
          ? change(item === "phone" ? "InspectPhone" : "InspectWatch")
          : raise();
    }
    if (!lowering())
      change(
        progress < 1
          ? "Cancel"
          : item === "watch"
            ? "LowerWatch"
            : "LowerPhone",
      );
  }
  function cancel(immediate = false) {
    if (pending) notice.textContent = "";
    pending = undefined;
    queued = undefined;
    if (life?.active()) return life.cancel(immediate);
    if (!active()) return;
    if (phase !== "Cancel") change("Cancel");
    if (immediate) {
      progress = 0;
      change("Idle");
    }
  }
  for (const btn of [button, mobile])
    btn.addEventListener(
      "click",
      () => {
        btn.blur();
        toggle(btn === button ? "watch" : "phone");
      },
      { signal: signal.signal },
    );
  window.addEventListener("blur", () => cancel(!!life?.active()), {
    signal: signal.signal,
  });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) cancel(true);
    },
    { signal: signal.signal },
  );
  let pendingTap: string | undefined;
  // 中途切换方向时逐渐过渡到回落弧线。
  let returning = 0;
  function tick(dt: number, night: boolean) {
    full?.advance(dt, night);
    life?.tick(dt);
    if (!model || phase === "Idle") return;
    const startTime = performance.now();
    const { piece, device } = model;
    returning =
      item === "watch"
        ? Math.max(
            0,
            Math.min(1, returning + ((lowering() ? 1 : -1) * dt) / 0.17),
          )
        : 0;
    if (lowering()) {
      progress = Math.max(
        0,
        progress - dt / (phase === "Cancel" ? 0.52 : seconds.lower),
      );
      if (progress === 0) {
        const next = queued;
        queued = undefined;
        change("Idle");
        if (next && enabled()) start(next);
        if (!active()) return;
      }
    } else if (progress < 1) {
      progress = Math.min(1, progress + dt / seconds[item]);
      if (phase === "ReachPhone" && progress >= 0.13) change("RaisePhone");
      if (progress === 1)
        change(item === "watch" ? "InspectWatch" : "InspectPhone");
    }
    time += dt;
    const breath = 0.75 * Math.sin(time * 1.68) * progress;
    if (item === "watch") old?.arm.pose(8, progress, breath);
    else {
      if (press) {
        const t =
          press.t + dt / (press.tap.thumb ? 0.34 : full ? seconds.tap : 0.54);
        // 即使帧率很低也保留一帧接触姿态。只在首次触屏时执行一次命令。
        if (phase === "TouchPhone" && press.t < 0.5 && t >= 0.5) {
          press.t = 0.5;
          if (old) device.ui.app.run(press.key);
          else pendingTap = press.key;
        } else if (t >= 1) {
          if (phase === "TouchPhone") change("InspectPhone");
          else {
            press = undefined;
            if (old) show(old.arm.root, false);
          }
        } else press.t = t;
      }
      old?.grip.pose(progress, press?.tap, press?.t, breath);
      device.update(night);
    }
    if (old?.arm.root.visible) {
      piece.clock.sync();
      piece.night(night);
    }
    frames++;
    cpu += performance.now() - startTime;
  }
  const postureOrigin = new T.Vector3();
  // 同一帧内先让生活、手机和钓具完成各自的 IK，再统一采样一次。外部观察镜头最后才接管相机。
  const offset = new T.Vector3();
  function dress(scene: T.Scene, bodyYaw?: number, eye = cam.position, dt = 0) {
    if (!model) return;
    if (full && !old) {
      if (!life?.active())
        full.update(
          dt,
          phase === "Idle" ? undefined : item,
          progress,
          press,
          returning,
        );
      full.clip();
      if (pendingTap && press?.t === 0.5) {
        if (full.touchError() < 0.006) model.device.ui.app.run(pendingTap);
        pendingTap = undefined;
      }
      return;
    }
    if (!old) return;
    const { arm, grip, body } = old;
    const left = arm.root.visible && !!arm.root.parent;
    const right = grip.held.visible && !!grip.held.parent;
    if (!left && !right) {
      body.root.removeFromParent();
      return;
    }
    if (!body.root.parent) scene.add(body.root);
    const lifePose = life?.active() ? life.m.body : undefined;
    const origin = lifePose ? postureOrigin.copy(lifePose.chest) : eye;
    if (lifePose) postureOrigin.y += 0.19;
    const yaw =
      bodyYaw ??
      (lifePose
        ? 2 * Math.atan2(lifePose.yaw.y, lifePose.yaw.w)
        : cam.rotation.y);
    if (bodyYaw !== undefined && eye !== cam.position)
      cam.position.add(gazeOffset(offset, cam.rotation.y, bodyYaw));
    body.update(origin, yaw, left, right);
    body.viewEye.copy(cam.position);
  }
  return {
    dress,
    legacy: () => old,
    returnRod,
    prepareRod,
    get avatar() {
      return full;
    },
    tell,
    reserve(cb: typeof reserve) {
      reserve = cb;
    },
    bind(p: Props, cb: () => void) {
      props = p;
      refresh = cb;
    },
    get life() {
      return life;
    },
    prepare,
    get paperMaps() {
      return props?.paper.maps ?? [];
    },
    tick,
    toggle,
    cancel,
    active,
    state: () => ({
      phase: life?.active() ? life.state().phase : phase,
      occupied: {
        left: old
          ? old.arm.root.visible
          : !!full && active() && (item === "watch" || !!press),
        right: old
          ? old.grip.held.visible
          : !!full && (!!life?.active() || (active() && item === "phone")),
      },
      world: life?.active() ? life.state().id : undefined,
      progress,
      item,
      queued,
      tap: press?.tap,
      contact: press?.t,
      canMove: !active(),
      canLook: !active(),
      attached: old
        ? old.piece.root.parent === old.arm.socket &&
          old.device.root.parent === old.grip.socket
        : !!model?.device.root.parent && !!model?.piece.root.parent,
      frames,
      cpu,
      ikTime:
        (old?.arm.stats().ikTime ?? 0) + (old?.grip.hand.stats().ikTime ?? 0),
      solves:
        (old?.arm.stats().solves ?? 0) + (old?.grip.hand.stats().solves ?? 0),
    }),
    inspect: () => old ?? model,
    dispose() {
      cancel(true);
      walk.use.setLife(undefined);
      life?.dispose();
      props?.paper.dispose();
      props?.drink.dispose();
      signal.abort();
      button.hidden = mobile.hidden = true;
      delete button.dataset.available;
      input?.dispose();
      clearTimeout(timer);
      if (model) release(model);
      model = undefined;
      life = undefined;
      pool = undefined;
      pending = undefined;
      cam.layers.disable(2);
    },
  };
}
