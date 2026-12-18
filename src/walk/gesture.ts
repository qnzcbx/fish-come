import * as T from "three";
import type { walker } from "./walker";

export function gestures(
  el: HTMLCanvasElement,
  cam: T.PerspectiveCamera,
  walk: ReturnType<typeof walker>,
  enabled: () => boolean,
  signal: AbortSignal,
  suspended: () => boolean,
) {
  const opts = { signal },
    center = new T.Vector2(),
    cursor = new T.Vector2();
  const locked = () => document.pointerLockElement === el;
  let pointer = -1,
    x = 0,
    y = 0,
    startX = 0,
    startY = 0,
    drag = false,
    timer = 0;
  let mouse = false,
    adjusting = false;
  el.addEventListener(
    "contextmenu",
    (e) => {
      if (walk.aiming) e.preventDefault();
    },
    opts,
  );
  let down: ReturnType<typeof walk.focus>;
  function clear() {
    clearTimeout(timer);
    timer = 0;
    pointer = -1;
    adjusting = false;
    down = undefined;
    walk.hover();
  }
  function lock() {
    clear();
    if (locked()) document.exitPointerLock();
    else el.requestPointerLock?.()?.catch(() => {});
  }
  function at(e: PointerEvent) {
    const rect = el.getBoundingClientRect();
    return cursor.set(
      (2 * (e.clientX - rect.left)) / rect.width - 1,
      1 - (2 * (e.clientY - rect.top)) / rect.height,
    );
  }
  function turn(dx: number, dy: number) {
    if (walk.busy || suspended()) return;
    if (adjusting && walk.adjust(dx, dy)) return;
    const scale = (cam.fov * Math.PI) / 180 / el.clientHeight;
    cam.rotation.y -= dx * scale;
    cam.rotation.x = T.MathUtils.clamp(
      cam.rotation.x - dy * scale,
      -1.53,
      1.53,
    );
  }
  el.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button === 2 && walk.aiming && enabled() && pointer === -1) {
        clear();
        adjusting = true;
        pointer = e.pointerId;
        x = startX = e.clientX;
        y = startY = e.clientY;
        if (!locked()) el.setPointerCapture(pointer);
        return;
      }
      if (suspended() || e.button !== 0 || !e.isPrimary || pointer !== -1)
        return;
      clear();
      if (locked()) {
        if (enabled()) walk.act(center);
        return;
      }
      mouse = e.pointerType === "mouse";
      pointer = e.pointerId;
      startX = x = e.clientX;
      startY = y = e.clientY;
      drag = false;
      el.setPointerCapture(pointer);
      if (enabled()) down = walk.focus(at(e));
    },
    opts,
  );
  el.addEventListener(
    "pointermove",
    (e) => {
      if (locked()) {
        turn(e.movementX, e.movementY);
        return;
      }
      if (pointer === -1) {
        if (enabled() && e.pointerType === "mouse") walk.hover(at(e));
        return;
      }
      if (e.pointerId !== pointer) return;
      if (
        !drag &&
        Math.hypot(e.clientX - startX, e.clientY - startY) <
          (e.pointerType === "touch" ? 8 : 4)
      )
        return;
      drag = true;
      turn(e.clientX - x, e.clientY - y);
      x = e.clientX;
      y = e.clientY;
    },
    opts,
  );
  el.addEventListener(
    "pointerup",
    (e) => {
      if (e.pointerId !== pointer) return;
      pointer = -1;
      if (adjusting) {
        adjusting = false;
        return;
      }
      if (drag || !enabled() || !down) return;
      const point = at(e).clone(),
        owner = down;
      if (walk.focus(point) !== owner) return;
      const commit = () => {
        timer = 0;
        if (enabled() && walk.focus(point) === owner) walk.act(point);
      };
      // 触屏、锁定模式立即响应。普通鼠标给第二次按下留出窗口，双击只锁定。
      if (e.pointerType === "mouse") {
        walk.hover(cursor);
        timer = window.setTimeout(commit, 280);
      } else commit();
    },
    opts,
  );
  el.addEventListener(
    "dblclick",
    (e) => {
      if (!suspended() && !locked() && !drag && e.button === 0 && mouse) lock();
    },
    opts,
  );
  el.addEventListener(
    "lostpointercapture",
    (e) => {
      if (e.pointerId === pointer) clear();
    },
    opts,
  );
  el.addEventListener("pointercancel", clear, opts);
  el.addEventListener(
    "pointerleave",
    () => {
      if (pointer === -1 && !locked()) walk.hover();
    },
    opts,
  );
  document.addEventListener("pointerlockchange", clear, opts);
  window.addEventListener("blur", clear, opts);
  signal.addEventListener("abort", clear, { once: true });
  return {
    clear,
    cancelClick() {
      clearTimeout(timer);
      timer = 0;
    },
    lock,
    update() {
      if (locked()) walk.hover(enabled() ? center : undefined);
    },
  };
}
