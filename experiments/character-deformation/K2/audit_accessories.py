"""冷开工程，逐帧核实附件和身体的相对位置。"""

import bpy, numpy as np, os, json
from pathlib import Path

os.chdir(Path(__file__).resolve().parent)
s = bpy.context.scene
names = np.load("data/actions.npz")["names"]
out = {}
for tag in ["K2"]:
    bpy.data.collections[tag].hide_viewport = False
    for i, n in enumerate(names[1:], 2):
        s.frame_set(i)
        bpy.context.view_layer.update()
        a = np.load("webdata/" + tag + "-" + n + ".npz")
        for k in a.files:
            if k == "Body":
                continue
            ob = bpy.data.objects[tag + "." + k].evaluated_get(bpy.context.evaluated_depsgraph_get())
            M = np.array(ob.matrix_world)
            v = np.empty_like(a[k])
            ob.data.vertices.foreach_get("co", v.ravel())
            p = v @ M[:3, :3].T + M[:3, 3]
            e = np.linalg.norm(p[:, [0, 2, 1]] * [1, 1, -1] - a[k], axis=1) * 1000
            out[tag + "-" + n + "-" + k] = round(float(e.max()), 5)
print("largest", sorted(out.items(), key=lambda x: x[1])[-10:])
Path("checks/attachments.json").write_text(json.dumps(out, indent=2))
assert max(out.values()) < 0.05
