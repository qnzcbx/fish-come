import * as T from "three";
import {
  deskLayout,
  seatedViewZ,
  center,
  deskEyeZ,
  tallEyeOffset,
} from "../../plan";
import { createInstance, type Contact } from "../../character-core";
import { firstPersonCulling } from "../../character-core/frustum";
import { grip } from "../../character-core/digits";
import { palm, up, rad, frame } from "../../character-core/rig";
import { watchPose } from "./watchPose";
import { readingPose, approach } from "./reading";
import { balanced, tall, angler } from "../angler/profile";
import { objectPose } from "../angler/contacts";
import type { watch } from "../../hands/watch";
import type { Phone } from "../../phone/model";
import type { controller } from "../../player";
import type { ReachDriver } from "../../life/motion";
import { poses } from "../../life/poses";
import { locomotion, ease, wrap } from "./locomotion";
import { mobile, type Press } from "./mobile";
import balancedUrl from "../../../art/figure/runtime/balanced.glb?url";
import tallUrl from "../../../art/figure/runtime/tall.glb?url";
const V = T.Vector3,
  Q = T.Quaternion,
  M = T.MathUtils;
const shapes = {
  cup: grip(poses.cup),
  pot: grip(poses.pot),
  next: grip(poses.next),
  prev: grip(poses.prev),
  radio: grip(poses.radio),
};
type Tools = {
  piece: ReturnType<typeof watch>;
  device?: Phone;
  fullMesh?: boolean;
};
export async function avatar(
  id: "balanced" | "tall",
  scene: T.Scene,
  r: T.WebGLRenderer,
  cam: T.PerspectiveCamera,
  player: ReturnType<typeof controller>,
  tools: Tools,
  signal: AbortSignal,
) {
  const profile = id === "tall" ? tall : tools.fullMesh ? angler : balanced;
  const chair = scene.getObjectByName("chair"),
    home = chair?.position.z ?? 0;
  const actor = await createInstance(
    {
      ...profile,
      url: tools.fullMesh ? profile.url : id === "tall" ? tallUrl : balancedUrl,
      preferred: "idle",
      accessories: ["watch"],
    },
    signal,
  );
  try {
    const { piece, device } = tools,
      { walk } = player;
    const group = new T.Group(),
      band = new T.Group();
    group.name = "playerBody";
    band.name = "watchSocket";
    const phone = device && mobile(actor, device);
    group.add(actor.root, band);
    const gait = locomotion(actor, group, walk);
    let time = 0,
      night = false,
      paused = false,
      dt = 0;
    const saved = new Q(),
      view = new T.Euler(0, 0, 0, "YXZ"),
      orbit = new V(),
      aim = new V(),
      rot = new Q();
    const eyeOffset = id === "tall" ? tallEyeOffset : 0;
    const wrist = actor.bones.HandR;
    function mount() {
      phone?.mount();
      band.add(piece.root);
      piece.root.position.setScalar(0);
      piece.root.quaternion.identity();
      piece.root.scale.set(0.001, 0.0011, 0.00112);
      group.traverse((o) => {
        o.layers.set(2);
        o.castShadow = false;
      });
      actor.setVisibility(true, true);
      group.visible = true;
      paused = false;
      gait.reset();
    }
    function outfit() {
      band.quaternion.copy(actor.rig.delta.Roll3L).multiply(palm);
      // 表底距表带中心 23.3 毫米，按旋前、旋后时的腕背最高点留量。
      band.position
        .set(-0.042, 0, -0.0025)
        .applyQuaternion(band.quaternion)
        .add(actor.state.limbs.L.hand);
      piece.clock.sync();
      piece.night(night);
      band.updateMatrixWorld(true);
    }
    // 步态产生的高频垂直位移不传到镜头。观察时以颈部为支点向前探出。
    function camera(
      s: ReturnType<typeof gait.step>,
      yaw: number,
      pitch: number,
    ) {
      const { support, desk } = s;
      const sitting = support.sit;
      const neck = actor.rig.pos("Neck");
      orbit
        .set(0, 0.098, 0.138)
        .applyAxisAngle(new V(1, 0, 0), M.clamp(-pitch * 0.48, -0.52, 0.67));
      orbit.applyAxisAngle(up, wrap(yaw - s.facing));
      orbit.add(neck);
      orbit.z += (0.096 - 0.068 * sitting) * ease(-pitch, 0.52, 1.42);
      cam.position.copy(group.localToWorld(orbit));
      cam.position.y -= support.offset.y * (1 - sitting);
      if (!walk.busy && !walk.seated)
        cam.position.y += walk.support.eye - group.position.y;
      const blend = desk
        ? sitting *
          (1 - ease(s.k, 0, 0.081)) *
          (1 - ease(-pitch, 0.245, 0.56)) *
          (1 - ease(Math.abs(wrap(yaw)), 0.22, 0.86))
        : 0;
      if (blend) {
        aim.set(1.9, 1.163 + eyeOffset, deskEyeZ);
        if (blend === 1) cam.position.copy(aim);
        else cam.position.lerp(aim, blend);
      }
    }
    let seatDistance: number = deskLayout.reading;
    // 窄屏保留桌面横向视野。宽屏预留抬页空间，方形视口保持相同的对角视角。
    let readingWeight = 0;
    function projection() {
      if (!readingWeight && cam.zoom === 1) return;
      const factor = Math.max(
        0.63,
        0.91 * Math.min(1, Math.hypot(1, cam.aspect) / Math.hypot(1, 16 / 9)),
      );
      const zoom = M.lerp(1, factor, readingWeight);
      if (cam.zoom !== zoom) {
        cam.zoom = zoom;
        cam.updateProjectionMatrix();
      }
    }
    function slide(distance: number, travel = 0) {
      if (chair) chair.position.z = home + distance;
      walk.use?.slideChair(distance);
      if (walk.seated && !walk.busy && !walk.support.bank)
        walk.p.z = seatedViewZ - travel;
    }
    function update(
      step: number,
      item?: "watch" | "phone",
      progress = 0,
      press?: Press,
      returning = 0,
    ) {
      if (paused) return;
      readingWeight = 0;
      projection();
      group.visible = !player.free;
      if (player.free) return;
      const amount = ease(progress);
      if (item) view.setFromQuaternion(saved);
      else view.copy(cam.rotation);
      const s = gait.step(step, view.y, view.x, !!item);
      const { support, turn, desk, k } = s;
      // 离座时先向后滑开坐椅，再从侧面绕出。动作结束恢复原锚点。
      slide(
        desk
          ? (deskLayout.pull + 0.18 * ease(k, 0, 0.39)) *
              (1 - ease(k, 0.58, 0.94))
          : 0,
      );
      const watch = item === "watch" ? ease(progress, 0.025, 0.96) : 0,
        phoneWeight = item === "phone" ? amount : 0;
      const angle = turn * (1 - amount);
      const eyeY =
        actor.rig.rest.Eye.y +
        0.017 -
        (actor.rig.rest.Hips.y + 0.017 - support.height - 0.089) * support.sit;
      if (device && !phoneWeight) device.root.visible = false;
      // 表盘由腕骨带起，肘部向前抬出，腕心靠近视线。表带与表壳仍跟随同一根扭转骨。
      const hands = phoneWeight
        ? phone!.pose(progress, eyeY, walk.seated, press)
        : watch
          ? {
              L: watchPose(progress, walk.seated, s.bank, returning),
            }
          : undefined;
      support.twist *= 1 - amount;
      support.twist -= watch * 3;

      const pitch = M.lerp(view.x, phoneWeight ? -0.241 : -0.37, amount);
      actor.sample(
        {
          clip: "idle",
          support,
          wrist: watch,
          hands,
          yaw: M.clamp(angle / rad, -76, 76) + watch * 3,
          pitch: M.clamp((-pitch * 0.6) / rad, -38, 51),
        },
        time,
      );
      outfit();
      camera(s, s.facing + angle, pitch);
      if (item) cam.rotation.set(pitch, s.facing + angle, 0, "YXZ");
      if (phoneWeight) {
        // 看手机时保持地平线，屏幕从下方抬进视野，镜头不追踪取机过程。
        cam.position.lerp(
          group.localToWorld(aim.copy(phone!.eye)),
          phoneWeight,
        );
      } else if (watch) {
        const eye = actor.eye();
        aim.set(0, 0, 0.032).applyMatrix4(band.matrixWorld);
        aim.y += 0.009;
        // 保留窗景与桌面，用真实眼点到舒适眼点间的距离容纳整段前臂。
        eye.copy(
          group.localToWorld(
            new V(
              0,
              eyeY - (walk.seated ? 0.071 : 0),
              walk.seated ? 0.14 : 0.128,
            ),
          ),
        );
        cam.position.lerp(eye, amount);
        rot.setFromRotationMatrix(
          new T.Matrix4().lookAt(cam.position, aim, up),
        );
        cam.quaternion.slerp(rot, amount);
      }
      cam.updateMatrixWorld();
    }
    // 生活动作传递物件位置、握姿和时间。腕部接触先于父节点切换，翻页沿原纸面采样。
    const reach: ReachDriver["reach"] = (
      kind,
      point,
      turn,
      progress,
      free,
      body,
      t,
      reading,
      done,
      continued,
    ) => {
      const orientation = view.setFromQuaternion(body.view);

      const page = kind === "next" || kind === "prev",
        power = kind === "radio";
      const weightOnSeat =
        page && walk.seated ? approach(t, reading, done, continued) : 0;
      readingWeight = weightOnSeat;
      projection();
      const travel = seatDistance * weightOnSeat;
      const s = gait.step(
        dt,
        orientation.y,
        orientation.x,
        false,
        travel,
        weightOnSeat,
      );
      const { support } = s;
      if (page && walk.seated) {
        slide(deskLayout.pull - travel, travel);
        const pose = readingPose(
          group,
          support,
          kind,
          point,
          turn,
          t,
          free,
          reading,
          done,
          weightOnSeat,
          profile.dimensions.palm,
        );
        const h = pose.body;
        actor.sample(
          {
            clip: "idle",
            support,
            hands: pose.hands,
            yaw: M.lerp(s.turn / rad, (pose.across - 0.5) * 17 * pose.load, h),
            pitch: M.lerp((-orientation.x * 0.6) / rad, 33, h),
          },
          time,
        );
        outfit();
        camera(s, orientation.y, orientation.x);
        // 固定阅读视点，手臂横跨书脊时镜头不随肩部摆动。
        const place = aim.set(
          center - 0.018,
          1.253 + eyeOffset,
          1.233 - seatDistance,
        );
        rot.setFromRotationMatrix(
          new T.Matrix4().lookAt(place, new V(center - 0.012, 0.76, 0.675), up),
        );
        body.eye.copy(cam.position).lerp(place, h);
        body.rotation.copy(body.view).slerp(rot, h);
        return group.localToWorld(pose.hands.R.at.clone());
      }
      const w = reading && done ? 1 : ease(progress);
      const lift = ease(t - 1);
      const resting = reading && !done;
      const extend = resting ? 0 : ease(progress);
      const reach =
        page && !walk.seated
          ? M.lerp(extend, w, 0.22)
          : w * (kind === "cup" ? 1 - lift : 1);
      const direction = power ? -Math.PI / 2 : 0;
      if (!walk.seated) {
        s.facing += wrap(direction - s.facing) * w;
        group.rotation.y = Math.PI + s.facing;
        group.updateMatrixWorld(true);
      }
      const target = objectPose(kind, point, turn);
      const world = target.at.clone();
      const q = group.quaternion.clone().invert();
      target.at.copy(group.worldToLocal(target.at));
      target.q.premultiply(q);
      const base = walk.seated ? 8 : 0;
      const far = kind === "pot";
      const standingPage = page && !walk.seated;
      const side = walk.seated
        ? far
          ? -0.101
          : kind === "cup"
            ? -0.022
            : page
              ? -0.005
              : 0
        : power
          ? 0
          : M.clamp(
              walk.p.x - (page ? 1.94 : far ? 2.44 : 2.24),
              -0.155,
              0.185,
            );
      const depth = walk.seated ? (far ? 47 : page ? 28 : 34) : power ? 43 : 54;
      support.lean = base + (depth - base) * reach;
      support.bank =
        (standingPage ? -19 : far && walk.seated ? 19 : page ? 2 : 7) * reach;
      support.twist = M.lerp(
        support.twist,
        standingPage ? 38 : far ? -1 : page ? 21 : 14,
        standingPage ? reach : w,
      );
      support.advance = reach;
      support.offset.x += side * reach;
      support.offset.z += (walk.seated ? (far ? 0.066 : 0.032) : 0.055) * reach;
      if (!walk.seated) support.offset.y -= 0.128 * reach;
      const weight = reading && !done ? 0 : ease(progress, 0, 0.95);
      let via: T.Quaternion | undefined;
      if (standingPage && kind === "prev") {
        // 先转到掌心向下，再捏住远侧页角，避开四元数插值的反向路径。
        via = frame(new V(0.4, -0.12, 1), new V(-0.08, -1, -0.1)).multiply(
          palm.clone().invert(),
        );
      }
      if (page && free > 0) {
        target.at.lerp(new V(-0.16, walk.seated ? 0.91 : 1.02, 0.435), free);
        target.q.slerp(
          frame(new V(0.16, -0.07, 1), new V(-0.084, -1, -0.1)).multiply(
            palm.clone().invert(),
          ),
          free,
        );
      }
      const contact: Contact = {
        ...target,
        weight,
        via,
        rollCenter: page || far ? 78 : 0,
        grip: shapes[kind],
        curl: ease(progress, 0.47, 1) * (1 - free),
        pole: new V(-1, -0.45, -0.82),
        arc: new V(
          -0.064,
          0.234,
          walk.seated ? (page ? 0.048 : -0.04) : standingPage ? 0.026 : -0.18,
        ),
      };
      if (far) contact.pole!.set(-1, 0.03, -0.41);
      if (page) contact.pole!.set(-1.22, -0.39, -0.86);
      actor.sample(
        {
          clip: "idle",
          support,
          hands: { R: contact },
          yaw: M.lerp(
            M.clamp(s.turn / rad, -75, 75),
            far ? -26 : page ? 0 : -13,
            w,
          ),
          pitch: M.lerp((-orientation.x * 0.6) / rad, page ? 37 : 23, w),
        },
        time,
      );
      outfit();
      const end = body.rotation.clone();
      camera(s, orientation.y, orientation.x);
      const eye = actor.eye();
      {
        const focus = page ? aim.set(1.91, 0.79, 0.5) : aim.copy(point);
        if (far) focus.lerp(new V(2.267, 0.85, 0.567), 0.27 * lift);
        const viewPoint = eye.clone();
        viewPoint.y += 0.035 * reach;
        if (kind === "cup") viewPoint.lerp(body.hold, lift);
        const qLook = new Q().setFromRotationMatrix(
          new T.Matrix4().lookAt(viewPoint, focus, up),
        );
        if (kind === "cup") qLook.slerp(end, lift);
        body.eye.copy(cam.position).lerp(viewPoint, w);
        body.rotation.copy(body.view).slerp(qLook, w);
      }
      return world;
    };
    mount();
    const cull = firstPersonCulling(actor.meshes);
    update(0);
    signal.throwIfAborted();
    await r.compileAsync(group, cam, scene);
    signal.throwIfAborted();
    scene.add(group);
    return {
      actor,
      outfit,
      group,
      band,
      phone,
      wrist,
      reach,
      update,
      id,
      clip() {
        if (group.visible) {
          cam.updateMatrixWorld();
          cull(cam);
        }
      },
      hold: () =>
        group.localToWorld(
          new V(-0.024, (walk.seated ? 1.214 : 1.695) + eyeOffset, 0.24),
        ),
      touchError: () => phone?.error() ?? Infinity,
      saveView() {
        saved.copy(cam.quaternion);
      },
      restoreView() {
        cam.quaternion.copy(saved);
      },
      projection,
      setSeat(cm = deskLayout.reading * 100) {
        seatDistance = M.clamp(cm / 100, 0, deskLayout.limit);
      },
      sampleTime(t: number) {
        time = t;
        dt = 0;
      },
      advance(seconds: number, dark: boolean) {
        if (!paused) {
          dt = seconds;
          time = (time + seconds) % 6;
          night = dark;
        }
      },
      pause() {
        readingWeight = 0;
        projection();
        slide(0);
        paused = true;
        group.visible = false;
      },
      resume: mount,
      dispose() {
        readingWeight = 0;
        projection();
        slide(0);
        group.removeFromParent();
        actor.dispose();
      },
    };
  } catch (error) {
    if (chair) chair.position.z = home;
    actor.dispose();
    throw error;
  }
}
