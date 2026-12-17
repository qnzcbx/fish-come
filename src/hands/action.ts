import * as T from "three";
import { createArm } from "./rig";
import { watch } from "./watch";
import { sleeve } from "./sleeve";
import type { controller } from "../player";

type Phase = "Idle" | "RaiseWatch" | "InspectWatch" | "LowerWatch" | "Cancel";
export function watchAction(
  cam: T.PerspectiveCamera,
  player: ReturnType<typeof controller>,
  button: HTMLButtonElement,
  notice: HTMLElement,
  enabled: () => boolean,
) {
  const { walk } = player;
  const target = { id: "watch" };
  let phase: Phase = "Idle",
    progress = 0,
    time = 0,
    frames = 0,
    cpu = 0,
    timer = 0;
  const armTime = 0.86,
    returnTime = 0.72;
  const active = () => phase !== "Idle";
  const signal = new AbortController();
  function tell(s: string) {
    notice.textContent = s;
    clearTimeout(timer);
    timer = window.setTimeout(() => (notice.textContent = ""), 1800);
  }
  async function load() {
    const arm = await createArm();
    sleeve(arm);
    const piece = watch();
    arm.socket.add(piece.root);
    // 与主场景共用深度与光源。独立可见层避免手臂进入环境探针和水面相机。
    arm.root.traverse((o) => o.layers.set(2));
    arm.root.visible = false;
    return { arm, piece };
  }
  let model: Awaited<ReturnType<typeof load>> | undefined;
  function release(m: Awaited<ReturnType<typeof load>>) {
    m.arm.skeleton.dispose();
    m.arm.root.removeFromParent();
    const materials = new Set<T.Material>(),
      textures = new Set<T.Texture>();
    m.arm.root.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        materials.add(o.material);
      }
    });
    for (const m of materials) {
      for (const t of Object.values(m))
        if (t instanceof T.Texture) textures.add(t);
      m.dispose();
    }
    textures.forEach((t) => t.dispose());
  }
  function prepare() {
    load()
      .then((m) => {
        if (signal.signal.aborted) {
          release(m);
          return;
        }
        model = m;
        cam.layers.enable(2);
        button.hidden = false;
      })
      .catch((e) => {
        console.error(e);
        tell("腕表载入失败");
      });
  }
  const label = (s: Phase) =>
    s === "RaiseWatch" ? "抬腕" : s === "Cancel" ? "取消查看" : "放下手臂";
  function change(next: Phase) {
    const before = phase;
    phase = next;
    const up = phase === "RaiseWatch" || phase === "InspectWatch";
    button.setAttribute("aria-pressed", String(up));
    button.title = up ? "放下手臂 · T" : "查看腕表 · T";
    button.setAttribute("aria-label", button.title);
    player.suspend(active());
    if (
      before === "LowerWatch" ||
      before === "RaiseWatch" ||
      before === "Cancel"
    )
      walk.use.notify(
        target,
        label(before),
        next === "Idle" || next === "InspectWatch" ? "complete" : "cancel",
      );
    if (active() && phase !== "InspectWatch")
      walk.use.notify(target, label(phase), "start");
    if (model) {
      const root = model.arm.root;
      root.visible = active();
      if (active() && !root.parent) cam.add(root);
      if (!active()) root.removeFromParent();
    }
  }
  function toggle() {
    if (!model || !enabled()) return;
    if (phase === "RaiseWatch") {
      change("Cancel");
      return;
    }
    if (phase === "InspectWatch") {
      change("LowerWatch");
      return;
    }
    if (phase === "Cancel" || phase === "LowerWatch") {
      change("RaiseWatch");
      return;
    }
    if (player.free || walk.busy || walk.use.busy) {
      tell("请先结束当前操作");
      return;
    }
    if (Math.abs(cam.rotation.x) > 0.58) {
      tell("请先平视前方");
      return;
    }
    if (walk.use.picker?.blocked(walk.seated)) {
      tell("请退开一步，给手臂留些空间");
      return;
    }
    notice.textContent = "";
    change("RaiseWatch");
  }
  function cancel(immediate = false) {
    if (!active()) return;
    if (phase !== "Cancel") change("Cancel");
    if (immediate) {
      progress = 0;
      change("Idle");
    }
  }
  button.addEventListener(
    "click",
    () => {
      button.blur();
      toggle();
    },
    { signal: signal.signal },
  );
  window.addEventListener("blur", () => cancel(), { signal: signal.signal });
  function tick(dt: number, night: boolean) {
    if (!model || !active()) return;
    const start = performance.now();
    const { arm, piece } = model;
    if (phase === "RaiseWatch") {
      progress = Math.min(1, progress + dt / armTime);
      if (progress === 1) change("InspectWatch");
    } else if (phase !== "InspectWatch") {
      progress = Math.max(
        0,
        progress - dt / (phase === "Cancel" ? 0.52 : returnTime),
      );
      if (progress === 0) {
        change("Idle");
        return;
      }
    }
    time += dt;
    arm.pose(8, progress, 0.75 * Math.sin(time * 1.68) * progress);
    piece.clock.sync();
    piece.night(night);
    frames++;
    cpu += performance.now() - start;
  }
  return {
    prepare,
    tick,
    toggle,
    cancel,
    active,
    state: () => ({
      phase,
      progress,
      canMove: !active(),
      canLook: !active(),
      attached: !!model && model.piece.root.parent === model.arm.socket,
      frames,
      cpu,
      ...model?.arm.stats(),
    }),
    inspect: () => model,
    dispose() {
      cancel(true);
      signal.abort();
      clearTimeout(timer);
      if (model) release(model);
      cam.layers.disable(2);
    },
  };
}
