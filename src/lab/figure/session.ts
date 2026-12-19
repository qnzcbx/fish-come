import * as T from "three";
import { center, occupiedZ, seatedViewZ } from "../../plan";
import { avatar } from "../../characters/game/avatar";
import { seconds as s, release } from "../../characters/game/timing";
import { watch } from "../../hands/watch";
import { phone } from "../../phone/model";
import { posture } from "../../life/posture";
import { leafMotion } from "../../life/leaf";
import { pages } from "../../life/paper";
import { journal } from "../../objects/journal";
import { desk } from "../../world/cabin";
import { palette } from "../../rendering/palette";
import { Assets } from "../../startup/resources";
import { disposeTree } from "../../character-core/assets";
import { targets, offset, rodLocal } from "../../characters/angler/contacts";
import { up } from "../../character-core/rig";
import type { controller } from "../../player";

export const actions = {
  idle: "自然站立",
  relax: "坐姿放松",
  reach: "双臂前伸",
  abduct: "上臂外展",
  standWatch: "站立看表",
  seatWatch: "坐姿看表",
  rodWatch: "持竿看表",
  standPhone: "站立取机",
  seatPhone: "坐姿取机",
  standTap: "站立触屏",
  seatTap: "坐姿触屏",
  lower: "收起手机",
  read: "自然阅读",
  next: "正向翻页",
  prev: "反向翻页",
  pinch: "捏起页角",
  cross: "越过书脊",
  drop: "松手复位",
};
export type Action = keyof typeof actions;
const clamp = T.MathUtils.clamp;
// 仅安排时间和起始条件，所有接触、衣服形变和镜头均走游戏适配层。
export async function rehearsal(
  scene: T.Scene,
  r: T.WebGLRenderer,
  role: "balanced" | "tall",
  mode: Action,
  clay: boolean,
  assets: Assets,
) {
  const basic =
    mode === "idle" ||
    mode === "relax" ||
    mode === "reach" ||
    mode === "abduct";
  const seated = basic ? mode === "relax" : !mode.startsWith("stand"),
    watching = mode.endsWith("Watch"),
    tap = mode.endsWith("Tap"),
    mobile = tap || mode.endsWith("Phone") || mode === "lower",
    book = !basic && !watching && !mobile;
  const kind = mode === "prev" ? "prev" : "next",
    from = kind === "prev" ? 1 : 0;
  const piece = watch(),
    device = mobile ? phone(piece.clock.now, () => {}) : undefined;
  let stamp = 0;
  piece.clock.setSource(
    () => new Date(2026, 5, 17, 10, 8, 31).getTime() + stamp * 1000,
  );
  const eye = new T.PerspectiveCamera(49, 16 / 9, 0.012, 300);
  eye.layers.enable(2);
  const walk = {
    p: { x: seated ? center : 2.59, z: seated ? seatedViewZ : 2.84 },
    speed: 0,
    seated,
    support: { sitting: +seated, route: 0, eye: 0, bank: false },
  };
  const room = new T.Group();
  scene.add(room);
  async function table() {
    const k = await palette(assets);
    desk(room, k);
    const binding = journal(room, k),
      paper = pages(binding);
    const leaf = leafMotion(paper, binding.book);
    paper.rest(from);
    return { binding, paper, leaf };
  }
  const setup = book ? await table() : undefined;
  if (seated && !book) {
    const seat = new T.MeshStandardMaterial({
      color: 0x976444,
      roughness: 0.76,
    });
    const stool = new T.Group();
    stool.position.set(center, 0, occupiedZ);
    room.add(stool);
    const top = new T.Mesh(
      new T.CylinderGeometry(0.21, 0.205, 0.043, 48),
      seat,
    );
    top.position.y = 0.4285;
    stool.add(top);
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        const leg = new T.Mesh(
          new T.CylinderGeometry(0.022, 0.016, 0.42, 12),
          seat,
        );
        leg.position.set(0.128 * x, 0.21, 0.128 * z);
        leg.rotation.set(-z * 0.096, 0, x * 0.096);
        stool.add(leg);
      }
  }
  const reset = () => eye.rotation.set(seated ? -0.241 : -0.18, 0, 0, "YXZ");
  reset();
  const A = await avatar(
    role,
    scene,
    r,
    eye,
    { walk } as unknown as ReturnType<typeof controller>,
    { piece, device, fullMesh: true },
    assets.signal,
  );
  const a = A.actor;
  if (clay) a.setOutfit("clay");
  A.group.traverse((o) => {
    if (o instanceof T.Mesh) o.castShadow = true;
  });
  A.saveView();
  const body = posture();
  if (setup)
    body.begin(kind, eye.position, eye.quaternion, true, setup.binding.book);
  async function rod() {
    const [{ gear }, { Tackle, pole }] = await Promise.all([
      import("../../rod/model"),
      import("../../rod/physics"),
    ]);
    const tackle = new Tackle(),
      model = gear(scene, tackle);
    A.group.add(model.root);
    model.rigging.air.visible = false;
    a.setContactTarget("R", targets(9, 1).R);
    return {
      update() {
        const hand = a.state.limbs.R;
        const axis = tackle.axis.copy(rodLocal(9)).applyQuaternion(hand.q);
        tackle.side.copy(up).cross(axis).normalize();
        tackle.base
          .copy(hand.hand)
          .add(offset(9).applyQuaternion(hand.q))
          .addScaledVector(axis, -pole.grip);
        tackle.extension = 1;
        tackle.reset();
        tackle.step(1 / 120);
        model.update(0, 1, 0);
      },
      dispose() {
        model.rigging.dispose();
        disposeTree(model.root);
      },
    };
  }
  const fishing = mode === "rodWatch" ? await rod() : undefined;
  const lift = watching ? s.watch : s.phone;
  const end = lift + 0.85 + (tap ? s.tap : 0);
  const releaseTime =
    s.approach +
    s.turn * (0.5 - Math.sin(Math.asin(1 - 2 * release[kind]) / 3));
  const duration = basic
    ? 6
    : book
      ? s.approach + s.turn + s.withdraw + 0.67
      : end + s.lower + 0.22;
  const keys: [number, string][] = basic
    ? [
        [0, actions[mode]],
        [2, "过渡"],
        [3, "中段"],
        [5, "回程"],
      ]
    : book
      ? mode === "read"
        ? [
            [0, "准备"],
            [0.6, "前倾"],
            [1, "阅读"],
            [duration - 0.65, "离桌"],
          ]
        : [
            [0, "准备"],
            [0.35, "前倾"],
            [0.72, "接近页角"],
            [s.approach, "食指贴纸"],
            [s.approach + 0.17, "对掌夹持"],
            [s.approach + 0.49, "抬页"],
            [releaseTime, "放手跟随"],
            [s.approach + s.turn, "回到书侧"],
            [s.approach + s.turn + s.withdraw, "自然阅读"],
          ]
      : [
          [0, "准备"],
          [0.12, "启动"],
          [lift * 0.49, watching ? "屈肘" : "取出"],
          [lift * 0.8, watching ? "转腕" : "调整握姿"],
          [lift, "阅读"],
        ];
  if (!book && !basic) {
    if (tap)
      keys.push(
        [lift + 0.31, "食指接近"],
        [lift + 0.31 + s.tap * 0.5, "指腹接触"],
        [lift + 0.31 + s.tap * 0.6, "撤手"],
      );
    keys.push([end, "放下"], [end + s.lower, "复位"]);
  }
  const start = basic
    ? 0
    : mode === "read"
      ? 1.45
      : mode === "pinch"
        ? s.approach + 0.17
        : mode === "cross"
          ? s.approach + 0.64
          : mode === "drop"
            ? releaseTime + 0.14
            : mode === "lower"
              ? end
              : book
                ? s.approach + 0.46
                : tap
                  ? lift + 0.31 + s.tap * 0.5
                  : lift + 0.13;
  function sample(time: number, x = 251, y = 482) {
    stamp = time;
    reset();
    A.sampleTime(time);
    // 同一副穿鞋骨架采样后再换材质，白模对照不改变坐高和腿部解算。
    if (a.outfit !== "clothed") a.setOutfit("clothed");
    if (basic) {
      A.update(0);
      a.sample({ clip: mode }, time);
      A.outfit();
      eye.position.copy(a.eye());
    } else if (setup) {
      const { paper, leaf } = setup;
      const u = (time - s.approach) / s.turn;
      const done = u >= 1;
      const t =
        u < 0
          ? time / s.approach
          : done
            ? clamp(1 - (time - s.approach - s.turn) / s.withdraw, 0, 1)
            : 1 + u;
      const rest = mode === "read";
      if (rest || u <= 0 || done)
        paper.rest(from + (done && !rest ? (from ? -1 : 1) : 0));
      const g = leaf.sample(kind, rest || done ? 0 : t, from);
      const progress = rest
        ? clamp(Math.min(time / 0.9, (duration - time) / 0.65), 0, 1)
        : t;
      A.reach(
        kind,
        g.point,
        g.turn,
        Math.min(progress, 1),
        done ? 1 : g.free,
        body,
        progress,
        rest || done,
        done && !rest,
      );
      eye.position.copy(body.eye);
      eye.quaternion.copy(body.rotation);
    } else {
      const k = clamp(Math.min(time / lift, 1 - (time - end) / s.lower), 0, 1);
      const f = (time - lift - 0.31) / s.tap;
      const press =
        tap && f >= 0 && f <= 1
          ? { tap: { x, y, thumb: false }, t: f }
          : undefined;
      A.update(
        0,
        watching ? "watch" : "phone",
        k,
        press,
        clamp((time - end) / 0.17, 0, 1),
      );
      device?.update(false);
      fishing?.update();
    }
    if (clay) a.setOutfit("clay");
    eye.updateMatrixWorld();
    return keys.reduce((v, k) => (time >= k[0] ? k[1] : v), keys[0][1]);
  }
  return {
    A,
    a,
    eye,
    walk,
    piece,
    device,
    setup,
    mode,
    kind,
    start,
    keys,
    duration,
    sample,
    room,
    releaseTime,
    dispose() {
      fishing?.dispose();
      setup?.paper.dispose();
      A.dispose();
      disposeTree(piece.root);
      if (device) disposeTree(device.root);
      disposeTree(room);
      assets.dispose();
    },
  };
}
