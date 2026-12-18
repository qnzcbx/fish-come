"""从实验室提取真实蒙皮三角面，再用 Blender BVH 检查相交。"""

import sys, json, base64
from pathlib import Path
import numpy as np

root = Path(".cache/figure-bvh")
root.mkdir(exist_ok=True, parents=True)


def capture():
    from verify import browser, sync_playwright, url

    with sync_playwright() as pw:
        b = browser(pw, "mx")
        p = b.new_page(viewport=dict(width=560, height=540))
        p.goto(url + "body-lab.html?model=base&clean", wait_until="networkidle")
        p.wait_for_function("!!window.studio")
        for i, (pose, t, model) in enumerate(
            [
                (0, 0, "base"),
                (0, 1.3, "base"),
                (0, 4.7, "base"),
                (1, 0, "base"),
                (2, 0, "base"),
                (2, 1.5, "base"),
                (2, 2.05, "base"),
                (14, 0, "base"),
                (16, 0.98, "base"),
                (16, 0, "base"),
                (5, 0, "base"),
                (9, 0, "base"),
                (0, 0, "angler"),
                (16, 0, "angler"),
                (1, 0, "angler"),
                *((1, t, "angler") for t in [3, 4.3, 4.5, 4.9, 5.1, 5.6]),
                *((2, t, "angler") for t in [3, 4, 5]),
                (14, 0, "angler"),
                (16, 1.37, "base"),
                (16, 1.68, "base"),
                (16, 1.85, "base"),
                (16, 2.12, "base"),
                (1, 1.5, "base"),
                (1, 2.25, "base"),
                (16, 1.82, "angler"),
                (16, 2.11, "angler"),
                (0, 4.7, "angler"),
                (1, 2.25, "angler"),
                (1, 2.05, "angler"),
                (1, 2.36, "angler"),
                (1, 2.12, "base"),
                (1, 2.45, "base"),
                (16, 2.28, "base"),
                (16, 1.18, "base"),
                # 外展上行、下降和折返处，按实验室实际时间采集。
                *(
                    (2, t, "base")
                    for t in [2, 3, 3.25870813, 3.5, 4, 4.5, 5, 5.5, 0.5, 0.74129187, 1]
                ),
            ]
        ):
            if "--cuff" in sys.argv and (
                model != "angler"
                or pose not in (0, 1, 14, 16, 2)
                or (pose == 1 and t not in (0, 4.5))
            ):
                continue
            data = p.evaluate(
                """async ([pose,t,model])=>{
              const s=studio
              await s.show({pose,t,model})
              const out={}
              function pack(a){
                const u=new Uint8Array(a.buffer)
                let z=''
                for(let i=0;i<u.length;i+=16384)z+=String.fromCharCode(...u.subarray(i,i+16384))
                return btoa(z)
              }
              for(const m of s.meshes)if(m.visible&&!/^Ear/.test(m.name)&&(model==='base'||/^(Pants|Arms|Shirt)$/.test(m.name))){
                 const g=m.geometry,a=new Float32Array(g.attributes.position.count*3),q=s.cam.position.clone()
                 for(let i=0;i<a.length/3;i++)m.getVertexPosition(i,q).applyMatrix4(m.matrixWorld).toArray(a,i*3)
                 out[m.name]=[pack(a),pack(new Int32Array(g.index.array))]
              }
              return out
            }""",
                [pose, t, model],
            )
            (root / f"{i}.json").write_text(
                json.dumps(dict(data=data, pose=pose, t=t, model=model))
            )
        b.close()


def check():
    from mathutils.bvhtree import BVHTree

    results = []
    for file in sorted(root.glob("[0-9]*.json"), key=lambda x: int(x.stem)):
        o = json.loads(file.read_text())
        if "--cuff" in sys.argv and (
            o["model"] != "angler"
            or o["pose"] not in (0, 1, 14, 16, 2)
            or (o["pose"] == 1 and o["t"] not in (0, 4.5))
        ):
            continue
        vertices = []
        faces = []
        labels = []
        n = 0
        for label, (a, b) in o.pop("data").items():
            v = np.frombuffer(base64.b64decode(a), "f").reshape(-1, 3) * 1000
            f = np.frombuffer(base64.b64decode(b), "i").reshape(-1, 3)
            vertices.append(v)
            faces.append(f + n)
            labels.extend([label] * len(f))
            n += len(v)
        v = np.concatenate(vertices)
        f = np.concatenate(faces)
        # 材质、UV 岛之间有公共边，合并相同位置的点后排除相邻面。
        _, ids = np.unique(np.round(v, 3), axis=0, return_inverse=True)
        ids = ids.reshape(-1)[f]
        tree = BVHTree.FromPolygons(v.tolist(), f.tolist(), all_triangles=True)
        hits = {}
        for i, j in tree.overlap(tree):
            if (
                (o["model"] == "angler" and "Arms" not in (labels[i], labels[j]))
                or i >= j
                or not set(ids[i]).isdisjoint(ids[j])
            ):
                continue
            k = "/".join(sorted([labels[i], labels[j]]))
            hits.setdefault(k, []).append(v[f[[i, j]]].mean(axis=(0, 1)))
        for k, x in hits.items():
            pts = np.rint(x).astype(int)
            hits[k] = dict(
                pairs=len(x), lo=pts.min(axis=0).tolist(), hi=pts.max(axis=0).tolist()
            )
        print(o, hits, flush=True)
        results.append(dict(**o, hits=hits))
    out = Path("artifacts/05-A-study/intersections.json")
    if "--cuff" in sys.argv:
        out = out.with_name("cuff.json")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(results, indent=2))


if "bpy" in sys.modules:
    check()
else:
    capture()
