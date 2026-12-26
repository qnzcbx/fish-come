"""只读 H11 母版中的完整身体，复用已存 J2 修正及姿态算法，转为米制 Y-up 供本实验对照。"""

import bpy, numpy as np, sys, math, hashlib, json, zipfile
from pathlib import Path
from mathutils import Vector, Quaternion

P = Path(__file__).resolve().parent
M = P.parents[1] / "models"
src = M / "J6-R10/H11-Master.blend"
check_only = "--check-k0" in sys.argv
assert bpy.app.background and src.samefile(bpy.data.filepath)
sys.dont_write_bytecode = True
sys.path.insert(0, str(src.parent / "scripts"))
import poses

s = bpy.context.scene
s.frame_set(141)
assert "J3 穿衬衫" not in s
assert not any(m.type == "MASK" and m.show_viewport for m in s.objects["Fitted body"].modifiers)
obj = s.objects["Fitted body"]
rig = s.objects["Skeleton"]
pb = rig.pose.bones
NAMES = np.array(list(pb.keys()))
PARENT = np.array([pb.find(b.parent.name) if b.parent else -1 for b in pb], np.int32)


def sha(f):
    with f.open("rb") as q:
        return hashlib.file_digest(q, "sha256").hexdigest()


def xyz(v):
    v = np.asarray(v, dtype=np.float32)
    return np.stack([v[:, 0], v[:, 2], -v[:, 1]], axis=1)


def verts(o):
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    v = np.empty((len(ev.data.vertices), 3), "f")
    ev.data.vertices.foreach_get("co", v.ravel())
    a = np.array(ev.matrix_world, "f")
    return xyz(v @ a[:3, :3].T + a[:3, 3])


def topology(o):
    m = o.data
    f = np.empty((len(m.loop_triangles), 3), np.int32)
    m.loop_triangles.foreach_get("vertices", f.ravel())
    uv = np.zeros((len(m.vertices), 2), np.float32)
    if m.uv_layers.active:
        lu = np.empty((len(m.loops), 2), "f")
        li = np.empty(len(m.loops), np.int32)
        m.loops.foreach_get("vertex_index", li)
        m.uv_layers.active.data.foreach_get("uv", lu.ravel())
        uv[li] = lu
    return f, uv


def skin(o):
    group_map = {g.index: pb.find(g.name) for g in o.vertex_groups}
    n = max(sum(group_map[gw.group] >= 0 for gw in v.groups) for v in o.data.vertices)
    ids = np.zeros((len(o.data.vertices), n), np.int16)
    w = np.zeros(ids.shape, "f")
    for i, v in enumerate(o.data.vertices):
        for j, (weight, group) in enumerate(
            sorted(
                ((gw.weight, group_map[gw.group]) for gw in v.groups if group_map[gw.group] >= 0),
                reverse=True,
            )
        ):
            ids[i, j] = group
            w[i, j] = weight
    return ids, w


