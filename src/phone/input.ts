import type * as T from "three";
import type { Phone } from "./model";
import { touch, type Tap } from "./hold";

export function screenInput(
  device: Phone,
  cam: T.Camera,
  canvas: HTMLCanvasElement,
  enabled: () => boolean,
  submit: (tap: Tap, key: string) => void,
  debug = false,
) {
  const abort = new AbortController(),
    opts = { signal: abort.signal };
  let down: ReturnType<typeof device.pick>,
    drag = false,
    id = -1,
    last = 0;
  const pick = (e: PointerEvent | WheelEvent) =>
    device.pick(cam, canvas, e.clientX, e.clientY);
  function clear() {
    down = undefined;
    id = -1;
    canvas.classList.remove("phone-hit");
  }
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (!enabled() || !e.isPrimary || e.button !== 0) return;
      const hit = pick(e);
      if (!hit) return;
      down = hit;
      id = e.pointerId;
      drag = false;
      last = hit.y;
      if (e.isTrusted) canvas.setPointerCapture(id);
      if (debug) device.ui.mark(hit.x, hit.y);
    },
    opts,
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!enabled()) return;
      const hit = pick(e);
      canvas.classList.toggle("phone-hit", !!hit?.key);
      if (!down || e.pointerId !== id) return;
      if (!hit) {
        drag = true;
        return;
      }
      if (Math.hypot(hit.y - down.y, hit.x - down.x) > 9) drag = true;
      if (drag) {
        device.ui.app.scroll(last - hit.y);
        last = hit.y;
      }
    },
    opts,
  );
  canvas.addEventListener(
    "pointerup",
    (e) => {
      if (!down || e.pointerId !== id) return;
      const hit = enabled() && pick(e);
      if (
        !drag &&
        hit &&
        hit.key &&
        hit.key === down.key &&
        Math.hypot(hit.x - down.x, hit.y - down.y) < 10
      )
        submit(touch(hit.x, hit.y), hit.key);
      clear();
    },
    opts,
  );
  canvas.addEventListener("pointercancel", clear, opts);
  canvas.addEventListener("lostpointercapture", clear, opts);
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (enabled() && pick(e)) {
        device.ui.app.scroll(e.deltaY * (e.deltaMode === 1 ? 19 : 1));
        e.preventDefault();
      }
    },
    { ...opts, passive: false },
  );
  return {
    clear,
    dispose() {
      clear();
      abort.abort();
    },
  };
}
