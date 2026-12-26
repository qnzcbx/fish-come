"""CPU Cycles 补拍，精细眼球高光、室内漫射和发丝阴影。"""

import bpy, numpy as np, sys, os, json, time, math
from pathlib import Path
from mathutils import Vector

os.chdir(Path(__file__).resolve().parent)


def setup(s):
    for label in ["K2"]:
        m = bpy.data.objects[label + ".Body"].data
        mat = m.materials[0].copy()
        mat.name = label + ".Eye glaze"
        mat.node_tree.nodes.get("Principled BSDF").inputs["Roughness"].default_value = 0.155
        m.materials.append(mat)
        g = np.load("data/groups.npz")
        q = np.load("data/" + label + ".npz")["quads"]
        ids = np.all(np.isin(q, g["eyes"]), 1)
        m.polygons.foreach_set("material_index", np.ascontiguousarray(ids, dtype="i"))
        mat = m.materials[0].node_tree.nodes.get("Principled BSDF")
        mat.inputs["Roughness"].default_value = 0.57
        if "Subsurface Weight" in mat.inputs:
            mat.inputs["Subsurface Weight"].default_value = 0.105
            mat.inputs["Subsurface Scale"].default_value = 0.003
    for name, power, sz, loc in [
        ("Key", 42, 1.02, (-1.03, -1.53, 2.54)),
        ("Fill", 10, 1.15, (1.45, -1.2, 1.71)),
        ("Rim", 24, 0.91, (0.74, 0.96, 2.31)),
    ]:
        ob = s.objects[name]
        ob.data.energy = power
        ob.data.size = sz
        ob.location = loc
        ob.rotation_euler = (Vector((0, 0, 1.67)) - ob.location).to_track_quat("-Z", "Y").to_euler()
    s.world.use_nodes = True
    tree = s.world.node_tree
    bg = tree.nodes.get("Background")
    lp = tree.nodes.new("ShaderNodeLightPath")
    lp.location = (-580, 0)
    mix = tree.nodes.new("ShaderNodeMixRGB")
    mix.location = (-280, 0)
    mix.inputs[1].default_value = (0.11, 0.137, 0.172, 1.0)
    mix.inputs[2].default_value = (0.65, 0.686, 0.705, 1.0)
    tree.links.new(lp.outputs["Is Camera Ray"], mix.inputs[0])
    tree.links.new(mix.outputs[0], bg.inputs["Color"])
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = "AgX - Medium High Contrast"
    s.view_settings.exposure = 0.12
    s.cycles.transparent_max_bounces = 16
    s.cycles.samples = 20
    s.cycles.use_denoising = True


def aim(s, yaw, pitch, dist=1.13):
    p = math.radians(pitch)
    a = math.radians(yaw)
    center = Vector((0, -0.031, 1.688))
    s.camera.location = (
        center + Vector((math.sin(a) * math.cos(p), -math.cos(a) * math.cos(p), math.sin(p))) * dist
    )
    s.camera.rotation_euler = (center - s.camera.location).to_track_quat("-Z", "Y").to_euler()
    s.camera.data.lens = 85


def k0(s):
    # 从同一交换文件读取 K0 顶点与统一材质，不对原件执行操作。
    col = bpy.data.collections.new("K0")
    s.collection.children.link(col)
    import struct

    blob = Path("webdata/K0.glb").read_bytes()
    size = struct.unpack_from("<I", blob, 12)[0]
    desc = json.loads(blob[20 : 20 + size])

    def acc(i):
        a = desc["accessors"][i]
        b = desc["bufferViews"][a["bufferView"]]
        dt = {5126: "<f4", 5125: "<u4", 5123: "<u2"}[a["componentType"]]
        return np.frombuffer(
            blob,
            dt,
            count=b["byteLength"] // np.dtype(dt).itemsize,
            offset=28 + size + b.get("byteOffset", 0),
        ).reshape(a["count"], -1)

    for node in desc["nodes"]:
        name = node["name"]
        prim = desc["meshes"][node["mesh"]]["primitives"][0]
        v = acc(prim["attributes"]["POSITION"])
        f = acc(prim["indices"]).reshape(-1, 3)
        m = bpy.data.meshes.new(name)
        m.from_pydata((v[:, [0, 2, 1]] * [1, -1, 1]).tolist(), [], f.tolist())
        m.polygons.foreach_set("use_smooth", np.ones(len(f), bool))
        if name == "Hair":
            uv = acc(prim["attributes"]["TEXCOORD_0"]).copy()
            uv[:, 1] = 1 - uv[:, 1]
            m.uv_layers.new(name="D7").data.foreach_set("uv", uv[f].ravel())
        attr = m.color_attributes.new(name="Pigment", type="FLOAT_COLOR", domain="POINT")
        rgb = acc(prim["attributes"]["COLOR_0"])
        attr.data.foreach_set("color", np.column_stack([rgb, np.ones(len(v), "f")]).ravel())
        src = "Body" if name in ["Eye", "Teeth"] else name
        m.materials.append(bpy.data.objects["K2." + src].data.materials[int(name == "Eye")])
        o = bpy.data.objects.new("K0." + name, m)
        col.objects.link(o)
        for frame, pose in [(3, "rest"), (14, "smile")]:
            if frame == 3:
                o.shape_key_add(name="Basis", from_mix=False)
            sh = o.shape_key_add(name=pose, from_mix=False)
            a = np.load(f"webdata/K0-{pose}.npz")[name]
            sh.data.foreach_set("co", np.float32(a[:, [0, 2, 1]] * [1, -1, 1]).ravel())
            for j in (3, 14):
                sh.value = float(frame == j)
                sh.keyframe_insert(data_path="value", frame=j)


if __name__ == "__main__":
    s = bpy.context.scene
    if "--test" in sys.argv:
        setup(s)
    s.render.resolution_x = 960
    s.render.resolution_y = 1200
    s.render.image_settings.file_format = "JPEG"
    s.render.image_settings.quality = 97
    if "--test" not in sys.argv:
        k0(s)
    else:
        s.cycles.samples = 9
        s.render.resolution_percentage = 60
    start = time.perf_counter()
    log = {}
    for tag in ["K2"] if "--test" in sys.argv else ["K2", "K0"]:
        for name in ("K0", "K2"):
            if name in bpy.data.collections:
                bpy.data.collections[name].hide_render = bpy.data.collections[name].hide_viewport = (
                    name != tag
                )
        for idx, (y, p, frame) in enumerate([(0, 6.5, 3), (32, 6, 3), (-16, 7, 14)]):
            s.frame_set(frame)
            aim(s, y, p)
            key = tag + "-heroC" + str(idx)
            s.render.filepath = (
                "//checks/soft.jpg" if "--test" in sys.argv else "//renders/" + key + ".jpg"
            )
            bpy.ops.render.render(write_still=True)
            log[key] = dict(
                world=np.array(s.camera.matrix_world).tolist(),
                lens_mm=85,
                sensor_width_mm=s.camera.data.sensor_width,
                frame=frame,
                cumulative_s=time.perf_counter() - start,
            )
            if "--test" in sys.argv:
                break
    if "--test" not in sys.argv:
        Path("checks/cycles-cameras.json").write_text(json.dumps(log, indent=2))
