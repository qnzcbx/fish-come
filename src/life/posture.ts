import * as T from "three";
import { journalShift } from "./layout";
import type { Task } from "./motion";

const V = T.Vector3,
  Q = T.Quaternion;
const ease = (t: number) => T.MathUtils.smoothstep(t, 0, 1);
const Y = new V(0, 1, 0);
// 以入场时的座位或站位为基准。前倾、转肩和回身由阶段控制，不读取当前手腕和镜头。
export function posture() {
  const origin = new V(),
    view = new Q(),
    shoulder = new V(),
    chest = new V(),
    pole = new V(),
    relaxed = new V();
  const lean = new V(),
    ready = new V(),
    work = new V(),
    eye = new V(),
    focus = new V(),
    aim = new V(),
    offset = new V();
  const rotation = new Q(),
    close = new Q(),
    carrying = new Q(),
    yaw = new Q(),
    look = new T.Matrix4();
  const hold = new V(),
    target = new V();
  let prior = false,
    seated = true,
    radio = false,
    page = false,
    id: Task = "cup";
  function begin(
    task: Task,
    start: T.Vector3,
    orientation: T.Quaternion,
    sitting: boolean,
    body: T.Object3D,
    r1 = false,
  ) {
    prior = r1;
    id = task;
    seated = sitting;
    origin.copy(start);
    view.copy(orientation);
    radio = task === "power" || task === "volume" || task === "tune";
    page = id === "next" || id === "prev";
    yaw.setFromAxisAngle(Y, radio ? -Math.PI / 2 : 0);
    ready.set(0.213, -0.16, 0.026).applyQuaternion(yaw).add(origin);
    if (radio) {
      body.getWorldPosition(target);
      body.getWorldQuaternion(yaw);
      ready
        .copy(origin)
        .add(offset.set(0.18, -0.18, 0.025).applyQuaternion(yaw));
      const knob = task === "volume" ? -0.166 : task === "power" ? 0 : 0.166;
      lean
        .set(knob - 0.185, 0.415, 0.693)
        .applyQuaternion(yaw)
        .add(target);
      focus.set(knob, 0.106, 0.157).applyQuaternion(yaw).add(target);
      aim
        .set(knob - 0.37, 0.555, 0.61)
        .applyQuaternion(yaw)
        .add(target);
    } else if (page) {
      lean.set(id === "next" ? 2.205 : 2.014, 1.01, 1.033);
      // 阅读距离随书本平移，坐姿仅略微提肩给袖管留出空间。
      const shift = prior ? 0 : journalShift;
      lean.z += shift;
      if (!prior && seated) lean.y += 0.018;
      aim.set(1.913, 1.232, 0.98 + shift);
      focus.set(1.906, 0.824, 0.409 + shift);
    } else if (id === "pot") {
      lean.set(2.49, 0.973, 0.807);
      aim.set(2.107, 1.184, 0.789);
      focus.set(2.426, 0.886, 0.362);
    } else {
      lean.set(2.26, 0.994, 0.965);
      aim.set(2.019, 1.178, 0.933);
      focus.set(2.266, 0.831, 0.458);
    }
    if (seated && (id === "pot" || id === "cup")) {
      // 坐姿保持座位一侧的视点。向右看时略多前倾，视线沿右臂越过肩膀。
      const side = ease(offset.set(0, 0, -1).applyQuaternion(view).x / 0.52);
      if (id === "cup") {
        aim.set(1.941, 1.18, 1.041 - 0.064 * side);
        focus.set(2.148, 0.825, 0.445);
      } else {
        aim.set(2.034, 1.197, 0.891 - 0.106 * side);
        focus.set(2.355, 0.894, 0.389);
      }
    }
    if (!prior && !radio && !page) {
      // 身体从同一坐姿开始，小幅转向工作区。肩峰停在预定位置，手指独立完成最后的接近。
      const side = ease(offset.set(0, 0, -1).applyQuaternion(view).x / 0.52);
      if (id === "cup") {
        lean.set(2.194, 1.013, 1.165);
        aim.set(1.965, 1.172, 1.19 - 0.067 * side);
        focus.set(2.205, 0.816, 0.55);
      } else {
        lean.set(2.315, 1.012, 1.065);
        aim.set(2.008, 1.18, 1.094 - 0.065 * side);
        focus.set(2.324, 0.882, 0.486);
      }
    }
    if (!seated && !radio) {
      lean.y += 0.038;
      aim.x = T.MathUtils.clamp(start.x, aim.x - 0.08, aim.x + 0.076);
      aim.z = Math.min(start.z, aim.z - 0.048);
      aim.y = page ? 1.362 : 1.372;
    }
    // 远处壶柄需更深的躯干前倾。超出可达站位时不启动抓取。
    const distance = ready.distanceTo(lean);
    if (distance > (seated && !radio ? (prior ? 0.77 : 0.47) : 0.86))
      return false;
    hold.set(
      seated ? 1.976 : aim.x,
      seated ? 1.162 : 1.496,
      seated ? (prior ? 1.247 : 1.337) : Math.min(start.z, 1.26),
    );
    close.setFromRotationMatrix(look.lookAt(aim, focus, Y));
    close.slerp(view, page ? 0.13 : radio ? 0.15 : seated ? 0.19 : 0.23);
    carrying.setFromEuler(new T.Euler(-0.325, 0, 0, "YXZ"));
    if (!radio) carrying.slerp(view, 0.16);
    return true;
  }
  function update(t: number, sip: number, reading = false, done = false) {
    const k = ease(t),
      l = ease(t - 1),
      tip = ease(t - 2),
      s = ease(sip);
    const reaching = ease(t * (id === "pot" ? 1.095 : 1.045));
    shoulder.lerpVectors(ready, lean, reaching);
    if (id === "cup") {
      if (prior) work.copy(hold).add(offset.set(0.186, -0.164, 0.066));
      else work.set(hold.x + 0.2, hold.y - 0.141, hold.z + 0.078);
      shoulder.lerp(work, l);
      shoulder.z += (prior ? 0.072 : 0.028) * s;
      shoulder.y += 0.02 * s;
    } else if (id === "pot") {
      if (prior) work.set(2.314, 1.043, 0.895);
      else work.set(2.316, 1.013, 1.139);
      shoulder.lerp(work, l);
      shoulder.y += (prior ? 0.044 : 0.014) * tip;
      shoulder.z += (prior ? -0.033 : 0.018) * tip;
    } else if (page) {
      const sweep = done ? 1 : ease((t - 1) * 1.65);
      shoulder.x += (id === "next" ? -0.086 : 0.107) * sweep * k;
      shoulder.z += 0.039 * sweep * k;
    }
    chest.copy(shoulder).sub(offset.set(0.19, 0, -0.042).applyQuaternion(yaw));
    relaxed
      .copy(ready)
      .add(offset.set(0.091, -0.246, -0.205).applyQuaternion(yaw));
    pole.set(0.47, -1, 0.27);
    if (page) pole.set(prior ? 1.08 : 1.18, -1, 0.28);
    if (prior && id === "cup") pole.x += l * (0.43 + s * 0.54);
    if (prior && id === "cup") pole.y += l * 0.1;
    if (!prior && id === "cup")
      pole.set(0.45 + l * (0.54 + 0.26 * s), -1 + 0.12 * l, 0.27);
    if (!prior && id === "pot")
      pole.set(0.45 + 0.058 * l + 0.273 * tip, -1, 0.26);
    if (radio) pole.set(0.48, -1, 0.25);
    pole.applyQuaternion(yaw).normalize();
    const head = reading ? 1 : k;
    eye.lerpVectors(origin, aim, head);
    eye.z -= (prior || page || radio ? 0.064 : 0.023) * head * (1 - head) * 4;
    rotation.slerpQuaternions(view, close, head);
    if (id === "pot")
      rotation.multiply(
        closeTilt.setFromAxisAngle(axis, (prior ? 0.093 : 0.05) * tip),
      );
    if (id === "cup") {
      eye.lerp(hold, l);
      rotation.slerp(carrying, l);
      rotation.multiply(closeTilt.setFromAxisAngle(axis, -0.09 * s));
    }
  }
  const closeTilt = new Q(),
    axis = new V(1, 0, 0);
  return {
    begin,
    update,
    origin,
    view,
    shoulder,
    chest,
    relaxed,
    pole,
    eye,
    rotation,
    yaw,
    hold,
  };
}
