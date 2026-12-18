import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createArm, copyArm } from "../hands/rig";
import { sleeve } from "../hands/sleeve";
import { elbowCloth } from "../hands/elbow";
import { watch } from "../hands/watch";
import { gazeOffset } from "../body/frame";
import { jacket } from "../body/jacket";
import { shoulders } from "../rod/shoulders";
import { fishingAction } from "../rod/action";
import { Basin } from "../pond/basin";
import { bench } from "../walk/site";

const $ = (id) => document.getElementById(id),
  V = T.Vector3,
  canvas = document.querySelector("canvas");
const renderer = new T.WebGLRenderer({
  canvas,
  antialias: true,
  preserveDrawingBuffer: true,
});
renderer.toneMapping = T.ACESFilmicToneMapping;
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(36, 1, 0.012, 60),
  eye = new T.PerspectiveCamera(49, 1, 0.012, 60);
cam.layers.enableAll();
eye.rotation.order = "YXZ";
const orbit = new OrbitControls(cam, canvas);
const sky = new T.HemisphereLight(0xf9faff, 0xbeb8aa, 1.8),
  sun = new T.DirectionalLight(0xfff5e3, 2.2),
  rim = new T.DirectionalLight(0xe1ecff, 1.55);
scene.background = new T.Color(0xbfc3c3);
scene.add(sky, sun, rim);
rim.position.set(-2, 3, 4);
const l = await createArm(),
  r = copyArm(l),
  piece = watch();
l.socket.add(piece.root);
r.root.scale.x = -0.001;
const lc = sleeve(l),
  rc = sleeve(r),
  leftFit = elbowCloth(l, lc),
  clothFit = elbowCloth(r, rc);
const old = shoulders(r),
  body = jacket(l, r);
scene.add(body.root, old);
const held = new T.Group();
held.add(r.root);
const noop = () => {},
  model = {
    arm: l,
    grip: { hand: r, held, device: { root: {} }, resetGrip: noop, clothFit },
    piece,
    leftFit,
  };
const use = { rod: {}, spot: {}, seat: {}, notify: noop, parts: [] };
const walk = {
  p: { x: 0.94, z: 2.42 },
  speed: 0,
  stop: noop,
  use,
  setTackle: noop,
  seat: "Standing",
};
const pond = { scene: new T.Scene(), basin: new Basin() };
const rod = fishingAction(
  scene,
  eye,
  canvas,
  { walk },
  { reserve: noop, active: () => false, inspect: () => model },
  { weather: { vector: { x: 0, y: 0 }, wet: 0 }, sky: { dark: 0 } },
  { emitRipple: noop },
  () => pond,
);
const wire = new T.MeshBasicMaterial({
  color: 0x223432,
  wireframe: true,
  side: T.DoubleSide,
});
const weightGeo = body.mesh.geometry.clone();
weightGeo.setAttribute("position", body.mesh.geometry.attributes.position);
weightGeo.setAttribute(
  "color",
  new T.Float32BufferAttribute(body.influences, 3),
);
const thermal = new T.MeshBasicMaterial({
  vertexColors: true,
  side: T.DoubleSide,
});
const cloth = body.mesh.material,
  geo = body.mesh.geometry;
const data = new Uint8Array(128 * 128 * 4);
for (let i = 0; i < data.length; i += 4) {
  const x = (i / 4) % 128,
    y = Math.floor(i / 512),
    c = ((x >> 5) + (y >> 5)) % 2;
  data.set(c ? [251, 230, 191, 255] : [47, 106, 110, 255], i);
}
const map = new T.DataTexture(data, 128, 128);
map.wrapS = map.wrapT = T.RepeatWrapping;
map.generateMipmaps = true;
map.minFilter = T.LinearMipmapLinearFilter;
map.needsUpdate = true;
const checker = new T.MeshBasicMaterial({ map, side: T.DoubleSide });
const bones = new T.LineSegments(
  new T.BufferGeometry(),
  new T.LineBasicMaterial({ color: 0xf88534, depthTest: false }),
);
bones.renderOrder = 99;
bones.frustumCulled = false;
scene.add(bones);
const durations = [4, 4, 4, 4, 4, 4, 4, 4, 14, 6, 14];
let pose = 0,
  view = 0,
  version = 0,
  mode = 0,
  light = 0,
  time = 0,
  playing = false,
  clock = 0,
  yaw = 0;
const base = new V(),
  origin = new V();
