import * as T from "three";
import { acquire, type Asset } from "./assets";
import {
  clips,
  solve,
  type Clip,
  type Contacts,
  type Support,
  type Contact,
  type Side,
} from "./motion";
import { corrections } from "./deformation";
import { skeleton } from "./rig";
import { visiblePart, type Outfit } from "./outfit";
export { cacheStats } from "./assets";
export type { Clip, Contact, Side, Outfit, Support };
export interface Profile extends Asset {
  dimensions: {
    height: number;
    shoulder: number;
    chest: number;
    pelvis: number;
    upper: number;
    fore: number;
    thigh: number;
    shin: number;
    palm: number;
    eye: [number, number, number];
  };
  skin: number;
  outfit: Outfit;
  accessories: readonly string[];
  preferred: Clip;
  seatHeight: number;
  training?: () => T.Material;
  fixedOutfit?: boolean;
  seatFit?: { base: number; lean: number };
  supportOffset?: number;
}
export type Layer = {
  clip: Clip;
  support?: Support;
  hands?: Contacts;
  wrist?: number;
  yaw?: number;
  pitch?: number;
};
export const joints = {
  Root: "Root",
  Hips: "Hips",
  Spine: "Spine",
  Chest: "Chest",
  UpperChest: "Thorax",
  Head: "Head",
  Neck: "Neck",
  Eye: "Eye",
} as const;
export const paired = {
  Clavicle: "Clav",
  Scapula: "Scapula",
  UpperArm: "Upper",
  Forearm: "Fore",
  Hand: "Hand",
  UpperLeg: "Thigh",
  LowerLeg: "Shin",
  Foot: "Foot",
  Toe: "Toe",
  Elbow: "Elbow",
  Knee: "Knee",
  Twist1: "Roll1",
  Twist2: "Roll2",
  Twist3: "Roll3",
} as const;
export const fingerChain = (side: Side, digit: 1 | 2 | 3 | 4 | 5) =>
  [1, 2, 3].map((i) => "D" + digit + i + side);
