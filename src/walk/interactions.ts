import { chairHandleZ, deskLayout, footprints } from "../plan";
import { journalZ, teaSeat } from "../life/layout";
import { picking } from "./picking";
import * as T from "three";
import { clear, moving, type Body } from "./collision";
import { fishing, rack, bench } from "./site";
import type { V } from "../model";

export type Kind =
  | "chair"
  | "door"
  | "window"
  | "drawer"
  | "tackle"
  | "lamp"
  | "life"
  | "fishing";
export type Target = {
  id: string;
  kind: Kind;
  anchor: V;
  range: number;
  actions: string[];
  state: string;
};
export type Stage =
  "contact" | "grab" | "release" | "start" | "complete" | "cancel";
const make = (
  kind: Kind,
  anchor: V,
  range: number,
  actions: string[],
  id: string = kind,
): Target => ({ kind, id, anchor, range, actions, state: "closed" });
export function interactions(
  camera: T.PerspectiveCamera,
  apply: (kind: Kind, value: number, done: boolean) => void,
) {
  const chair = make("chair", [1.9, 0.823, chairHandleZ], 1.8, [
    "起身",
    "坐下",
  ]);
  const door = make("door", [1.35, 1.19, 5.03], 2.2, ["开门", "关门"]);
  const windows = [
    make("window", [0.84, 1.48, -0.2], 2.68, ["开窗", "关窗"], "left"),
    make("window", [2.96, 1.48, -0.2], 2.68, ["开窗", "关窗"], "right"),
  ];
  const lamp = make("lamp", [1.32, 1.05, 0.314], 1.85, [
    "打开台灯",
    "关闭台灯",
  ]);
  lamp.state = "open";
  const spot = make("fishing", [fishing[0], -0.44, fishing[1]], 1, []);
  const seat = make(
    "chair",
    [bench.x, bench.y + bench.height, bench.z],
    2.35,
    ["起身", "坐下"],
    "bankBench",
  );
  seat.state = "empty";
  const rod = make(
    "fishing",
    [rack.x, rack.y + 0.15, rack.z],
    1.63,
    ["拿起鱼竿", "放回鱼竿"],
    "rod",
  );
  spot.actions = ["展开鱼竿"];
  const targets = [
    chair,
    door,
    ...windows,
    lamp,
    make("drawer", [1.9, 0.64, deskLayout.drawerZ + 0.045], 1.32, [
      "拉开抽屉",
      "合上抽屉",
    ]),
    make("tackle", [1.5, 0.82, 0.36], 1.55, ["开饵盒", "合饵盒"]),
    make(
      "life",
      [teaSeat.cup.x, 0.81, teaSeat.cup.z],
      1.54,
      ["拿起茶杯"],
      "cup",
    ),
    make("life", [teaSeat.pot.x, 0.84, teaSeat.pot.z], 1.61, ["倒茶"], "pot"),
    make("life", [1.79, 0.79, journalZ], 1.54, ["向前翻"], "prev"),
    make("life", [2.02, 0.79, journalZ], 1.54, ["向后翻"], "next"),
    make("life", [5.54, 0.858, 4.043], 1.42, ["收音机开关"], "power"),
    make("life", [5.53, 0.91, 3.877], 1.42, ["调整音量"], "volume"),
    make("life", [5.53, 0.91, 4.209], 1.42, ["调整频率"], "tune"),
    spot,
    rod,
    seat,
  ];
  const values = { door: 0, drawer: 0, window: 0, tackle: 0 };
  let right = 0;
  let slide = 0;
  let parts = moving(0, 0, 0);
  function set(
    kind: keyof typeof values,
    value: number,
    done: boolean,
    side?: Target,
  ) {
    if (kind !== "window" || side !== windows[1]) values[kind] = value;
    if (kind === "window" && side !== windows[0]) right = value;
    parts = moving(values.door, values.window, values.drawer, right, slide);
    const grip = parts[1];
    door.anchor = [grip.a, 1.13, grip.b];
    for (const item of targets)
      if (item.kind === kind && (!side || kind !== "window" || item === side)) {
        item.state = done ? (value ? "open" : "closed") : "moving";
        if (kind === "drawer")
          item.anchor[2] =
            deskLayout.drawerZ + 0.045 + value * deskLayout.drawerTravel;
        if (kind === "window") {
          const win = parts[item === windows[0] ? 2 : 3];
          // 锚点按把手局部坐标随窗扇转动，遮挡另由射线检测。
          const sign = item === windows[0] ? -1 : 1;
          const angle = value * 1.44;
          item.anchor = [
            win.a - sign * (0.51 * Math.cos(angle) + 0.069 * Math.sin(angle)),
            1.66,
            win.b - 0.51 * Math.sin(angle) + 0.069 * Math.cos(angle),
          ];
        }
      }
    apply(kind, value, done);
    if (done) picker?.sync();
  }
  let picker: ReturnType<typeof picking> | undefined;
  function bind(scene: T.Scene) {
    picker = picking(scene, camera, targets);
  }
  function find(seated: boolean, p: Body, point?: T.Vector2) {
    if (job) return;
    const item = picker?.pick(point?.x, point?.y);
    if (item === seat || item === rod) return !seated ? item : undefined;
    if (item === chair && !seated && (p.z < 1.8 || p.x < 0.78 || p.x > 3.18))
      return;
    if (
      item &&
      item.kind !== "window" &&
      item.kind !== "door" &&
      (p.z < 0 || p.z > 5 || p.x < 0 || p.x > 6)
    )
      return;
    // 起身是坐姿的键盘默认动作。点空白区域或锁定后点击空处不触发。
    return item ?? (!point && seated ? chair : undefined);
  }
  const events: { id: string; action: string; stage: Stage }[] = [];
  function notify(item: Pick<Target, "id">, action: string, stage: Stage) {
    const detail = { id: item.id, action, stage };
    events.push(detail);
    if (events.length > 48) events.shift();
    window.dispatchEvent(new CustomEvent("fish:interaction", { detail }));
  }
  let job:
    | {
        target: Target;
        kind: keyof typeof values;
        start: number;
        end: number;
        t: number;
        action: string;
      }
    | undefined;
  function abort() {
    if (!job) return;
    notify(job.target, job.action, "cancel");
    job = undefined;
  }
  // 受阻时记录原先的开合方向，退开后提示和实际动作都沿该方向继续。
  function closing(item: Target) {
    return item.state === "open" || item.state === "paused-closing";
  }
  let life: ((id: string) => void) | undefined;
  function run(target: Target) {
    const kind = target.kind;
    if (kind === "chair" || kind === "fishing" || job) return;
    if (kind === "life") return life?.(target.id);
    if (kind === "lamp") {
      const action = lamp.actions[Number(closing(lamp))];
      notify(lamp, action, "start");
      apply(kind, Number(!closing(lamp)), true);
      notify(lamp, action, "complete");
      return;
    }
    const start = target === windows[1] ? right : values[kind],
      end = Number(!closing(target)),
      action = target.actions[1 - end];
    job = { target, kind, start, end, t: 0, action };
    notify(target, action, "start");
  }
  function tick(dt: number, p: Body, seated: boolean) {
    if (!job) return;
    const { kind, start, end, target, action } = job;
    job.t = Math.min(1, job.t + dt / (kind === "door" ? 0.76 : 0.48));
    const t = job.t,
      next = start + (end - start) * t * t * (3 - 2 * t);
    const change = { ...values, [kind]: next };
    if (
      !seated &&
      !clear(
        p,
        moving(
          change.door,
          target === windows[1] ? values.window : change.window,
          change.drawer,
          target === windows[1] ? next : right,
          slide,
        ),
      )
    ) {
      set(kind, target === windows[1] ? right : values[kind], true, target);
      for (const item of targets)
        if (item === target)
          item.state = end ? "paused-opening" : "paused-closing";
      abort();
      return false;
    }
    set(kind, next, t === 1, target);
    if (t === 1) {
      notify(target, action, "complete");
      job = undefined;
    }
  }
  return {
    targets,
    slideChair(z: number) {
      if (slide === z) return;
      slide = z;
      chair.anchor[2] = chairHandleZ + z;
      const block = parts.find((o) => o.id === "chair")!;
      block.b = footprints.chair[1] + z;
      block.d = footprints.chair[3] + z;
      picker?.sync("chair");
    },
    setLife(cb: typeof life) {
      life = cb;
    },
    bind,
    get picker() {
      return picker;
    },
    syncLamp(on: boolean) {
      lamp.state = on ? "open" : "closed";
    },
    events,
    values,
    chair,
    seat,
    rod,
    spot,
    lamp,
    notify,
    run,
    tick,
    find,
    closing,
    get parts() {
      return parts;
    },
    get busy() {
      return !!job;
    },
    get right() {
      return right;
    },
    // 实验室与正式操作共用实际窗扇、碰撞段、锚点和拾取缓存。
    openings(left: number, r: number, door: number) {
      abort();
      set("window", left, true, windows[0]);
      set("window", r, true, windows[1]);
      set("door", door, true);
    },
    pose(v: number) {
      abort();
      for (const kind of Object.keys(values) as (keyof typeof values)[])
        set(kind, v, true);
    },
  };
}