function init() {
  rod.reset();
  l.root.removeFromParent();
  held.removeFromParent();
  eye.position.set(0.94, 1.65, 2.42);
  eye.lookAt(0.245, 1.24, 2.31);
  walk.seat = "Standing";
  if (pose >= 7) {
    rod.act(use.rod);
    for (let i = 0; i < 52; i++) rod.tick(0.05);
    eye.position.set(
      bench.x,
      bench.y + (pose === 7 ? 1.65 : bench.eye),
      bench.z - 0.045,
    );
    eye.rotation.set(-0.235, 0, 0, "YXZ");
    walk.p.x = eye.position.x;
    walk.p.z = eye.position.z;
    if (pose !== 7) walk.seat = "FishingBench";
    for (let i = 0; i < 14; i++) rod.tick(0.05);
    if (pose > 7) rod.act(use.spot);
    if (pose >= 9) {
      for (let i = 0; i < 280; i++) rod.tick(0.05);
      if (pose === 10) rod.cancel();
      else rod.act(use.spot);
    }
  } else {
    eye.position.set(0, 0, 0);
    eye.rotation.set(0, 0, 0, "YXZ");
    scene.add(l.root, held);
    l.root.visible = held.visible = true;
    for (const arm of [l, r]) {
      arm.resetPlane();
      arm.root.quaternion.identity();
    }
  }
  rod.model.root.visible = pose >= 7;
  rod.model.rigging.air.visible = pose >= 7;
  base.copy(eye.position);
  time = 0;
}
function freePose(arm, s) {
  const k = 0.5 + 0.5 * Math.cos((time * Math.PI) / 2);
  const start = new V(246, -715, -39),
    end = [
      new V(257, -715, -43),
      new V(190, -282, -489),
      new V(716, -207, -46),
      new V(280, -700, -79),
      new V(294, -386, -247),
      new V(208, -546, -234),
      new V(209, -724, -26),
    ][pose];
  const shoulder = new V(189 * s, -194, 56);
  if (pose === 3 && s === 1) shoulder.y += k * 56;
  if (pose === 1) shoulder.z -= k * 40;
  const w = start.lerp(end, k);
  w.x *= s;
  const offset = s === 1 ? new V(-183, 163, -35) : new V(155, 208, -115);
  arm.root.position.copy(shoulder).add(offset).multiplyScalar(0.001);
  const goal = w.sub(shoulder).sub(offset);
  goal.x *= -s;
  const guide = new V(-0.38, -0.93, 0.6);
  if (pose === 4) guide.x += 0.65 * Math.sin((time * Math.PI) / 2);
  arm.place(goal, new T.Quaternion(), s === 1, guide, true);
  arm.wrist.quaternion.identity();
  const thumb = [8, -8, 19, 9, -3, 7, 10, -2, 0];
  arm.thumbPose(thumb, thumb, 0);
  for (let i = 1; i <= 3; i++)
    arm.bones[i].quaternion.setFromAxisAngle(
      new V(1, 0, 0),
      0.67 + (pose === 4 ? (k - 0.5) * 1.2 : 0),
    );
  for (let i = 0; i < 4; i++)
    arm.fingerPose(i, [12 + i * 3, 28 + i * 6, 50 + i * 8], (i - 1.5) * 2);
}
function seek(t) {
  t = T.MathUtils.clamp(t, 0, durations[pose]);
  if (pose >= 7) {
    if (t < time - 1e-5) init();
    while (time < t - 1e-6) {
      const h = Math.min(1 / 60, t - time);
      rod.tick(h);
      time += h;
    }
    yaw = rod.bodyYaw ?? 0;
  } else {
    time = t;
    freePose(l, -1);
    freePose(r, 1);
    yaw = 0;
  }
  leftFit.update("corrected");
  clothFit.update("corrected");
  body.update(eye.position, yaw);
  old.position.copy(eye.position);
  old.rotation.y = yaw;
  old.visible = lc.visible = rc.visible = version === 1;
  body.root.visible = !version;
  body.mesh.material = [cloth, thermal, wire, checker][mode];
  body.mesh.geometry = mode === 1 ? weightGeo : geo;
  for (const m of [old, lc, rc])
    m.material = mode === 2 ? wire : mode === 3 ? checker : legacy;

  if (bones.visible) {
    const pts = [];
    for (const b of body.sides) {
      const path = [
        body.neckBone,
        body.chest,
        b.clavicle,
        b.joint,
        b.elbow,
        b.wrist,
      ];
      for (let j = 1; j < path.length; j++)
        pts.push(
          ...path.slice(j - 1, j + 1).map((a) => a.getWorldPosition(new V())),
        );
      pts.push(
        body.spine.getWorldPosition(new V()),
        body.chest.getWorldPosition(new V()),
      );
    }
    bones.geometry.setFromPoints(pts);
  }
  $("time").textContent =
    time.toFixed(2) + " 秒　/　" + durations[pose] + " 秒";
  $("seek").max = durations[pose];
  $("seek").value = time;
  draw();
}
const legacy = lc.material;
old.name = "r2-lab";
function draw() {
  if (view >= 5 && view <= 7) {
    cam.position.copy(eye.position);
    cam.rotation.set(
      [0, 0, 0, 0, 0, -1.53, -1.07, -0.89][view],
      [0, 0, 0, 0, 0, 0, 1.04, -1.08][view],
      0,
      "YXZ",
    );
  }
  if (!version && view >= 5 && view <= 7)
    cam.position.add(gazeOffset(new V(), cam.rotation.y, yaw));
  renderer.render(scene, cam);
  $("stats").textContent =
    renderer.info.render.triangles.toLocaleString() +
    " 面　·　" +
    renderer.info.render.calls +
    " 次绘制";
}
// 棚拍时为左侧工具栏留出空间。第一人称保留小屋的中心投影。
const panel = document.querySelector("aside");
if (innerWidth < 700) {
  panel.classList.add("closed");
  $("fold").textContent = "+";
}
function camera() {
  const first = view >= 5 && view <= 7;
  orbit.enabled = !first;
  const pad =
    first ||
    innerWidth < 700 ||
    panel.hidden ||
    panel.classList.contains("closed")
      ? 0
      : panel.offsetWidth + 28;
  if (pad)
    cam.setViewOffset(
      innerWidth,
      innerHeight,
      -pad / 2,
      0,
      innerWidth,
      innerHeight,
    );
  else cam.clearViewOffset();
  cam.fov = first ? 49 : 35;
  cam.updateProjectionMatrix();
  const center = origin.copy(base).add(new V(0, -0.43, 0));
  if (!first) {
    orbit.target.copy(center);
    const vec = [
      [0, 0, -1.72],
      [0, 0, 1.72],
      [1.72, 0, 0],
      [-1.72, 0, 0],
      [0, 1.75, -0.045],
      [],
      [],
      [],
      [1, 0.44, -1.34],
    ][view];
    cam.position
      .copy(center)
      .addScaledVector(
        new V(...vec),
        Math.max(
          [1, 2, 8, 10].includes(pose) ? 1.39 : 1,
          ((pose === 2 ? 1.82 : pose === 8 || pose === 10 ? 1.35 : 0.76) *
            innerHeight) /
            (innerWidth - pad),
        ),
      );
    orbit.update();
  }
}
function pause(on = false) {
  playing = on;
  $("play").textContent = playing ? "暂停" : "播放";
}
function show(o = {}) {
  pause();
  pose = o.pose ?? pose;
  view = o.view ?? view;
  version = o.version ?? version;
  light = o.sun ?? light;
  mode = o.mode ?? mode;
  for (const [id, v] of Object.entries({
    pose,
    view,
    version,
    sun: light,
    mode,
  }))
    $(id).selectedIndex = v;
  bones.visible = o.bones ?? $("bones").checked;
  $("bones").checked = bones.visible;
  sun.position.fromArray(light ? [5, 3, -1] : [2, 4, -3]);
  sun.intensity = light ? 5.4 : 2.15;
  sky.intensity = light ? 0.86 : 1.85;
  init();
  camera();
  seek(o.t ?? 0);
}
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  cam.aspect = innerWidth / innerHeight;
  camera();
  cam.updateProjectionMatrix();
  draw();
}
window.addEventListener("resize", resize);
orbit.addEventListener("change", draw);
for (const id of ["pose", "view", "version", "sun", "mode", "bones"])
  $(id).onchange = () =>
    show({
      [id]: id === "bones" ? $(id).checked : $(id).selectedIndex,
      t: id === "pose" ? 0 : time,
    });
$("seek").oninput = () => {
  pause();
  seek(+$("seek").value);
};
$("prev").onclick = () => {
  pause();
  seek(time - 1 / 60);
};
$("next").onclick = () => {
  pause();
  seek(time + 1 / 60);
};
$("play").onclick = () => {
  if (time >= durations[pose]) seek(0);
  pause(!playing);
};
$("fold").onclick = () => {
  $("fold").textContent = document
    .querySelector("aside")
    .classList.toggle("closed")
    ? "+"
    : "−";
  camera();
  draw();
};
function animate(now) {
  if (playing) {
    seek(time + Math.min(0.1, (now - clock) * 0.001));
    if (time >= durations[pose]) pause();
  }
  clock = now;
  requestAnimationFrame(animate);
}
resize();
show();
requestAnimationFrame(animate);
window.lab = {
  show,
  seek,
  draw,
  body,
  cam,
  eye,
  rod,
  l,
  r,
  renderer,
  scene,
  orbit,
};
