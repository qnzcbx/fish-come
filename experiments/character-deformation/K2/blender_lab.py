"""仅在工厂启动的 Blender 后台执行。每一帧是独立的试验状态。"""

import bpy, numpy as np, os, json, sys, time
from pathlib import Path
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent
os.chdir(ROOT)
assert bpy.app.background


def load(path):
    with np.load(path) as a:
        return dict(a)


def xyz(v):
    return np.ascontiguousarray(v[..., [0, 2, 1]] * [1, -1, 1], dtype=np.float32)


C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
T = load("data/actions.npz")
names = list(T["names"])
rig = load("data/rig.npz")
cn = list(rig["joint_names"])
dst = ROOT / "K2-185-GNM.blend"


def check():
    start = time.perf_counter()
    s = bpy.context.scene
    report = {
        "blender": bpy.app.version_string,
        "images": {
            i.name: bool(i.packed_file) for i in bpy.data.images if i.source == "FILE" and i.filepath
        },
        "libraries": len(bpy.data.libraries),
        "objects": len(s.objects),
        "max_mm": {},
    }
    assert all(report["images"].values()) and report["images"] and not bpy.data.libraries
    for label in ("K2",):
        bpy.data.collections[label].hide_viewport = False
        m = bpy.data.objects[label + ".Body"]
        rigobj = bpy.data.objects[label + ".Rig"]
        assert (
            len(m.data.vertices) == 37105
            and len(m.data.polygons) == 37000
            and len(m.vertex_groups) == 88
        )
        assert len(rigobj.data.bones) == 88 and m.modifiers[0].object == rigobj
        assert len(m.data.uv_layers) == 1
        report[label] = {
            "keys": list(m.data.shape_keys.key_blocks.keys()),
            "mesh_vertices": len(m.data.vertices),
            "polys": len(m.data.polygons),
            "bones": len(rigobj.data.bones),
        }
        for o in bpy.data.collections[label].objects:
            if o.type == "MESH":
                assert o.data.materials and o.data.materials[0].use_nodes
        for idx, n in enumerate(names, 1):
            s.frame_set(idx)
            bpy.context.view_layer.update()
            ev = m.evaluated_get(bpy.context.evaluated_depsgraph_get())
            v = np.empty((len(ev.data.vertices), 3), "f")
            ev.data.vertices.foreach_get("co", v.ravel())
            k = label + ("-" + n if idx > 1 else "")
            expected = xyz(np.load("data/" + k + ".npz")["v"])
            err = float(np.linalg.norm(v - expected, axis=1).max() * 1000)
            report["max_mm"][k] = err
            print(k, round(err, 5), flush=True)
    report["wall_s"] = time.perf_counter() - start
    Path("checks/reopened.json").write_text(json.dumps(report, indent=2), encoding="utf8")
    assert max(report["max_mm"].values()) < 0.05


if "--verify" in sys.argv:
    assert Path(bpy.data.filepath).samefile(dst)
    check()
