import { gestures } from "./walk/gesture";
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
      if (!free && !block && !suspended) walk.act();
      hint.blur();
    },
    options,
  );
  let free = false,
    suspended = false;
  cam.rotation.order = "YXZ";
  const gesture = gestures(
    el,
    cam,
    walk,
    () => !free && !block && !suspended,
    abort.signal,
    () => suspended,
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        keys.add(e.code);
        if (e.code === "KeyE" && !free && !block && !suspended) {
          gesture.cancelClick();
          walk.act();
        }
        if (
          e.code === "KeyQ" &&
          !free &&
          !suspended &&
          !block &&
          walk.seat === "FishingBench"
        )
          walk.act(undefined, true);
        if (e.code === "KeyM" && !suspended) gesture.lock();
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
    unlock,
    suspend(value: boolean) {
      suspended = value;
      gesture.clear();
      if (value) walk.stop();
    },
    axes(x: number, z: number) {
      axisX = x;
      axisZ = z;
    },
    get free() {
      return free;
    },
    toggle() {
      gesture.clear();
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
      gesture.clear();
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
      gesture.update();
      const aimed = walk.tick(
        dt,
        axis("KeyD", "KeyA") + axisX,
        axis("KeyS", "KeyW") + axisZ,
        free || block || suspended,
      );
      el.classList.toggle("aimed", !!aimed);
      el.classList.toggle("locked", locked() && !free && !block && !suspended);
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
