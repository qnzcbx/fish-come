import * as T from "three";
import { views } from "./plan";
export function controller(
  cam: T.PerspectiveCamera,
  el: HTMLCanvasElement,
  key: (code: string) => void,
) {
  const keys = new Set<string>(),
    abort = new AbortController(),
    options = { signal: abort.signal };
  const vector = new T.Vector3();
  let free = false,
    pointer = -1,
    x = 0,
    y = 0;
  cam.rotation.order = "YXZ";
  el.addEventListener(
    "pointerdown",
    (e) => {
      if (pointer !== -1) return;
      pointer = e.pointerId;
      x = e.clientX;
      y = e.clientY;
      el.setPointerCapture(pointer);
    },
    options,
  );
  el.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerId !== pointer) return;
      const scale = (cam.fov * Math.PI) / 180 / el.clientHeight;
      cam.rotation.y -= (e.clientX - x) * scale;
      cam.rotation.x = T.MathUtils.clamp(
        cam.rotation.x - (e.clientY - y) * scale,
        -1.53,
        1.53,
      );
      x = e.clientX;
      y = e.clientY;
    },
    options,
  );
  el.addEventListener("lostpointercapture", () => (pointer = -1), options);
  window.addEventListener(
    "keydown",
    (e) => {
      if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        keys.add(e.code);
        key(e.code);
      }
    },
    options,
  );
  window.addEventListener("keyup", (e) => keys.delete(e.code), options);
  window.addEventListener("blur", () => keys.clear(), options);
  return {
    get free() {
      return free;
    },
    toggle() {
      free = !free;
    },
    preset(i: number) {
      const [x, y, z, a, b, c, f] = views[i];
      free = i !== 0;
      cam.position.set(x, y, z);
      cam.lookAt(a, b, c);
      cam.fov = f;
      cam.updateProjectionMatrix();
    },
    tick(dt: number) {
      if (!free || !keys.size) return;
      const axis = (a: string, b: string) =>
        Number(keys.has(a)) - Number(keys.has(b));
      vector
        .set(axis("KeyD", "KeyA"), 0, axis("KeyS", "KeyW"))
        .applyQuaternion(cam.quaternion);
      vector.y += axis("KeyE", "KeyQ");
      cam.position.addScaledVector(
        vector.normalize(),
        dt * (keys.has("ShiftLeft") ? 4 : 1.26),
      );
    },
    dispose() {
      abort.abort();
    },
  };
}
