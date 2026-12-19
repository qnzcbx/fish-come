import * as T from "three";
import type { rehearsal } from "./session";

type Run = Awaited<ReturnType<typeof rehearsal>>;
const sides = ["L", "R"] as const;
const el = (id: string) => document.getElementById(id) as HTMLInputElement;
const titles: Record<string, string> = { Spine: "腰椎", Thorax: "胸腔" };
for (const s of sides)
  for (const [n, t] of Object.entries({
    Clav: "锁骨",
    Upper: "上臂",
    Fore: "前臂",
    Hand: "手腕",
  }))
    titles[n + s] = (s === "L" ? "左" : "右") + t;

// 快照只存数据。局部矩阵分量、接触目标和驱动权重与动画控制器隔离。
export function joints(
  run: Run,
  time: () => number,
  stop: () => void,
  jump: (t: number) => void,
  refresh: () => void,
) {
  const { a, A, mode } = run,
    { bones, rig, meshes } = a;
  const panel = el("joint").closest("details")!;
  const channels = [
    ...new Set(
      meshes.flatMap((m) => Object.keys(m.morphTargetDictionary ?? {})),
    ),
  ];
  const check = (id: string, text: string) =>
    "<label>" +
    text +
    '<input type="checkbox" checked id="' +
    id +
    '"></label>';
  panel.innerHTML =
    '<summary>关节 · 固定与回放</summary><nav><button id="freeze">固定姿态</button><button id="live">恢复动画</button></nav>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr">' +
    check("solveIK", "实时 IK") +
    check("aux", "肘辅助") +
    check("rolls", "分段扭转") +
    check("blades", "肩胛") +
    check("morph", "形态修正") +
    "</div>" +
    '<details><summary>逐项修正</summary><div style="display:grid;grid-template-columns:1fr 1fr">' +
    channels.map((n) => check("key" + n, n)).join("") +
    "</div></details>" +
    '<label>关节<select id="joint"></select></label>' +
    ["X", "Y", "Z"]
      .map(
        (k, i) =>
          '<label><span id="label' +
          i +
          '">' +
          k +
          '</span><input style="min-width:0;width:48%" type="range" id="axis' +
          i +
          '" min="-150" max="150" value="0"><output style="width:42px;text-align:right" id="angle' +
          i +
          '"></output></label>',
      )
      .join("") +
    '<nav><button id="one">重置关节</button><button id="resetPose">全部重置</button></nav><nav><button id="exportPose">导出</button><button id="importPose">导入</button><button id="comparePose">对照</button></nav><input type="file" accept=".json" hidden id="filePose"><small id="note"></small>';
  const joint = document.querySelector<HTMLSelectElement>("#joint")!;
  for (const [name, label] of Object.entries(titles))
    joint.add(new Option(label, name));
  joint.value = "UpperL";
  const axes = new T.Group();
  A.group.add(axes);
  const marks = Object.keys(titles).map((n) => {
    const m = new T.AxesHelper(0.059);
    for (const mat of [m.material].flat()) {
      mat.depthTest = false;
      mat.transparent = true;
    }
    m.renderOrder = 106;
    const ball = new T.Mesh(
      new T.SphereGeometry(0.005, 10, 8),
      new T.MeshBasicMaterial({ color: 0xffcd44, depthTest: false }),
    );
    ball.renderOrder = 107;
    m.add(ball);
    axes.add(m);
    return { n, m };
  });
  const filters = [
    "aux",
    "rolls",
    "blades",
    "morph",
    ...channels.map((n) => "key" + n),
  ];
  function capture(raw = false): Frame {
    return {
      version: 1,
      model: A.id,
      action: mode,
      time: time(),
      seat: el("seat")?.value,
      cm: el("cm").value,
      bones: Object.fromEntries(
        Object.entries(bones).map(([n, b]) => [
          n,
          frozen && /^(Roll|Elbow|Scapula)/.test(n)
            ? frozen.bones[n]
            : [
                ...b.position.toArray(),
                ...b.quaternion.toArray(),
                ...b.scale.toArray(),
              ],
        ]),
      ) as Record<string, number[]>,
      contacts: sides.map((s) => {
        const l = a.state.limbs[s];
        return { goal: l.goal.toArray(), pole: l.pole.toArray() };
      }),
      corner: run.setup?.paper.contact.corner.toArray(),
      weights:
        !raw && frozen
          ? frozen.weights
          : meshes.map((m) => m.morphTargetInfluences?.slice() ?? []),
      controls: Object.fromEntries(filters.map((n) => [n, el(n).checked])),
    };
  }
  type Frame = {
    version: number;
    model: string;
    action: string;
    time: number;
    seat?: string;
    cm: string;
    bones: Record<string, number[]>;
    contacts: { goal: number[]; pole: number[] }[];
    corner?: number[];
    weights: number[][];
    controls: Record<string, boolean>;
  };
  let frozen: Frame | undefined,
    reference: Frame | undefined,
    preview: Frame | undefined;
  let edits: Record<string, number[]> = {};
  // 辅助骨和形态可随实时动画禁用。只在手动编辑时切换到 FK。
  const inverse = new T.Quaternion();
  function apply() {
    const f =
      frozen ??
      (filters.some((n) => !el(n).checked) ? capture(true) : undefined);
    if (f) {
      for (const [n, b] of Object.entries(bones)) {
        const v = f.bones[n];
        b.position.fromArray(v);
        b.quaternion.fromArray(v, 3);
        b.scale.fromArray(v, 7);
        const angles = edits[n];
        if (angles) {
          const [x, y, z] = angles.map(T.MathUtils.degToRad);
          b.quaternion.multiply(
            new T.Quaternion().setFromEuler(new T.Euler(x, y, z, "ZXY")),
          );
        }
      }
      for (const s of sides) {
        // 三根扭转骨与腕骨并列。取消扭转时腕点、掌向与指链保持不动。
        const fore = "Fore" + s;
        function inherit(n: string, parent: string) {
          const b = bones[n];
          b.position.copy(rig.local[n]);
          b.scale.setScalar(1);
          b.quaternion.copy(rig.rot[parent]).invert().multiply(rig.rot[n]);
        }
        if (!el("aux").checked) {
          const n = "Elbow" + s;
          inherit(n, fore);
          bones[n].quaternion.premultiply(bones[fore].quaternion);
        }
        if (!el("blades").checked) inherit("Scapula" + s, "Thorax");
        if (!el("rolls").checked)
          for (let i = 1; i <= 3; i++) inherit("Roll" + i + s, fore);
      }
      A.group.updateMatrixWorld(true);
      a.root.getWorldQuaternion(inverse).invert();
      for (const [n, b] of Object.entries(bones)) {
        b.getWorldQuaternion(rig.delta[n])
          .premultiply(inverse)
          .multiply(rig.rot[n].clone().invert());
      }
      sides.forEach((s, i) => {
        const l = a.state.limbs[s];
        l.hand.copy(rig.pos("Hand" + s));
        l.elbow.copy(rig.pos("Fore" + s));
        l.q.copy(rig.delta["Hand" + s]);
        l.goal.fromArray(f.contacts[i].goal);
        l.pole.fromArray(f.contacts[i].pole);
      });
      A.outfit();
    }
    meshes.forEach((m, j) => {
      for (const [n, i] of Object.entries(m.morphTargetDictionary ?? {})) {
        const w = m.morphTargetInfluences!;
        w[i] =
          el("morph").checked && el("key" + n).checked
            ? (f?.weights[j][i] ?? w[i])
            : 0;
      }
    });
    axes.visible = el("axes").checked;
    if (axes.visible) {
      a.root.getWorldQuaternion(inverse).invert();
      for (const { n, m } of marks) {
        m.position.copy(rig.pos(n));
        bones[n].getWorldQuaternion(m.quaternion).premultiply(inverse);
        m.scale.setScalar(joint.value === n ? 1.52 : 1);
      }
    }
  }
  function sync() {
    const labels = joint.value.startsWith("Fore")
      ? ["屈肘", "旋前", "侧偏"]
      : joint.value.startsWith("Hand")
        ? ["屈伸", "旋腕", "侧偏"]
        : joint.value.startsWith("Clav")
          ? ["抬升", "轴转", "前送"]
          : joint.value.startsWith("Upper")
            ? ["前抬", "内旋", "外展"]
            : ["前倾", "转体", "侧倾"];
    labels.forEach((label, i) => {
      el("label" + i).textContent = label;
      const value = edits[joint.value]?.[i] ?? 0;
      el("axis" + i).value = String(value);
      el("angle" + i).textContent = value + "°";
    });
    el("note").textContent = frozen
      ? "已固定 · 局部 XYZ 增量，恢复动画后可拖动时间"
      : "动画采样 · 拖动关节自动固定";
    el("solveIK").checked = !frozen;
    for (const id of [
      "seek",
      "stage",
      "prev",
      "next",
      "again",
      "play",
      "seat",
      "gameSeat",
      "baseSeat",
      "cm",
    ])
      if (el(id)) el(id).disabled = !!frozen;
  }
  function freeze() {
    stop();
    if (!frozen) {
      const enabled = filters.map((n) => el(n).checked);
      if (enabled.includes(false)) {
        filters.forEach((n) => (el(n).checked = true));
        refresh();
        filters.forEach((n, i) => (el(n).checked = enabled[i]));
      }
      frozen = capture();
      reference = frozen;
      preview = undefined;
    }
    sync();
  }
  function live() {
    frozen = undefined;
    preview = undefined;
    reference = undefined;
    edits = {};
    sync();
    refresh();
  }
  function load(f: Frame) {
    const valid = (v: number[], n: number) =>
      Array.isArray(v) && v.length === n && v.every(Number.isFinite);
    if (
      f.version !== 1 ||
      f.action !== mode ||
      f.model !== A.id ||
      !(Number.isFinite(f.time) && f.time >= 0 && f.time <= run.duration) ||
      !Object.keys(bones).every((n) => valid(f.bones[n], 10)) ||
      !meshes.every((m, i) =>
        valid(f.weights[i], m.morphTargetInfluences?.length ?? 0),
      ) ||
      !sides.every(
        (_, i) => valid(f.contacts[i].goal, 3) && valid(f.contacts[i].pole, 3),
      ) ||
      !filters.every((n) => typeof f.controls[n] === "boolean")
    )
      throw new Error("需要相同体型、动作和骨架的完整快照");
    stop();
    frozen = undefined;
    edits = {};
    if (el("seat") && f.seat !== el("seat").value) {
      el("seat").value = String(f.seat);
      el("seat").dispatchEvent(new Event("input"));
    }
    if (f.cm !== el("cm").value) {
      el("cm").value = f.cm;
      el("cm").dispatchEvent(new Event("change"));
    }
    for (const n of filters) el(n).checked = true;
    jump(f.time);
    reference = capture();
    frozen = f;
    for (const n of filters) el(n).checked = f.controls[n];
    sync();
    refresh();
  }
  el("freeze").onclick = () => {
    freeze();
    refresh();
  };
  el("live").onclick = live;
  el("solveIK").onchange = () => {
    if (el("solveIK").checked) live();
    else {
      freeze();
      refresh();
    }
  };
  joint.onchange = () => {
    sync();
    refresh();
  };
  for (let i = 0; i < 3; i++)
    el("axis" + i).oninput = () => {
      const value = +el("axis" + i).value;
      freeze();
      (edits[joint.value] ??= [0, 0, 0])[i] = value;
      sync();
      refresh();
    };
  for (const id of filters) el(id).onchange = refresh;
  el("one").onclick = () => {
    delete edits[joint.value];
    sync();
    refresh();
  };
  el("resetPose").onclick = () => {
    for (const n of filters) el(n).checked = true;
    live();
  };
  el("exportPose").onclick = () => {
    freeze();
    refresh();
    const link = document.createElement("a");
    link.download = A.id + "-" + mode + "-" + time().toFixed(3) + ".json";
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(capture())], { type: "application/json" }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 500);
  };
  el("importPose").onclick = () => el("filePose").click();
  el("filePose").onchange = async () => {
    const file = el("filePose").files?.[0];
    if (!file) return;
    try {
      load(JSON.parse(await file.text()));
      preview = undefined;
    } catch {
      el("note").textContent = "导入失败，请核对体型、动作和数据格式";
    }
    el("filePose").value = "";
  };
  el("comparePose").onclick = () => {
    if (!reference) {
      freeze();
      refresh();
      return;
    }
    const saved = preview;
    if (!saved) {
      preview = capture();
      load(reference);
    } else {
      load(saved);
      preview = undefined;
    }
    el("note").textContent = saved ? "当前姿态" : "原始姿态 · 再按对照返回";
  };
  sync();
  return {
    apply,
    freeze,
    live,
    capture,
    load,
    axes,
    get locked() {
      return !!frozen;
    },
  };
}
