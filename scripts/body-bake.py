"""从 MakeHuman CC0 基模量取关节和胸围截面。只输出制版尺寸，原模型留在缓存。"""

import hashlib
import json
from pathlib import Path
from urllib.request import urlopen
import numpy as np

root = Path(".cache/hands")
root.mkdir(exist_ok=True, parents=True)
base = "https://raw.githubusercontent.com/makehumancommunity/makehuman/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/"


def source(path, expected):
    file = root / ("mh-" + path.split("/")[-1])
    data = (
        file.read_bytes() if file.exists() else urlopen(base + path, timeout=60).read()
    )
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(path)
    if not file.exists():
        file.write_bytes(data)
    return data.decode()


obj = source(
    "3dobjs/base.obj",
    "8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c",
)
rig = json.loads(
    source(
        "rigs/default.mhskel",
        "99f179bce0aa850b45d4191a1d0d234c5851f881c057439470ded3bddf729a24",
    )
)
weights = json.loads(
    source(
        "rigs/default_weights.mhw",
        "0f3641d651ae3d00ad6b4ccee43142edb109d3bd909d27d9e4139ef1beed8625",
    )
)["weights"]
vertices = (
    np.array([l.split()[1:4] for l in obj.splitlines() if l.startswith("v ")], float)
    * 100
)
faces = np.array(
    [
        [int(t.split("/")[0]) - 1 for t in l.split()[1:]]
        for l in obj.split("g body")[1].split("g ")[0].splitlines()
        if l.startswith("f ")
    ]
)
assert faces.shape == (13378, 4)


def joint(name):
    return vertices[rig["joints"][rig["bones"][name]["head"]]].mean(0)


eye = (joint("eye.L") + joint("eye.R")) * 0.5


# 视点由眼球中心前移到眼表。原模面向正 Z，转换到朝向负 Z 的人体空间。
def local(p):
    return (p - eye - [0, 0, 25]) * [-1, 1, -1]


measure = {
    k: local(joint(k)).round(2).tolist()
    for k in rig["bones"]
    if k.startswith(
        (
            "neck",
            "spine",
            "clavicle",
            "shoulder",
            "upperarm",
            "lowerarm",
            "wrist",
            "eye",
        )
    )
}


def length(a, b):
    return float(np.linalg.norm(joint(a + ".L") - joint(b + ".L")))


upper = length("upperarm01", "lowerarm01")
fore = length("lowerarm01", "wrist")
# 对脸、头发辅助体、手臂等非躯干影响先按权重排除，再与身体四边面的边求交。
influence = np.zeros(len(vertices))
for key, group in weights.items():
    if key.startswith(("spine", "clavicle", "breast", "neck", "root", "shoulder")):
        for i, w in group:
            influence[i] += w
edges = np.unique(
    np.sort(np.stack([faces.ravel(), np.roll(faces, -1, 1).ravel()], axis=1), axis=1),
    axis=0,
)
a, b = local(vertices[edges[influence[edges].mean(1) > 0.42]]).transpose(1, 0, 2)
sections = []
for h in range(160, 641, 20):
    hit = (a[:, 1] > -h) != (b[:, 1] > -h)
    u, v = a[hit], b[hit]
    t = (-h - u[:, 1]) / (v[:, 1] - u[:, 1])
    p = u + (v - u) * t[:, None]
    if len(p) < 4:
        continue
    sections.append(
        [
            h,
            *np.round(
                [np.percentile(abs(p[:, 0]), 98), *np.percentile(p[:, 2], [2, 98])], 1
            ).tolist(),
        ]
    )
# 按现有手臂长度适配成年体型。保留前后厚度的变化，增加成衣松量。
half = abs(measure["upperarm01.L"][0])
ratio = (298 / upper + 250 / fore) * 0.5
width = round(half * min(1.125, ratio), 1)
chest = next(s for s in sections if s[0] == 320)
pattern = dict(
    span=width,
    shoulder=round(-measure["upperarm01.L"][1], 1),
    neck=round(-measure["neck01"][1], 1),
    depth=round((chest[3] - chest[2]) * 0.5 + 13, 1),
    spine=round(measure["spine01"][2] - 50, 1),
    sections=[
        [h, round(min(171, max(143, x * 1.04 + 18)), 1), round((z - f) * 0.5 + 14, 1)]
        for h, x, f, z in sections
        if h >= 320 and h % 40 == 0
    ],
)
report = dict(
    verts=len(vertices),
    quads=len(faces),
    bones=len(rig["bones"]),
    groups=len(weights),
    joints=measure,
    upper=upper,
    fore=fore,
    sections=sections,
    pattern=pattern,
)
(root / "body-measurements.json").write_text(
    json.dumps(report, indent=2), encoding="utf8"
)
out = Path("src/body/pattern.json")
out.parent.mkdir(exist_ok=True, parents=True)
out.write_text(json.dumps(pattern, indent=2) + "\n", encoding="utf8")
print(upper, fore, pattern)
