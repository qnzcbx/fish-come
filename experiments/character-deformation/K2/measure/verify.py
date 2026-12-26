"""将复测和同源性验证写入简表，逐个文件核对实际审阅输入。"""

from pathlib import Path
import json, csv, hashlib
import numpy as np
from body import P, R, save


def read(path):
    return Path(path).read_text("utf8")


# 与 K0 初次导出时的扫描、人物指纹逐项核对，保留完整人体的唯一有效母版。
master = R.parent / "models" / "J6-R10"
history = {}
expected_files = {
    "scan.npz": "c2485ec1572b7cd15bc541391bbecc6bf5c1a0f3244b685d3eb64d02dd9ed836",
    "checks/original.json": "0fade2444ad315360ce554722f9d09d6ec3f1f45771719cf324c37901fd0a4cc",
}
for filename, expected in expected_files.items():
    digest = hashlib.sha256((master / filename).read_bytes()).hexdigest()
    assert digest == expected, filename
    history[filename] = {master.name: digest}
raw = json.loads(read(master / "checks/original.json"))


def check(which, src):
    v = np.load(src)["v"]
    pos = np.stack([v[:, 0], -v[:, 2], v[:, 1]], axis=1)
    actual = hashlib.sha256(np.round(pos * 1000, 3).astype("f").tobytes()).hexdigest()
    expected = raw[which]
    return dict(match=expected[1] == actual, vertices=len(pos), expected=expected[1], actual=actual)


history["rest_full_mesh"] = check("Fitted body", R / "k0/rest.npz")
assert history["rest_full_mesh"]["match"]
base = np.load(R / "k0/base.npz")
assert len(base["v"]) == 56742 and len(base["names"]) == 1185
assert np.allclose(base["weights"].sum(1), 1, atol=1e-6)
history["skeleton"] = {
    "bone_count": len(base["names"]),
    "weight_sum_max_err": float(np.max(np.abs(base["weights"].sum(1) - 1))),
    "max_influences": base["ids"].shape[1],
}
history["pose"] = {}
for path in (R / "k0").glob("*.npz"):
    a = np.load(path)
    if "joints" not in a:
        continue
    assert np.array_equal(base["f"], a["f"])
    assert np.isfinite(a["v"]).all()
    history["pose"][path.stem] = {}
    for k in ["hair", "eye", "brow", "lash", "shorts", "teeth"]:
        assert a[k].shape == base[k].shape == np.load(R / f"k0/{k}.npz")["v"].shape
        history["pose"][path.stem][k + "_max_delta_mm"] = float(
            np.linalg.norm(a[k] - base[k], axis=1).max() * 1000
        )
assert len(history["pose"]) == 19
for label in ("left", "right"):
    assert history["pose"][label]["eye_max_delta_mm"] > 4
save(P / "provenance.json", history)
print("K0", history["rest_full_mesh"])
for pose in ("", "-rest"):
    arr = [json.loads(read(P / (k + pose + ".json"))) for k in ("K0", "K2")]
    with (P / ("metrics" + pose + ".csv")).open("w", encoding="utf-8-sig", newline="") as f:
        out = csv.writer(f)
        out.writerow(["项目", "单位", "K0", "K2", "K2−K0"])
        for k, lab in arr[0]["labels"].items():
            a, b = (row["metrics"][k] for row in arr)
            out.writerow([lab, arr[0]["units"][k], a, b, round(b - a, 3)])
if (P / "K2-motion.json").exists():
    mo = json.loads(read(P / "motion.json"))
    with (P / "motion.csv").open("w", encoding="utf-8-sig", newline="") as f:
        out = csv.writer(f)
        out.writerow(
            [
                "姿态",
                "版本",
                "非共点相交三角对",
                "相交相关三角面积合计 mm²",
                "左肘屈曲 °",
                "左上臂投影环面积变化 %",
                "左肘投影环面积变化 %",
                "左前臂投影环面积变化 %",
                "左腕投影环面积变化 %",
                "左大腿投影环面积变化 %",
            ]
        )
        for a in mo["K0"]["pose"]:
            for k in ["K0", "K2"]:
                s = mo[k]["pose"][a]
                h = s["self_intersection"]
                out.writerow(
                    [
                        a,
                        k,
                        h["nonadjacent_pairs"],
                        h["participating_tri_area_mm2"],
                        s["left_elbow_flexion_deg"],
                    ]
                    + [
                        s["material_ring_area_delta_pct"]["left_" + n]
                        for n in ("upper_arm", "elbow", "forearm", "wrist", "thigh")
                    ]
                )
