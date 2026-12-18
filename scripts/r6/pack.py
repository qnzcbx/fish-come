"""从已校正法线的 GLB 打包固定成衣版，不重算法线、索引和权重。"""

import json, struct, hashlib
from pathlib import Path
import numpy as np

root = Path("art/figure")
out = root / "runtime"
out.mkdir(exist_ok=True)
raw = (root / "angler.glb").read_bytes()
length = struct.unpack_from("<I", raw, 12)[0]
d = json.loads(raw[20 : 20 + length])
data = memoryview(raw)[28 + length :]
attrs = d["accessors"]
views = d["bufferViews"]


def values(i):
    a = attrs[i]
    s = a.get("sparse")
    v = s["values"] if s else a
    if "bufferView" not in v:
        return np.zeros((1, 3))
    return np.frombuffer(
        data,
        "<f4",
        3 * (s or a)["count"],
        views[v["bufferView"]].get("byteOffset", 0) + v.get("byteOffset", 0),
    ).reshape(-1, 3)


report = []
for mesh in d["meshes"]:
    for prim in mesh["primitives"]:
        name = (
            mesh["name"]
            if mesh["name"] != "Skin"
            else d["materials"][prim["material"]]["name"]
        )
        a = prim["attributes"]
        keys = mesh.get("extras", {}).get("targetNames", [])
        rows = [
            (
                k,
                *[
                    int((np.linalg.norm(values(t[f]), axis=1) > 1e-6).sum())
                    for f in ("POSITION", "NORMAL")
                ],
            )
            for k, t in zip(keys, prim.get("targets", []))
        ]
        report.append(
            dict(
                name=name,
                vertices=attrs[a["POSITION"]]["count"],
                triangles=attrs[prim["indices"]]["count"] // 3,
                active=rows,
            )
        )
    if mesh["name"] == "Skin":
        mesh["primitives"] = [
            p
            for p in mesh["primitives"]
            if d["materials"][p["material"]]["name"] in {"Arms", "Crown"}
        ]
        # 将头部独立为另一个对象，只裁掉两者的无效通道。
        head = mesh["primitives"].pop()
        assert d["materials"][head["material"]]["name"] == "Crown"
        node = next(n for n in d["nodes"] if n["name"] == "Skin")
        parent = next(
            n for n in d["nodes"] if d["nodes"].index(node) in n.get("children", [])
        )
        parent["children"].append(len(d["nodes"]))
        d["nodes"].append({**node, "name": "Crown", "mesh": len(d["meshes"])})
        d["meshes"].append(
            dict(
                name="Crown",
                primitives=[head],
                weights=mesh["weights"].copy(),
                extras=mesh["extras"].copy(),
            )
        )
    if "weights" in mesh:
        (p,) = mesh["primitives"]
        active = [
            i
            for i, t in enumerate(p["targets"])
            if any(abs(values(a)).max() > 1e-6 for a in t.values())
        ]
        for owner, k in [
            (mesh, "weights"),
            (mesh["extras"], "targetNames"),
            (p, "targets"),
        ]:
            owner[k] = [owner[k][i] for i in active]
        if not active:
            del mesh["weights"], p["targets"], mesh["extras"]["targetNames"]
# 引用重映射，保留稀疏索引、绑定矩阵、材质顺序和所有对齐要求。
payload = bytearray()
newA = []
newV = []
am = {}
vm = {}


def view(v):
    if "bufferView" not in v:
        return
    old = v["bufferView"]
    if old not in vm:
        a = views[old]
        offset = a.get("byteOffset", 0)
        vm[old] = len(newV)
        newV.append({**a, "byteOffset": len(payload)})
        payload.extend(data[offset : offset + a["byteLength"]])
        payload.extend(bytes(-len(payload) % 4))
    v["bufferView"] = vm[old]


def link(obj, key):
    i = obj[key]
    if i not in am:
        a = attrs[i]
        am[i] = len(newA)
        newA.append(a)
        view(a)
        if "sparse" in a:
            for k in ("indices", "values"):
                view(a["sparse"][k])
    obj[key] = am[i]


for skin in d["skins"]:
    link(skin, "inverseBindMatrices")
for m in d["meshes"]:
    for p in m["primitives"]:
        link(p, "indices")
        for a in [p["attributes"], *p.get("targets", [])]:
            for k in a:
                link(a, k)
d["accessors"] = newA
d["bufferViews"] = newV
d["buffers"] = [dict(byteLength=len(payload))]
meta = json.dumps(d, separators=(",", ":")).encode()
meta += b" " * (-len(meta) % 4)
target = out / "balanced.glb"
target.write_bytes(
    struct.pack(
        "<4sIIII", b"glTF", 2, 28 + len(meta) + len(payload), len(meta), 0x4E4F534A
    )
    + meta
    + struct.pack("<II", len(payload), 0x004E4942)
    + payload
)
folder = Path("artifacts/05-A-R6/architecture")
folder.mkdir(parents=True, exist_ok=True)
(folder / "pack.json").write_text(
    json.dumps(
        dict(
            original=report,
            files={
                str(p): [p.stat().st_size, hashlib.sha256(p.read_bytes()).hexdigest()]
                for p in [
                    root / "angler.glb",
                    root / "angler.blend",
                    *out.glob("*.glb"),
                ]
            },
        ),
        indent=1,
    )
)
print(len(raw), target.stat().st_size)
