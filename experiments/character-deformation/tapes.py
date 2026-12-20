"""以同一算法取 D/H 的体表截面及骨段距离，单位厘米。"""

from pathlib import Path
import subprocess, json
import numpy as np
import bpy

here = Path(__file__).resolve().parent


def measure(p, joints):
    def center(n):
        return np.array(joints[n])

    def distance(a, b):
        return np.linalg.norm(center(a) - center(b))

    def tape(p, y, half, thickness=0.005):
        q = p[(abs(p[:, 1] - y) <= thickness) & (abs(p[:, 0]) < half)][:, [0, 2]]

        # 凸包近似拉紧的卷尺，不沿脊柱沟和臀沟深入
        def side(q):
            path = []
            for pt in q:
                while len(path) > 1:
                    a, b = path[-2], path[-1]
                    if (b[0] - a[0]) * (pt[1] - b[1]) > (pt[0] - b[0]) * (b[1] - a[1]):
                        break
                    path.pop()
                path.append(pt)
            return path[:-1]

        x = sorted(q.tolist())
        hull = np.array(side(x) + side(x[::-1]))
        return np.linalg.norm(hull - np.roll(hull, 1, axis=0), axis=1).sum()

    vals = {
        a: distance(a, b)
        for a, b in [
            ("upper", "lower"),
            ("lower", "wrist"),
            ("wrist", "mcp"),
            ("thigh", "knee"),
            ("knee", "foot"),
        ]
    }
    vals.update(
        shoulder=center("upper")[0] * 2,
        axle=center("upper")[1],
        pelvis=center("thigh")[1],
    )
    for name, h, lim in [
        ("chest", 1.357, 0.17),
        ("waist", 1.15, 0.147),
        ("hip", 0.951, 0.17),
    ]:
        vals[name] = tape(p, h, lim, 0.012)
    vals["top"] = p[:, 1].max()
    return {k: round(float(v) * 100, 2) for k, v in vals.items()}


if __name__ == "__main__":
    bpy.ops.wm.open_mainfile(filepath=str(here / "models/D185.blend"), load_ui=False)
    rig = bpy.data.objects["Angler"]
    skin = bpy.data.objects["Skin"]

    def xyz(a):
        return [a[0], a[2], -a[1]]

    names = ["upper", "lower", "wrist", "mcp", "thigh", "knee", "foot"]
    d = [xyz(v.co) for v in skin.data.vertices]
    joint = {
        k: xyz(rig.data.bones[n + "L"].head_local)
        for k, n in zip(
            names, ["Upper", "Fore", "Hand", "D31", "Thigh", "Shin", "Foot"]
        )
    }
    result = {"D": measure(np.array(d), joint)}
    buf = subprocess.check_output(["node", str(here / "local-h185.mjs"), "--measure"])
    h = np.frombuffer(buf, dtype="<f4").reshape(-1, 3)
    result["H"] = measure(h[len(names) :], dict(zip(names, h)))
    print(json.dumps(result), flush=True)
    if "H" in result:
        (here / "e-tapes.json").write_text(
            json.dumps(result, indent=2) + "\n", encoding="utf8"
        )
