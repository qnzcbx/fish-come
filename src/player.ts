import * as T from "three";
import { walker } from "./walk/walker";
import type { Kind } from "./walk/interactions";
import { views } from "./plan";
export function controller(
  cam: T.PerspectiveCamera,
  el: HTMLCanvasElement,
  key: (code: string) => void,
  apply: (kind: Kind, value: number, done: boolean) => void,
  hint: HTMLButtonElement,
  block: boolean,
) {
  const keys = new Set<string>(),
    abort = new AbortController(),
    options = { signal: abort.signal };
  const vector = new T.Vector3(),
    saved = new T.Vector3(),
    rotation = new T.Quaternion();
  const walk = walker(cam, apply, hint);
  let savedFov = 51,
    axisX = 0,
    axisZ = 0;
  const save = () => {
    saved.copy(cam.position);
    rotation.copy(cam.quaternion);
    savedFov = cam.fov;
  };
  const locked = () => document.pointerLockElement === el;
  const unlock = () => {
    if (locked()) document.exitPointerLock();
  };
  hint.addEventListener(
    "click",
    () => {
      if (!free && !block) walk.act();
      hint.blur();
    },
    options,
  );
  el.addEventListener(
    "dblclick",
    () => {
      if (!locked()) el.requestPointerLock?.()?.catch(() => {});
    },
    options,
  );
  let free = false,
    pointer = -1,
    x = 0,
    y = 0;
  cam.rotation.order = "YXZ";
  el.addEventListener(
    "pointerdown",
    (e) => {
      if (pointer !== -1 || locked()) return;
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
      if ((!locked() && e.pointerId !== pointer) || walk.busy) return;
      const scale = (cam.fov * Math.PI) / 180 / el.clientHeight;
      cam.rotation.y -= (locked() ? e.movementX : e.clientX - x) * scale;
      cam.rotation.x = T.MathUtils.clamp(
        cam.rotation.x - (locked() ? e.movementY : e.clientY - y) * scale,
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
        if (e.code === "KeyE" && !free && !block) walk.act();
        if (e.code === "KeyM") {
          if (locked()) unlock();
          else el.requestPointerLock?.()?.catch(() => {});
        }
        if (e.code === "KeyH") unlock();
        key(e.code);
      }
    },
    options,
  );
  window.addEventListener("keyup", (e) => keys.delete(e.code), options);
  window.addEventListener(
    "blur",
    () => {
      keys.clear();
      axisX = axisZ = 0;
    },
    options,
  );
  return {
    walk,
    axes(x: number, z: number) {
      axisX = x;
      axisZ = z;
    },
    get free() {
      return free;
    },
    toggle() {
      if (walk.busy) return;
      if (!free) save();
      else {
        cam.position.copy(saved);
        cam.quaternion.copy(rotation);
        cam.fov = savedFov;
        cam.updateProjectionMatrix();
      }
      free = !free;
    },
    preset(i: number) {
      const [x, y, z, a, b, c, f] = views[i];
      if (!i) walk.reset();
      else if (!free) {
        if (walk.busy) return;
        save();
      }
      free = i !== 0;
      cam.position.set(x, y, z);
      cam.lookAt(a, b, c);
      cam.fov = f;
      cam.updateProjectionMatrix();
    },
    tick(dt: number) {
      const axis = (a: string, b: string) =>
        Number(keys.has(a)) - Number(keys.has(b));
      walk.tick(
        dt,
        axis("KeyD", "KeyA") + axisX,
        axis("KeyS", "KeyW") + axisZ,
        free || block,
      );
      if (!free || !keys.size) return;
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
      unlock();
      abort.abort();
    },
  };
}
