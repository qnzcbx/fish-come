"""在渲染器拆点之前核对边界的属性，检查按位置压缩会丢掉的法线。"""

from pathlib import Path
import json, numpy as np

here = Path(__file__).resolve().parent


def read(f):
    buf = f.read_bytes()
    n = int.from_bytes(buf[12:16], "little")
    g = json.loads(buf[20 : 20 + n])

    def get(a):
        a = g["accessors"][a]
        width = {"VEC3": 3, "VEC4": 4, "SCALAR": 1}[a["type"]]

        def part(s, n, w, t):
            offset = (
                28
                + lenChunk
                + g["bufferViews"][s["bufferView"]].get("byteOffset", 0)
                + s.get("byteOffset", 0)
            )
            return np.frombuffer(
                buf,
                {5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}[t],
                n * w,
                offset,
            ).reshape(n, w)

        v = (
            np.zeros((a["count"], width))
            if "bufferView" not in a
            else part(a, a["count"], width, a["componentType"]).copy()
        )
        if "sparse" in a:
            s = a["sparse"]
            v[
                part(s["indices"], s["count"], 1, s["indices"]["componentType"]).ravel()
            ] = part(s["values"], s["count"], width, a["componentType"])
        return v

    lenChunk = n
    body = next(m for m in g["meshes"] if m["name"] == "Skin")
    names = body["extras"]["targetNames"]
    meshes = {g["materials"][p["material"]]["name"]: p for p in body["primitives"]}

    def compare(a, b):
        l, r = [meshes[k] for k in [a, b]]

        def attr(p, k):
            return get(p["attributes"][k])

        def keys(p):
            return {v.tobytes(): i for i, v in enumerate(attr(p, "POSITION"))}

        kl, kr = keys(l), keys(r)
        shared = kl.keys() & kr.keys()
        if not shared:
            return {}
        I = [kl[k] for k in shared]
        J = [kr[k] for k in shared]

        def diff(x, y):
            return round(
                float(np.max(np.linalg.norm(x[I].astype(float) - y[J], axis=1))), 7
            )

        d = {
            k: diff(attr(l, k), attr(r, k)) for k in ["NORMAL", "JOINTS_0", "WEIGHTS_0"]
        }
        d["count"] = len(I)
        for n, u, v in zip(names, l["targets"], r["targets"]):
            for k in ["NORMAL", "POSITION"]:
                q = diff(get(u[k]), get(v[k]))
                if q > 0:
                    d[n + k] = q
        return d

    out = {
        a + b: compare(a, b)
        for a, b in [("Biceps", "Arms"), ("Biceps", "Body"), ("Body", "Neckline")]
    }
    out["normalOnly"] = {}
    for name, p in meshes.items():
        for n, t in zip(names, p["targets"]):
            norm = float(np.max(np.abs(get(t["NORMAL"]))))
            if norm > 1e-7 and np.max(np.abs(get(t["POSITION"]))) <= 1e-7:
                out["normalOnly"][name + "-" + n] = round(norm, 7)
    return out


if __name__ == "__main__":
    import sys

    # 候选模型仅写入自己的报告，不回填历史基线。
    candidate = "--e" in sys.argv
    paths = (
        sorted((here / "models").glob("E*.glb"))
        if candidate
        else [
            here.parents[1] / "art/figure/angler.glb",
            here.parents[1] / "art/figure/runtime/tall.glb",
            *sorted(
                p for p in (here / "models").glob("*.glb") if not p.name.startswith("E")
            ),
        ]
    )
    (here / ("e-seams.json" if candidate else "seams.json")).write_text(
        json.dumps({p.stem: read(p) for p in paths}, indent=2)
    )
