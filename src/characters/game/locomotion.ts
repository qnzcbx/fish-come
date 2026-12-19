import { MathUtils as M, Vector3 as V, Group } from "three";
import { bench, floor } from "../../walk/site";
import { chairSeat, seatedRootZ } from "../../plan";
import type { walker } from "../../walk/walker";
import type { Character, Support } from "../../character-core";
import { up } from "../../character-core/rig";

export const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
export const ease = (t: number, a = 0, b = 1) => M.smoothstep(t, a, b);
const foot = () => ({ point: new V(), pitch: 0, yaw: 0, toe: 0 });
type Walk = ReturnType<typeof walker>;
// 行走器负责碰撞和输入。脚掌在支撑段记住世界落点，摆动段向下一步移动。
export function locomotion(actor: Character, group: Group, walk: Walk) {
  const support: Support = {
    sit: 1,
    height: 0,
    lean: 0,
    twist: 0,
    bank: 0,
    offset: new V(),
    pelvis: 0,
    stride: 0,
    advance: 0,
    feet: { L: foot(), R: foot() },
  };
  const last = new V(),
    velocity = new V(),
    delta = new V(),
    goal = new V();
  const plants = [1, -1].map((s) => ({
    s,
    point: new V(),
    start: new V(),
    end: new V(),
    swing: false,
    yaw: 0,
  }));
  let facing = 0,
    phase = 0,
    energy = 0,
    initialized = false,
    prevSit = 0;
  const length = actor.profile.dimensions.thigh + actor.profile.dimensions.shin;
  const height = actor.rig.rest.FootL.y + 0.022;
  function step(
    dt: number,
    yaw: number,
    pitch: number,
    active: boolean,
    travel = 0,
    slidePhase = 0,
  ) {
    const { bank, route, sitting: s, from } = walk.support,
      seat = bank ? bench : chairSeat;
    const p = group.position,
      ground = bank ? bench.y : 0;
    const x = walk.p.x,
      z = walk.p.z;
    const prevYaw = facing;
    const desk = !bank && (walk.busy || walk.seated);
    // 坐下最后一段髋部后移，双脚先在座前固定。窗前从椅侧绕行。
    const k = walk.busy ? (bank ? 1 - route : route) : s === 1 ? 0 : 1;
    if (walk.busy || walk.seated) {
      if (bank) {
        const ratio = ease(k, 0.4, 1);
        const destX = walk.seated ? bench.exit[0] : from.x,
          destZ = walk.seated ? bench.exit[1] : from.z;
        p.set(
          M.lerp(bench.x, destX, ratio),
          ground,
          M.lerp(bench.z - 0.33, destZ, ratio),
        );
        p.y = M.lerp(ground, floor(p.x, p.z), ratio);
      } else {
        p.set(
          chairSeat.x + 0.6 * ease(k, 0.26, 0.78),
          0,
          seatedRootZ - 0.3 - travel + 0.75 * ease(k, 0.65, 1),
        );
        if (!walk.seated && k === 1) p.set(x, 0, z);
      }
      p.z += s * (desk ? 0.3 : 0.33);
      facing = wrap(yaw) * ease(k, 0.4, 1);
    } else {
      p.set(x, floor(x, z), z);
      if (!initialized || p.distanceToSquared(last) > 0.5) facing = yaw;
      const diff = wrap(yaw - facing);
      const follow = walk.speed > 0.035 || active || Math.abs(diff) > 0.76;
      if (follow) facing += diff * (1 - Math.exp(-dt * (active ? 12 : 7)));
    }
    const turn = wrap(yaw - facing);
    group.rotation.y = Math.PI + facing;
    const jump = !initialized || last.distanceToSquared(p) > 0.42;
    delta.subVectors(p, last);
    delta.y = 0;
    const speed = !jump && dt > 0 ? Math.min(1.65, delta.length() / dt) : 0;
    const turning = jump ? 0 : Math.abs(wrap(facing - prevYaw));
    const seated = s > 0;
    if (dt > 0) velocity.copy(delta).divideScalar(dt).clampLength(0, 1.48);
    const move =
      seated || jump
        ? 0
        : Math.min(1, speed / 1.18 + (turning / Math.max(0.001, dt)) * 0.21);
    energy = jump || seated ? 0 : M.damp(energy, move, 13, dt);
    if (energy > 0.001) phase = (phase + dt * (0.75 + 0.62 * move)) % 1;
    const rhythm = Math.cos(phase * 2 * Math.PI);
    support.sit = s;
    support.height =
      seat.height +
      ground -
      p.y +
      M.lerp(
        bank ? -0.0009 : 0.0046,
        bank ? -0.001 : 0.0008,
        M.clamp((length - 0.884) / 0.037, 0, 1),
      );
    support.stride =
      -12 *
      rhythm *
      energy *
      Math.sign(velocity.dot(goal.set(0, 0, -1).applyAxisAngle(up, facing)));
    support.pelvis = -3.2 * energy * rhythm;
    support.twist = 3.8 * energy * rhythm + M.clamp(turn * 19, -32, 32);
    support.bank = 0;
    support.advance = 0;
    support.lean =
      8 * s +
      Math.sin(Math.PI * s) * 28 +
      ease(-pitch, 0.52, 1.5) * 5 +
      energy * 3;
    support.offset.set(
      0.013 * Math.sin(phase * 2 * Math.PI) * energy,
      -0.012 * energy,
      0,
    );
    for (const [i, plant] of plants.entries()) {
      const side = i === 0 ? "L" : "R",
        f = support.feet[side],
        sign = plant.s;
      const t = (phase + i * 0.5) % 1;
      const width = M.lerp(0.116, 0.182, s);
      // 滑椅时左右脚错开蹭地，进入和离开阅读时均收回到既有落点。
      const shuffle = travel * sign * 0.36 * (1 - slidePhase);
      const forward = s * (desk ? 0.328 : 0.355) + sign * 0.014 + shuffle;
      goal
        .set(sign * width, 0, forward)
        .applyQuaternion(group.quaternion)
        .add(p);
      const moving = energy > 0.025 && !jump && !seated;
      const swing = moving && t >= 0.5;
      const u = (t - 0.5) * 2;
      if (!moving || prevSit > 0) {
        plant.point.copy(goal);
        plant.yaw = facing;
      } else if (swing) {
        if (!plant.swing) plant.start.copy(plant.point);
        plant.end.copy(goal).addScaledVector(velocity, (1 - u) * 0.36 + 0.155);
        plant.point.lerpVectors(plant.start, plant.end, ease(u));
        plant.yaw += wrap(facing - plant.yaw) * ease(u);
      } else if (speed < 0.12 && turning < 0.002)
        plant.point.lerp(goal, ease(1 - energy));
      plant.swing = swing;
      const lift = swing ? Math.sin(u * Math.PI) * energy : 0;
      f.pitch = lift * 18 * Math.cos(u * Math.PI);
      f.toe = Math.min(0, f.pitch);
      f.yaw = sign * (6 + 7 * s) + M.radToDeg(wrap(plant.yaw - facing));
      f.point.subVectors(plant.point, p).applyAxisAngle(up, -Math.PI - facing);
      // 用鞋跟及前掌采样坡度，落地时让鞋底随地面倾角变化。
      const heading = facing + M.degToRad(f.yaw),
        dx = -Math.sin(heading),
        dz = -Math.cos(heading);
      const surface = (z: number) => {
        const x = plant.point.x + dx * z,
          y = plant.point.z + dz * z;
        return Math.max(
          floor(x - dz * 0.046, y + dx * 0.046),
          floor(x + dz * 0.046, y - dx * 0.046),
        );
      };
      const heel = surface(-0.062),
        toe = surface(0.186);
      const ledge = Math.abs(toe - heel) > 0.087;
      const slope = ledge
        ? 0
        : M.radToDeg(Math.atan2(heel - toe, 0.248)) * (1 - lift);
      f.pitch += slope;
      f.toe += slope;
      // 岸边为三角面坡地。依据成鞋外缘在固定落点的实测高度补偿横坡。
      const edge = bank ? s * (sign > 0 ? 0.01425 : 0.00468) : 0;
      f.point.y =
        height +
        edge +
        (ledge ? Math.max(heel, toe) : M.lerp(heel, toe, 0.25)) -
        p.y +
        lift * 0.093;
      if (!seated) {
        const span = (f.point.x - sign * 0.096) ** 2 + f.point.z ** 2;
        support.offset.y = Math.min(
          support.offset.y,
          f.point.y +
            Math.sqrt(Math.max(0.3, length * length - span)) -
            0.002 -
            (actor.rig.rest.Hips.y + 0.017),
        );
      }
    }
    last.copy(p);
    initialized = true;
    prevSit = s;
    group.updateMatrixWorld(true);
    return { support, turn, facing, desk, bank, phase, energy, k };
  }
  return {
    step,
    reset() {
      initialized = false;
      energy = 0;
    },
  };
}
