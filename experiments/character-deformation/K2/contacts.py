"""只读检测器。相交三角对不是穿透深度；眼睑与角膜、口内黏膜允许接触。"""

from pathlib import Path
import os, numpy as np, json
from mathutils.bvhtree import BVHTree

os.chdir(Path(__file__).resolve().parent)


def tree(v, f):
    i, k = np.unique(f, return_inverse=True)
    return BVHTree.FromPolygons(v[i].tolist(), k.reshape(-1, 3).tolist(), all_triangles=True)


def overlap(a, b):
    return len(a.overlap(b))


out = {}
G = np.load("data/groups.npz")
for tag in ["K0", "K2"]:
    q = np.load("k0/base.npz" if tag == "K0" else "data/" + tag + ".npz")
    f = q["f"]

    def part(*keys):
        return f[np.isin(f, np.concatenate([G[k] for k in keys])).all(1)]

    if tag == "K0":
        skinf = f[q["v"][f, 1].mean(1) > 1.6]
        mouth = skinf[(q["v"][skinf, 1].mean(1) < 1.692) & (q["v"][skinf, 2].mean(1) > 0.087)]
        eyef = np.load("k0/eye.npz")["f"]
        lashf = np.load("k0/lash.npz")["f"]
        teethf = np.load("k0/teeth.npz")["f"]
    else:
        skinf = part("skin_exterior")
        mouth = part("upper_lip", "lower_lip")
        eyef = part("eye_exteriors")
        teethf = part("teeth")
        lashf = np.load("data/" + tag + "-blender.npz")["Lash_f"]
    for n in "rest half blink hint smile open left right nod".split():
        a = np.load(f"k0/{n}.npz" if tag == "K0" else f"data/{tag}-{n}.npz")
        v = a["v"]
        lv = np.load(f"webdata/{tag}-{n}.npz")["Lash"]
        skin = tree(v, skinf)
        eye = tree(a["eye"] if tag == "K0" else v, eyef)
        teeth = tree(a["teeth"] if tag == "K0" else v, teethf)
        lash = tree(lv, lashf)
        row = dict(
            lash_eye=overlap(lash, eye),
            lash_skin=overlap(lash, skin),
            eye_skin=overlap(eye, skin),
            teeth_lip=overlap(teeth, tree(v, mouth)),
        )
        if tag != "K0":
            row["tongue_lip"] = overlap(tree(v, part("tongue")), tree(v, mouth))
            row["teeth_tongue"] = overlap(teeth, tree(v, part("tongue")))
            row["iris_delta_mm"] = (
                (
                    1000
                    * (
                        v[G["pupils"]].mean(0)
                        - np.load("data/" + tag + "-rest.npz")["v"][G["pupils"]].mean(0)
                    )
                )
                .round(3)
                .tolist()
            )
        out[tag + "-" + n] = row
        if n in ["rest", "blink", "smile", "left", "open"]:
            print(tag, n, row, flush=True)
Path("checks/contacts.json").write_text(json.dumps(out, indent=2))