export async function createInstance(profile: Profile, signal?: AbortSignal) {
  const asset = await acquire(profile, signal);
  try {
    return instantiate(profile, asset);
  } catch (error) {
    asset.dispose();
    throw error;
  }
}
export type Character = Awaited<ReturnType<typeof createInstance>>;
function instantiate(
  profile: Profile,
  asset: Awaited<ReturnType<typeof acquire>>,
) {
  const { root, meshes } = asset,
    rig = skeleton(root),
    bones = rig.bones;
  for (const name of [
    ...Object.values(joints),
    ...Object.values(paired).flatMap((k) => [k + "L", k + "R"]),
  ])
    if (!bones[name]) throw new Error("未找到骨骼 " + name);
  const drive = corrections(meshes, rig);
  const white = new T.MeshStandardMaterial({ color: 0xe5daca }),
    training = profile.training?.() ?? white;
  const originals = meshes.map((m) => m.material);
  let dead = false,
    time = 0,
    first = false,
    outfit = profile.outfit,
    playing = true;
  let layer: Layer = { clip: profile.preferred },
    state: ReturnType<typeof solve>;
  const contacts: Contacts = {},
    hand: Partial<Record<Side, number>> = {},
    attached = new Map<string, T.Object3D>();
  let gaze: T.Vector3 | undefined;
  const local = (v: T.Vector3) => root.worldToLocal(v.clone()),
    world = (v: T.Vector3) => root.localToWorld(v.clone());
  function setOutfit(value: Outfit) {
    if (profile.fixedOutfit && value !== "clothed")
      throw new Error("裁剪版仅包含成衣");
    outfit = value;
    const dressed = value === "clothed";
    meshes.forEach((m, i) => {
      m.visible = visiblePart(m.name, first, dressed, dressed, dressed);
      m.material =
        dressed || m.name === "TrainingShorts"
          ? originals[i]
          : value === "training" &&
              /^(Body|Neckline|Shorts|Legs|Biceps)$/.test(m.name)
            ? training
            : white;
    });
  }
  function setAppearance(skin: number) {
    meshes.forEach((m, i) => {
      if (m.name === "Arms")
        (originals[i] as T.MeshStandardMaterial).color.set(skin);
    });
  }
  const links = Object.values(bones).map((b) => ({
    b,
    q: new T.Quaternion(),
    p: new T.Vector3(),
  }));
  const weights = meshes
    .filter((m) => m.morphTargetInfluences)
    .map((m) => ({
      w: m.morphTargetInfluences!,
      prev: m.morphTargetInfluences!.slice(),
    }));
  let duration = 0,
    elapsed = 0;
  function sample(frame: Layer, t: number, dt = 0) {
    if (dead) throw new Error("实例已释放");
    time = t;
    const dressed = outfit === "clothed";
    const { yaw, pitch } = frame;

    const pose = clips[frame.clip];
    state = solve(
      rig,
      {
        pose,
        t,
        ik: true,
        correct: true,
        side: "",
        turn: 0,
        bend: 0,
        roll: 0,
        pants: dressed,
        shoes: dressed,
        seatHeight: profile.seatHeight,
        seatFit: profile.seatFit,
        supportOffset: profile.supportOffset,
        wrist: frame.wrist,
        support: frame.support,
        gaze: gaze ? local(gaze) : undefined,
        yaw,
        pitch,
        hand,
      },
      { ...frame.hands, ...contacts },
    );
    drive(state, pose);
    if (elapsed < duration) {
      elapsed += dt;
      const alpha = T.MathUtils.smoothstep(elapsed, 0, duration);
      for (const { b, q, p } of links) {
        b.quaternion.slerp(q, 1 - alpha);
        b.position.lerp(p, 1 - alpha);
      }
      for (const { w, prev } of weights)
        for (let i = 0; i < w.length; i++)
          w[i] = T.MathUtils.lerp(prev[i], w[i], alpha);
    }
    root.updateMatrixWorld(true);
    return state;
  }
  function setPose(clip: Clip, t = 0) {
    duration = 0;
    layer = { clip };
    playing = false;
    sample(layer, t);
  }
  function playAnimation(clip: Clip) {
    setPose(clip);
    playing = true;
  }
  function blendTo(clip: Clip, seconds = 0.35) {
    for (const { b, q, p } of links) {
      q.copy(b.quaternion);
      p.copy(b.position);
    }
    for (const { w, prev } of weights)
      for (let i = 0; i < w.length; i++) prev[i] = w[i];
    layer = { clip };
    duration = Math.max(0, seconds);
    elapsed = time = 0;
    playing = true;
  }
  function setContactTarget(side: Side, value?: Contact) {
    if (value)
      contacts[side] = {
        ...value,
        at: value.at.clone(),
        arc: value.arc?.clone(),
        grip: value.grip && {
          curl: value.grip.curl.map((row) => [...row]),
          thumb: [...value.grip.thumb],
        },
        q: value.q?.clone(),
        pole: value.pole?.clone(),
      };
    else delete contacts[side];
  }
  function detachAccessory(id: string) {
    const node = attached.get(id);
    node?.removeFromParent();
    attached.delete(id);
    return node;
  }
  setOutfit(outfit);
  setAppearance(profile.skin);
  sample(layer, 0);
  return {
    root,
    bones,
    rig,
    meshes,
    profile,
    local,
    world,
    sample,
    setPose,
    playAnimation,
    blendTo,
    setContactTarget,
    setAppearance,
    setOutfit,
    get state() {
      return state;
    },
    get time() {
      return time;
    },
    get clip() {
      return layer.clip;
    },
    get outfit() {
      return outfit;
    },
    get timing() {
      return asset.timing;
    },
    joint: (name: keyof typeof paired, side: Side) =>
      bones[paired[name] + side],
    eye: () => bones.Eye.getWorldPosition(new T.Vector3()),
    setIKTarget: (s: Side, at?: T.Vector3) =>
      setContactTarget(s, at ? { at } : undefined),
    setGaze: (target?: T.Vector3) => {
      gaze = target?.clone();
    },
    setHandPose(s: Side, v?: "relax" | "grasp" | "pinch" | "open") {
      if (v) hand[s] = { relax: 0, grasp: 1, pinch: 4, open: 10 }[v];
      else delete hand[s];
    },
    setVisibility(on: boolean, fp = first) {
      root.visible = on;
      if (first !== fp) {
        first = fp;
        setOutfit(outfit);
      }
    },
    attachAccessory(id: string, bone: string, node: T.Object3D) {
      if (!bones[bone]) throw new Error(bone);
      detachAccessory(id);
      bones[bone].add(node);
      attached.set(id, node);
    },
    detachAccessory,
    update(dt: number) {
      if (dead || !root.visible) return;
      dt = T.MathUtils.clamp(dt, 0, 0.1);
      sample(layer, playing ? (time + dt) % 6 : time, dt);
    },
    dispose() {
      if (dead) return;
      dead = true;
      for (const id of attached.keys()) detachAccessory(id);
      white.dispose();
      if (training !== white) training.dispose();
      asset.dispose();
    },
  };
}
