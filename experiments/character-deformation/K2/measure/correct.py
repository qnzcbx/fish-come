"""给 K2 记录独立的姿态修正增量。Blender 后台运行，输入为叠加动作修正前的 K2 独立姿态。"""

from pathlib import Path
import sys, numpy as np, json, time
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from motion import P, geometry, norm, unit, save, actions

dest = P / "corrections"
source = dest / "input"
if not (source / "K2.npz").is_file():
    raise FileNotFoundError("请先在项目 GNM 环境运行 bake.py --uncorrected")
v0, f0, j0, _ = geometry(source / "K2.npz")
rig = np.load(source / "rig.npz")
names = rig["joint_names"]
w = rig["skinning_weights"].astype(float)


def group(prefixes):
    return w[[s.startswith(prefixes) for s in names]].sum(0)


body = (v0[f0, 1].mean(1) > 500) & (v0[f0, 1].mean(1) < 1585)
f = f0[body]
# 只计算身体有碰撞可能的连通邻接。四边面给出无对角线的邻接以免平滑偏向。
quads = np.load(source / "K2.npz")["quads"]
edges = np.stack((quads, np.roll(quads, -1, 1)), -1).reshape(-1, 2)
edges = edges[(v0[edges, 1].min(1) > 425) & (v0[edges, 1].max(1) < 1620)]
idx = np.unique(edges)
lookup = np.full(len(v0), -1, int)
lookup[idx] = np.arange(len(idx))
fc = lookup[f]
assert fc.min() >= 0
u, b = lookup[edges].T
degree = np.bincount(u, minlength=len(idx))
assert degree.min() > 0


def avg(x):
    if x.ndim == 1:
        return np.bincount(u, weights=x[b], minlength=len(idx)) / degree
    return np.stack([avg(t) for t in x.T], 1)


def smooth(x, n):
    for _ in range(n):
        x = x * 0.4 + 0.6 * avg(x)
    return x


def spread(x, n):
    for _ in range(n):
        x = x.copy()
        np.maximum.at(x, u, x[b])
    return x


def hits(v):
    tree = BVHTree.FromPolygons((v * 0.001).tolist(), fc.tolist(), all_triangles=True)
    o = np.asarray(tree.overlap(tree), dtype=np.int32).reshape(-1, 2)
    o = o[o[:, 0] < o[:, 1]]
    return o[~(fc[o[:, 0], :, None] == fc[o[:, 1], None, :]).any((1, 2))]