def color(o, k, uv):
    cols = {
        "hair": (0.102, 0.082, 0.069),
        "lash": (0.125, 0.095, 0.081),
        "brow": (0.155, 0.117, 0.093),
        "shorts": (0.29, 0.32, 0.36),
        "teeth": (0.94, 0.886, 0.82),
    }
    if k in cols:
        return np.tile(np.array(cols[k], "f"), (len(uv), 1))
    images = [n.image for n in o.data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE" and n.image]
    print("textures", k, [(i.name, i.colorspace_settings.name) for i in images], flush=True)
    img = next((i for i in images if i.colorspace_settings.name == "sRGB"), None)
    if img is None:
        return np.tile(
            np.array((0.88, 0.706, 0.58) if k == "body" else (0.95, 0.95, 0.95), "f"), (len(uv), 1)
        )
    W, H = img.size[:]
    p = np.empty((H, W, 4), "f")
    img.pixels.foreach_get(p.ravel())
    u, v = ((uv % 1) * [W, H]).astype(int).T
    rgb = p[v, u, :3].clip(0, 1)
    if img.alpha_mode == "CHANNEL_PACKED":
        return rgb
    return np.where(rgb <= 0.0031308, 12.92 * rgb, 1.055 * rgb ** (1 / 2.4) - 0.055).clip(0, 1)


def write(file, **kw):
    if check_only:
        with np.load(P / (file + ".npz")) as saved:
            assert set(saved.files) == set(kw), file
            for key, value in kw.items():
                assert np.array_equal(saved[key], value), (file, key)
        print("matched", file, flush=True)
        return
    tmp = P / (file + ".new.npz")
    np.savez(tmp, **kw)
    tmp.replace(P / (file + ".npz"))
    print("exported", file, flush=True)


H = M / "H4-185-Body-N.humanoit"
with zipfile.ZipFile(H) as z:
    h4 = json.loads(z.read("project.json"))
assert h4["name"] == "H4-185-Body-N"
hist = {
    "source": str(src.relative_to(M)),
    "source_sha256": sha(src),
    "blender": bpy.app.version_string,
    "frame": 141,
    "H4_sha256": sha(H),
    "H4": {k: h4[k] for k in ("engine", "name", "version", "targets", "detail")},
    "J6_scan_sha256": {src.parent.name: sha(src.parent / "scan.npz")},
    "active_shape_keys": {b.name: b.value for b in obj.data.shape_keys.key_blocks if b.value},
    "active_modifiers": [m.name for m in obj.modifiers if m.show_render],
    "position_errors_mm": {},
}
assert hist["J6_scan_sha256"][src.parent.name] == "c2485ec1572b7cd15bc541391bbecc6bf5c1a0f3244b685d3eb64d02dd9ed836"
native = np.fromfile(M / "source/N-to-native.u16", "<u2")
idx = np.unique(native, return_index=True)[1]
scan = np.load(src.parent / "scan.npz")
F, UV = topology(obj)
ids, weights = skin(obj)
print("body weights", ids.shape, weights.sum(1).min(), weights.sum(1).max())
RGB = color(obj, "body", UV)
print("Body rgb", RGB.mean(0))
base_meta = dict(
    f=F, uv=UV, ids=ids, weights=weights, parents=PARENT, names=NAMES, rgb=RGB, native=native
)
att = {
    "hair": ["Baked hair cards"],
    "lash": ["Articulated lashes"],
    "brow": ["Individual brow hairs"],
    "eye": ["Left eye", "Right eye"],
    "shorts": ["Sand track shorts", "H1 graphite sports waistband"],
    "teeth": ["Teeth"],
}


def accessory(k, init=False):
    vs = []
    fs = []
    rgbs = []
    uvs = []
    offset = 0
    for name in att[k]:
        o = s.objects[name]
        v = verts(o)
        vs.append(v)
        if init:
            f, uv = topology(o)
            fs.append(f + offset)
            uvs.append(uv)
            rgbs.append(color(o, k, uv))
            offset += len(v)
    v = np.vstack(vs)
    if init:
        write(k, v=v, f=np.vstack(fs), rgb=np.vstack(rgbs), uv=np.vstack(uvs))
    return v


def export(code, check=None):
    bpy.context.view_layer.update()
    pos = verts(obj)
    assert len(pos) == 56742
    if check:
        err = np.max(abs(pos[idx] * 1000 - xyz(scan[check])))
        hist["position_errors_mm"][code] = float(err)
        print(code, "mm", err, flush=True)
        assert err < 0.003
    joints = xyz([rig.matrix_world @ b.head for b in pb])
    extra = {k: accessory(k, code == "base") for k in att}
    write(code, v=pos, joints=joints, **base_meta, **extra)
    return joints


def set_joint(bone, axis, angle):
    b = pb[bone]
    parent = (
        b.parent.matrix.to_quaternion() @ b.parent.bone.matrix_local.to_quaternion().inverted()
        if b.parent
        else Quaternion()
    )
    basis = b.bone.matrix_local.to_quaternion()
    before = b.rotation_quaternion.copy()
    b.rotation_quaternion = (
        basis.inverted()
        @ parent.inverted()
        @ Quaternion(Vector(axis), math.radians(angle))
        @ parent
        @ basis
        @ before
    ).normalized()
    bpy.context.view_layer.update()


p0 = poses._arm


def mixed(side, name, *args):
    if name == "rest":
        name = mapping[0 if side > 0 else 1]
    return p0(side, name, *args)


poses._LEVELS["open15"] = (-1.5, 1.5, 16, -2, 12, 10, (-1, -0.28, 0))
mapping = ["rest", "rest"]
poses._arm = mixed
details = {}
for code, pose in [
    ("base", "A"),
    ("rest", "rest"),
    ("reach", "reach"),
    ("sit", "sit"),
    ("read", "read"),
    ("seewatch", "watch"),
]:
    poses.apply(pose)
    details[code] = export(code, pose)
for code, left, right in [
    ("stand", "open15", "open15"),
    ("raise", "abd90", "rest"),
    ("bend", "elbow", "rest"),
    ("twist", "elbow", "rest"),
    ("watch", "watch", "rest"),
]:
    mapping = [left, right]
    poses.apply("rest")
    if code == "twist":
        axis = (pb["hand_l"].head - pb["lowerarm_l"].head).normalized()
        for name, k in [("lowerarm_twist_02_l", 0.28), ("lowerarm_twist_01_l", 0.74), ("hand_l", 1)]:
            set_joint(name, axis, -73 * k)
    if code == "watch":
        set_joint("head", (0, 0, 1), 8)
        set_joint("neck_01", (1, 0, 0), 13)
        set_joint("head", (1, 0, 0), 12)
    details[code] = export(code)
mapping = ["rest", "rest"]
poses.apply("rest")
# 保留 J2 腕臂姿态，同时恢复母版表情通道。姿态骨骼以外的索引全部来自场景动作。
eye_zero = {n: pb[n].matrix_basis.copy() for n in ("FACIAL_L_Eye", "FACIAL_R_Eye")}
for label, frame in [
    ("half", 142),
    ("blink", 143),
    ("hint", 144),
    ("smile", 145),
    ("open", 146),
    ("left", 141),
    ("right", 141),
    ("nod", 141),
]:
    poses.apply("rest")
    body = {
        b.name: b.matrix_basis.copy()
        for b in pb
        if b.name in poses._BASE and not b.name.startswith(("FACIAL", "jaw", "eye"))
    }
    s.frame_set(frame)
    for n, a in body.items():
        pb[n].matrix_basis = a
    bpy.context.view_layer.update()
    if label in ("left", "right", "nod"):
        for n, a in eye_zero.items():
            pb[n].matrix_basis = a
        bpy.context.view_layer.update()
    if label in ("left", "right"):
        for side in "LR":
            set_joint("FACIAL_" + side + "_Eye", (0, 0, 1), 19 if label == "left" else -19)
    if label == "nod":
        set_joint("neck_01", (1, 0, 0), 5)
        set_joint("head", (1, 0, 0), 9)
    details[label] = export(label)
major = (
    ["pelvis"]
    + [
        n + "_" + side
        for n in (
            "thigh",
            "calf",
            "foot",
            "ball",
            "clavicle",
            "upperarm",
            "lowerarm",
            "hand",
            "middle_01",
            "index_01",
            "pinky_01",
        )
        for side in ("l", "r")
    ]
    + ["spine_0" + str(i) for i in range(1, 6)]
    + ["neck_01", "neck_02", "head", "FACIAL_L_Eye", "FACIAL_R_Eye"]
)
summary = {
    k: {n: np.round(v[pb.find(n)].astype("d"), 6).tolist() for n in major}
    for k, v in details.items()
}
if check_only:
    assert len(summary) == 19 and summary == json.loads((P / "joints.json").read_text(encoding="utf8"))
    print("K0 19 个姿态与 6 组附件逐数组核对通过，未写入实验成果。", flush=True)
else:
    (P / "joints.json").write_text(json.dumps(summary, indent=2), encoding="utf8")
    (P / "source.json").write_text(json.dumps(hist, ensure_ascii=False, indent=2), encoding="utf8")
