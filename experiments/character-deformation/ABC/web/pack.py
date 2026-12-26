"""独立导出四个带发和皮肤的 GLB 与离线查看用的无损缓存。仅消费已求值的位置和三角面。"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import shutil
import sys, io
from PIL import Image
import struct
import subprocess
import zlib
from pathlib import Path

import numpy as np

WEB = Path(__file__).resolve().parent
ROOT = WEB.parent
OUT = ROOT / "webdata"
PROJECT = ROOT.parents[2]
sys.path.insert(0, str(ROOT))
from surface import parts, linear, MASK


def json_text(d):
    return json.dumps(d, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def normal(v, f):
    xyz = v.astype("d")
    tri = xyz[f]
    face = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    out = np.zeros_like(xyz)
    for j in range(3):
        np.add.at(out, f[:, j], face)
    length = np.linalg.norm(out, axis=1)
    ok = length > 1e-18
    out[ok] /= length[ok, None]
    out[~ok] = [0.0, 0.0, 1.0]
    return np.asarray(out, dtype="<f4")


def export(key, meshes, source, pose):
    scene = {"name": key, "nodes": []}
    doc = {
        "asset": {"version": "2.0", "generator": "鱼来 · 07 实接审阅"},
        "scene": 0,
        "scenes": [scene],
        "meshes": [],
        "nodes": [],
        "materials": [],
        "accessors": [],
        "bufferViews": [],
        "extras": {"source": source, "units": "m", "up": "+Y", "front": "+Z", "pose": pose},
    }
    binary = bytearray()

    def add(arr, kind, bounds=False):
        index = kind == "SCALAR" and np.issubdtype(arr.dtype,np.integer)
        values = np.ascontiguousarray(arr, dtype="<u4" if index else "<f4")
        assert np.isfinite(values).all()
        view = {
            "buffer": 0,
            "byteOffset": len(binary),
            "byteLength": values.nbytes,
            "target": 34963 if index else 34962,
        }
        desc = {
            "bufferView": len(doc["bufferViews"]),
            "count": len(values),
            "componentType": 5125 if index else 5126,
            "type": kind,
        }
        if bounds:
            desc.update(min=values.min(0).tolist(), max=values.max(0).tolist())
        doc["bufferViews"].append(view)
        doc["accessors"].append(desc)
        binary.extend(values.tobytes())
        return len(doc["accessors"]) - 1

    if pose == "assembled":
        # 使用发片原有的透明度。颜色由头发自身的顶点色提供。
        with Image.open(MASK) as tex:
            alpha = Image.new("RGBA",tex.size,"white")
            alpha.putalpha(tex.getchannel("A"))
        png = io.BytesIO()
        alpha.save(png,"PNG")
        encoded = png.getvalue()
        doc["bufferViews"].append(dict(buffer=0,byteOffset=0,byteLength=len(encoded)))
        binary.extend(encoded+b"\0"*(-len(encoded)%4))
        doc["images"]=[dict(bufferView=0,mimeType="image/png",name="D7 Hair Alpha")]
        doc["textures"]=[dict(source=0)]
    for i, (name, v, f, *detail) in enumerate(meshes):
        assert v.ndim == f.ndim == 2 and v.shape[1] == f.shape[1] == 3
        assert np.issubdtype(f.dtype, np.integer) and f.min() >= 0 and f.max() < len(v)
        base = [1.,1.,1.,1.] if detail else [.72,.715,.70,1.]
        roughness = dict(Body=.52, Iris=.22, Hair=.51, Strands=.48).get(name,.78)
        pbr = dict(metallicFactor=0,roughnessFactor=roughness,baseColorFactor=base)
        material = dict(name=name,doubleSided=True,pbrMetallicRoughness=pbr)
        n = normal(v, f)
        attrs = {"POSITION": add(v, "VEC3", True), "NORMAL": add(n, "VEC3")}
        if detail:
            m = detail[0]
            attrs["COLOR_0"]=add(linear(m["rgb"]),"VEC3")
            if name=="Hair":
                uv=m["uv"].copy()
                uv[:,1]=1-uv[:,1]
                attrs["TEXCOORD_0"]=add(uv,"VEC2")
                pbr["baseColorTexture"]={"index":0}
                material.update(alphaMode="MASK",alphaCutoff=.18)
            if name=="Body":
                labels = np.zeros(len(v),"f")
                labels[f.ravel()]=np.repeat(m["side"],3)
                attrs["_REGION"]=add(labels,"SCALAR")
        prim = {"attributes": attrs, "indices": add(f.ravel(), "SCALAR"), "material": i}
        doc["meshes"].append({"name": name, "primitives": [prim]})
        doc["nodes"].append({"name": name, "mesh": i})
        doc["materials"].append(material)
        scene["nodes"].append(i)
    doc["buffers"] = [{"byteLength": len(binary)}]
    encoded = json_text(doc).encode("utf8")
    encoded += b" " * (-len(encoded) % 4)
    header = struct.pack("<4sIII4s", b"glTF", 2, 28 + len(encoded) + len(binary), len(encoded), b"JSON")
    return header + encoded + struct.pack("<I4s", len(binary), b"BIN\0") + binary


def geometry(blob):
    # 07 旧导出及本页导出均为单一缓冲区，每个网格只有一个三角图元。
    tag, version, size, n, kind = struct.unpack_from("<4sIII4s", blob)
    assert tag == b"glTF" and version == 2 and size == len(blob) and kind == b"JSON"
    data = json.loads(blob[20 : 20 + n])
    buf = memoryview(blob)[28 + n :]
    assert len(buf) == data["buffers"][0]["byteLength"]

    def attr(k):
        a = data["accessors"][k]
        view = data["bufferViews"][a["bufferView"]]
        dt = {5125: "<u4", 5126: "<f4"}[a["componentType"]]
        return np.frombuffer(buf, dtype=dt, offset=view["byteOffset"], count=view["byteLength"] // 4).reshape(
            -1, 3
        )

    for mesh in data["meshes"]:
        p = mesh["primitives"][0]
        yield attr(p["attributes"]["POSITION"]), attr(p["indices"]), attr(p["attributes"]["NORMAL"])


def inspect(blob, meshes):
    # 从二进制回读坐标与索引，逐项比对源网格。双精度输入另记 float32 舍入误差。
    stats = {}
    for (vert, tri, norm), (name, v, f, *_) in zip(geometry(blob), meshes, strict=True):
        assert np.array_equal(v.astype("<f4"), vert) and np.array_equal(f, tri)
        assert np.max(abs(np.linalg.norm(norm, axis=1) - 1)) < 1e-5
        stats[name] = {
            "vertices": len(v),
            "triangles": len(f),
            "indices_exact": True,
            "max_abs_position_error_m": float(abs(v.astype("d") - vert).max()),
            "positions_f32_sha256": sha(vert.tobytes()),
            "triangles_u32_sha256": sha(tri.tobytes()),
        }
    return stats


def build():
    modules = PROJECT / "node_modules"
    cli = next((modules / ".pnpm").glob("@esbuild+win32-x64@*/node_modules/@esbuild/win32-x64/esbuild.exe"), None)
    cli = cli or shutil.which("esbuild")
    if not cli:
        raise RuntimeError("请先安装项目 pnpm 依赖")
    subprocess.run(
        [str(cli), "main.js", "--bundle", "--target=es2020", "--format=iife", "--minify", "--outfile=viewer.js"],
        cwd=WEB,
        check=True,
    )
    shutil.copyfile(modules / "three/LICENSE", WEB / "THREE-LICENSE.txt")


def package():
    OUT.mkdir(exist_ok=True)
    snapshots, verification, bands, protected_counts = {}, {}, {}, {}

    def add(key, pose, meshes, source):
        blob = export(key, meshes, source, pose)
        if pose == "assembled":
            path = OUT / (key + ".glb")
            path.write_bytes(blob)
            blob = path.read_bytes()
        verification[key] = {
            "source": source,
            "pose": pose,
            "bytes": len(blob),
            "sha256": sha(blob),
            "meshes": inspect(blob, meshes),
        }
        payload = base64.b64encode(zlib.compress(blob, 3)).decode("ascii")
        assert zlib.decompress(base64.b64decode(payload)) == blob
        snapshots[key] = payload
        print(key, len(blob), verification[key]["meshes"][meshes[0][0]]["max_abs_position_error_m"])

    for body in ("K0", "K2"):
        for head in "AC":
            key = body + "-" + head
            source = "data/" + key + ".npz"
            with np.load(ROOT / source) as z:
                pieces=parts(key)
                add(key, "assembled", [(k,m["v"],m["f"],m) for k,m in pieces.items()], source)
                add(key + "-original", "aligned_head", [("Head", z["head"], z["head_f"])], source)
                mask = np.asarray(z["transition"], dtype=np.uint8)
                assert len(mask) == len(z["v"]) and mask.ndim == 1 and mask.max() == 1
                bands[key] = base64.b64encode(mask.tobytes()).decode("ascii")
                verification[key]["transition_vertices"] = int(mask.sum())
                # 两个 GLB 均经过位置和索引回读。对保留头面逐点检验，不另作配准或缩放。
                locked = z["protected"]
                which = z["mapping"][locked]
                assert locked.dtype == bool and len(locked) == len(z["head"])
                assert len(which) > 0 and which.min() >= 0 and which.max() < len(z["v"])
                assert np.array_equal(z["v"][which], z["head"][locked])
                protected_counts[key] = len(which)
                verification[key]["protected_vertices"] = len(which)
                verification[key]["protected_position_error_m"] = float(
                    abs(z["v"][which] - z["head"][locked]).max()
                )
                # 与存档原始 07 GLB 独立比对。只减去整体平移，禁止缩放、旋转或重新拟合。
                original = ROOT / "originals" / ("07-" + head + ".glb")
                ((xyz, faces, _),) = geometry(original.read_bytes())
                assert np.array_equal(faces, z["head_f"])
                diff = (z["head"].astype("d") - xyz) * 1000.0
                shift = np.median(diff, axis=0)
                delta = np.linalg.norm(diff - shift, axis=1).max()
                assert delta < 0.001
                verification[key]["original_07"] = {
                    "source": original.relative_to(ROOT).as_posix(),
                    "triangle_indices_exact": True,
                    "translation_mm": shift.tolist(),
                    "max_residual_mm": float(delta),
                }
    (WEB / "data.js").write_text(
        "window.abcMeshes="
        + json_text(snapshots)
        + ";window.abcBands="
        + json_text(bands)
        + ";window.abcProtected="
        + json_text(protected_counts)
        + ";\n",
        encoding="utf8",
    )
    (OUT / "validation.json").write_text(json.dumps(verification, indent=2, ensure_ascii=False), encoding="utf8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--assets-only", action="store_true", help="使用已有的本地渲染器")
    parser.add_argument("--build-only", action="store_true", help="仅打包本地渲染器")
    args = parser.parse_args()
    if not args.assets_only:
        build()
    if not args.build_only:
        package()