else:
    assert not bpy.data.filepath
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.frame_start = 1
    s.frame_end = len(names)
    s.render.fps = 1
    s.unit_settings.system = "METRIC"
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.samples = 16
    s.cycles.use_denoising = True
    s.render.resolution_x = 840
    s.render.resolution_y = 1040
    s.render.resolution_percentage = 100
    s.view_settings.view_transform = "Standard"
    s.world = bpy.data.worlds.new("灰白柔光")
    s.world.color = (0.61, 0.65, 0.7)
    s.render.image_settings.file_format = "PNG"
    image = bpy.data.images.load(str(ROOT / "k0/hair.png"))
    image.pack()

    def mesh(k, v, f, rgb, uv=None):
        m = bpy.data.meshes.new(k)
        m.from_pydata(xyz(v).tolist(), [], f.tolist())
        m.update()
        m.polygons.foreach_set("use_smooth", np.ones(len(f), bool))
        if uv is not None:
            lay = m.uv_layers.new(name="GNM UDIM" if uv.ndim == 3 else "D7 cards")
            u = uv if uv.ndim == 3 else uv[f]
            lay.data.foreach_set("uv", np.ascontiguousarray(u, "f").ravel())
        attr = m.color_attributes.new(name="Pigment", type="FLOAT_COLOR", domain="POINT")
        rgba = np.column_stack(
            [np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4), np.ones(len(v))]
        )
        attr.data.foreach_set("color", np.float32(rgba).ravel())
        mat = bpy.data.materials.new(k)
        mat.use_nodes = True
        mat.diffuse_color = tuple(rgba.mean(0))
        nodes = mat.node_tree.nodes
        connect = mat.node_tree.links.new
        b = nodes.get("Principled BSDF")
        b.inputs["Roughness"].default_value = 0.56 if k.endswith(".Body") else 0.7
        p = nodes.new("ShaderNodeVertexColor")
        p.layer_name = "Pigment"
        p.location = (-420, 120)
        connect(p.outputs[0], b.inputs["Base Color"])
        if k.endswith(".Hair"):
            a = nodes.new("ShaderNodeTexImage")
            a.image = image
            a.location = (-710, -140)
            test = nodes.new("ShaderNodeMath")
            test.operation = "GREATER_THAN"
            test.inputs[1].default_value = 0.17
            test.location = (-330, -140)
            connect(a.outputs["Alpha"], test.inputs[0])
            connect(test.outputs[0], b.inputs["Alpha"])
        m.materials.append(mat)
        ob = bpy.data.objects.new(k, m)
        col.objects.link(ob)
        return ob

    def key(ob, k, p, value=0.0):
        sh = ob.shape_key_add(name=k, from_mix=False)
        sh.data.foreach_set("co", xyz(p).ravel())
        sh.value = value
        return sh

    def at(sh, frames):
        for i in range(1, len(names) + 1):
            sh.value = float(i in frames)
            sh.keyframe_insert(data_path="value", frame=i)

    def build(label):
        global col
        print("building", label, flush=True)
        col = bpy.data.collections.new(label)
        s.collection.children.link(col)
        q = load("data/" + label + ".npz")
        src = load("data/" + label + "-blender.npz")
        ar = bpy.data.armatures.new(label + ".Native88")
        ar.display_type = "STICK"
        actor = bpy.data.objects.new(label + ".Rig", ar)
        col.objects.link(actor)
        bpy.context.view_layer.objects.active = actor
        actor.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT")
        chains = rig["control_joint_indices"]
        j = xyz(rig["joints"])
        for k, name in enumerate(cn):
            a = ar.edit_bones.new(name)
            i = chains[k]
            par = rig["parents"][i] if k < len(rig["parents"]) else i
            if par >= 0:
                a.parent = ar.edit_bones[cn[par]]
            a.head = Vector(j[i])
            axis = xyz(rig["basis"][i, :, 2])
            lens = 0.018 if "hand_" in name else (0.031 if k >= 64 else 0.065)
            a.tail = a.head + Vector(axis) * lens
        bpy.ops.object.mode_set(mode="OBJECT")
        for typ, subset in [("控制骨", cn[:64]), ("辅助扭转", cn[64:])]:
            grp = ar.collections.new(typ)
            for name in subset:
                grp.assign(ar.bones[name])
        actor["求值方式"] = (
            "88 骨原生蒙皮，19 个官方关节矩阵采样。编辑新动作时请通过 bake.py 重算扭转。"
        )
        for frame, tf in enumerate(T["tf"], 1):
            trans = {}
            for k, name in enumerate(cn):
                pb = actor.pose.bones[name]
                rest = pb.bone.matrix_local
                world = C @ Matrix(tf[k]) @ C.inverted() @ rest
                trans[name] = world
                basis = rest.inverted() @ world
                if pb.parent:
                    pn = pb.parent.name
                    basis = rest.inverted() @ pb.parent.bone.matrix_local @ trans[pn].inverted() @ world
                pb.rotation_mode = "QUATERNION"
                pb.matrix_basis = basis
                for path in ["rotation_quaternion", "location"]:
                    pb.keyframe_insert(data_path=path, frame=frame, group=name)
        actor.select_set(False)
        actor.show_in_front = False
        b = src["basis"]
        body = mesh(label + ".Body", b, q["quads"], src["Body_rgb"], q["uv"])
        body.shape_key_add(name="Basis", from_mix=False)
        if label == "K2":
            for k, d in load("data/sculpt.npz").items():
                key(body, k, b + d, 1.0)
        for idx, name in enumerate(cn):
            vg = body.vertex_groups.new(name=name)
            w = rig["skinning_weights"][idx]
            for ix in np.flatnonzero(w > 0):
                vg.add([int(ix)], float(w[ix]), "REPLACE")
        mod = body.modifiers.new("GNM • 88 LBS", "ARMATURE")
        mod.object = actor
        mod.use_deform_preserve_volume = False
        for kind in ["fix", "exp"]:
            batches = {}
            for idx, n in enumerate(names, 1):
                k = kind + "_" + n
                if k not in src:
                    continue
                delta = src[k]
                token = hash(delta.tobytes())
                if token not in batches:
                    batches[token] = [key(body, k, b + delta), []]
                batches[token][1].append(idx)
            for sh, frames in batches.values():
                at(sh, frames)
        for name in ["Hair", "Brow", "Lash", "Strands", "Shorts"]:
            v = src[name + "_v"]
            o = mesh(label + "." + name, v, src[name + "_f"], src[name + "_rgb"], src.get(name + "_uv"))
            o.shape_key_add(name="Basis", from_mix=False)
            if name in ["Hair", "Brow", "Strands"]:
                o.parent = actor
                o.parent_type = "BONE"
                o.parent_bone = "head"
                s.frame_set(1)
                bpy.context.view_layer.update()
                o.matrix_world = Matrix.Identity(4)
            else:
                for idx, n in enumerate(names[1:], 2):
                    v1 = np.load("webdata/" + label + "-" + n + ".npz")[name]
                    at(key(o, n, v1), [idx])
        for k in src:
            if not k.endswith("_v") or "-" not in k:
                continue
            name = k[:-2]
            idx = names.index(name.split("-")[0]) + 1
            o = mesh(label + "." + name, src[k], src[name + "_f"], src[name + "_rgb"])
            for f in range(1, len(names) + 1):
                o.hide_render = o.hide_viewport = f != idx
                for path in ["hide_render", "hide_viewport"]:
                    o.keyframe_insert(data_path=path, frame=f)
        col.hide_render = col.hide_viewport = False
        print("done", label, flush=True)

    build("K2")
    for idx, n in enumerate(names, 1):
        s.timeline_markers.new(f"{idx:02} {n}", frame=idx)

    def aim(o, pos, target):
        o.location = pos
        o.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()

    for name, p, power, r in [
        ("Key", (-1.1, -1.7, 2.65), 42, 1.5),
        ("Fill", (1.5, -0.9, 1.65), 18, 1.3),
        ("Rim", (1.0, 0.8, 2.4), 52, 0.94),
    ]:
        l = bpy.data.lights.new(name, "AREA")
        l.energy = power
        l.shape = "DISK"
        l.size = r
        ob = bpy.data.objects.new(name, l)
        s.collection.objects.link(ob)
        aim(ob, p, (0, 0, 1.55))
    for name, xyz0, h in [("Portrait", (0.48, -1.66, 1.744), 1.64), ("Full", (0, -4.65, 1.13), 0.94)]:
        cam = bpy.data.cameras.new(name)
        cam.lens = 85 if name == "Portrait" else 76
        ob = bpy.data.objects.new(name, cam)
        s.collection.objects.link(ob)
        aim(ob, xyz0, (0, 0, h))
        if name == "Portrait":
            s.camera = ob
    sys.path.insert(0, str(ROOT))
    import portrait

    portrait.setup(s)
    portrait.aim(s, 26, 6, 1.32)
    s.frame_set(3)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                sp = area.spaces.active
                sp.region_3d.view_perspective = "CAMERA"
                sp.overlay.show_overlays = False
                sp.shading.color_type = "VERTEX"
    bpy.context.view_layer.objects.active = bpy.data.objects["K2.Body"]
    bpy.data.texts.new("先读我").write(
        "独立 K2。第 1 帧 A，第 3 帧垂臂，其他帧见标记。K2 的 C01–C12 可单独撤销。骨骼按官方矩阵采样，附件与修正按帧保存。"
    )
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(dst), compress=True)