def ease(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def field(j, v, act):
    corr = np.zeros_like(v0)
    palm = np.zeros_like(v0)
    # 轻度反向推开相对表面，随后仅在碰撞环上平滑。上肢旋转较大时沿屈曲角平分面法线分离。
    for side, sign in [("left_", 1), ("right_", -1)]:

        def W(*prefix):
            return group(tuple(side + a for a in prefix))

        def J(n):
            return j[side + n]

        a, e, h = map(J, ["arm", "elbow", "hand"])
        hip, k, ft = map(J, ["leg", "knee", "foot"])
        u = unit(e - a)
        l = unit(h - e)
        up = W("arm")
        lo = W("elbow")
        arm = up + lo + W("hand")
        starboard = np.array([sign, 0.0, 0.0])
        is_side = ease((sign * v0[:, 0] - 45) / 85)
        sep = unit(starboard + np.array([0, 0, u[2] * 0.4]))
        n = unit(u + l)
        d = norm(v - e)
        corr += np.outer(
            (2 * ease((arm - 0.22) / 0.56) - 1) * is_side * ease((258 - norm(v - a)) / 100), sep
        )
        corr += np.outer((2 * ease((lo - 0.18) / 0.64) - 1) * ease((130 - d) / 58), n)
        torso = unit(hip - j["neck"])
        thigh = unit(k - hip)
        shin = unit(ft - k)
        leg = W("leg")
        calf = W("knee")
        inner = ease((sign * v0[:, 0] + 12) / 24)
        corr += np.outer(
            (2 * ease((leg - 0.17) / 0.66) - 1) * inner * ease((210 - norm(v - hip)) / 60),
            unit(torso + thigh),
        )
        corr += np.outer(
            (2 * ease((calf - 0.17) / 0.66) - 1) * ease((120 - norm(v - k)) / 54), unit(thigh + shin)
        )
        # 手掌着大腿的动作中，适度引导手背远离腿面，前臂向肘部渐消。
        if act == "sit" or act == "seewatch" and sign < 0:
            hmix = ease(((v - e) @ l - 56) / 242) * arm
            palm[:, 1] += hmix * (17.5 if act == "sit" else 8.5)
    return corr, palm


def cook(act):
    path = source / ("K2-" + act + ".npz") if act != "base" else None
    v, _, j, _ = geometry(source / "K2.npz", path)
    if act == "base":
        return np.zeros_like(v), dict(initial=0, final=0, max_mm=0)
    corr, palm = field(j, v, act)
    x = v[idx] + palm[idx]
    field_dir = smooth(corr[idx], 3)
    begin = hits(v[idx])
    hh = hits(x)
    hist = [len(begin), len(hh)]
    for i in range(28):
        if not len(hh):
            break
        active = np.unique(fc[hh])
        # 热扩散得到局部平滑的权重，肩肘交界处保留连续的切向。
        a = np.zeros(len(idx))
        a[active] = 1
        influence = smooth(spread(a, 2), 7)
        influence *= ease((1590 - v0[idx, 1]) / 55)
        proposal = field_dir * (1.49 if i < 6 else 1.05)
        # 深屈曲时局部梯度方向会反转，停用外推，仅保留定域平滑。
        if i >= 5:
            proposal[(v0[idx, 1] < 1160) | (abs(v0[idx, 0]) > 320)] = 0
        if i >= 16:
            proposal *= 0
        trial = x + influence[:, None] * proposal
        for _ in range(3 if i < 8 else 5):
            trial += influence[:, None] * (avg(trial) - trial) * 0.47
        shift = trial - v[idx]
        shift += 0.10 * influence[:, None] * (avg(shift) - shift)
        # 伏案阅读的髋褶比静坐更深，仅给双髋中线 70 mm 内再留 6 mm 余量。
        limit = 19.35
        if act == "read":
            limit += 6 * ease((70 - abs(v0[idx, 0])) / 28) * ease((135 - abs(v0[idx, 1] - 922)) / 60)
        shift *= np.minimum(1, limit / (norm(shift) + 1e-8))[:, None]
        x = v[idx] + shift
        hh = hits(x)
        hist.append(len(hh))
    delta = np.zeros_like(v)
    delta[idx] = x - v[idx]
    dn = norm(delta)
    stats = dict(
        initial=len(begin),
        final=len(hh),
        history=hist,
        max_mm=round(float(dn.max()), 3),
        over_1mm=int((dn > 1).sum()),
        over_10mm=int((dn > 10).sum()),
        over_17mm=int((dn > 17).sum()),
    )
    if len(hh):
        mask = np.unique(fc[hh])
        print("remaining", act, len(hh), v0[idx[mask]].min(0).round(1), v0[idx[mask]].max(0).round(1))
    print(act, stats, flush=True)
    return delta, stats


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else actions
    if set(args) - set(actions):
        raise ValueError(f"姿态修正只接受 {actions}。各表情共用 rest 的身体修正。")
    stats = (
        json.loads((dest / "stats.json").read_text(encoding="utf8"))
        if (dest / "stats.json").exists()
        else {}
    )
    for act in args:
        d, stats[act] = cook(act)
        np.save(dest / (act + ".npy"), (d / 1000).astype("f"))
        if act == "rest":
            for a in "half blink smile hint open left right nod".split():
                np.save(dest / (a + ".npy"), (d / 1000).astype("f"))
    save(dest / "stats.json", stats)
