from pathlib import Path
import numpy as np, bpy

P = Path(__file__).resolve().parent
s = bpy.context.scene
s.frame_set(141)
o = s.objects["Baked hair cards"]
m = o.data.materials[0]
for l in m.node_tree.links:
    print(l.from_node.name, l.from_socket.name, "=>", l.to_node.name, l.to_socket.name)
for node in m.node_tree.nodes:
    if node.type == "MATH":
        print(node.name, node.operation, [p.default_value for p in node.inputs])
for name in ("Image_0", "Image_1", "Image_5", "Image_6"):
    img = bpy.data.images[name]
    arr = np.empty((img.size[1], img.size[0], 4), "f")
    img.pixels.foreach_get(arr.ravel())
    print(
        name,
        img.colorspace_settings.name,
        img.alpha_mode,
        np.percentile(arr.reshape(-1, 4), [0, 25, 50, 75, 100], axis=0),
    )
    print(str(img.packed_file.data[:6]))
    fn = {"Image_0": "hair.png", "Image_5": "eye_right.png", "Image_6": "eye_left.png"}.get(name)
    if fn:
        (P / fn).write_bytes(img.packed_file.data)
m = o.data
uv = np.load(P / "hair.npz")["uv"]
lu = np.empty((len(m.loops), 2), "f")
li = np.empty(len(m.loops), np.int32)
m.loops.foreach_get("vertex_index", li)
m.uv_layers.active.data.foreach_get("uv", lu.ravel())
print("seams", np.count_nonzero(np.abs(uv[li] - lu) > 1e-6), uv.min(0), uv.max(0))

print([(c.name, c.domain, c.data_type) for c in m.color_attributes])
for c in m.color_attributes:
    a = np.empty((len(c.data), 4), "f")
    c.data.foreach_get("color", a.ravel())
    if c.domain == "CORNER":
        t = np.empty((len(m.vertices), 4), "f")
        t[li] = a
        a = t
    print("Card vertex RGBA", c.name, a.min(0), a.max(0), a.mean(0))
    np.save(P / "hair_rgba.npy", a)
