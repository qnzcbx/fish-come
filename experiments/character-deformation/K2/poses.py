"""空间目标从 K0 求出，按 GNM 的关节坐标系转换至骨轴局部旋转。"""

from lab import *
from solve import unit
from gnm.shape import semantic_sampler as sem

poses = "base stand rest reach raise bend twist watch sit read seewatch half blink smile hint open left right nod".split()


def lm():
    t = np.loadtxt(CACHE / "src/gnm/shape/data/landmarks/head_sparse_68.txt")
    m = np.load("data/head-to-body.npy")
    pts = m[t[:, ::2].astype(int)]
    w = t[:, 1::2]
    w /= w.sum(1)[:, None]
    return pts, w


def points(v):
    p, w = lm()
    return (v[p] * w[..., None]).sum(1)


def sampler():
    # v4 官方文档明确 v3/4 共享 383 维表情；本次提交的语义解码器仅注册 v3。
    s = sem.ExpressionSampler.from_local(gnm_numpy.GNMMajorVersion.V3)
    return {
        k.name: s.sample_expression(k, 64, np.random.default_rng(2026)).mean(0)
        for k in (
            sem.Expression.HAPPY,
            sem.Expression.SMILE_WIDE,
            sem.Expression.WINK_LEFT,
            sem.Expression.WINK_RIGHT,
            sem.Expression.SURPRISE,
        )
    }


def rot(axis, deg):
    return R.from_euler(axis, deg, degrees=True).as_matrix()


def turn(a, b):
    u, v = unit(a), unit(b)
    d = np.cross(u, v)
    return R.from_rotvec(unit(d) * np.arctan2(np.linalg.norm(d), u @ v)).as_matrix()


def frame(u, v):
    a = unit(u)
    b = unit(np.cross(a, v))
    return np.array([a, b, np.cross(a, b)]).T


def articulate(g, j, name):
    a = json.loads(Path("k0/joints.json").read_text())[name]
    a = {k: np.array(v) for k, v in a.items()}
    jn = g.joint_names
    geo = dict(zip(jn, j))
    worlds = {}
    if name in ("sit", "read", "seewatch"):
        bottom = turn([0, 1, 0], a["spine_02"] - a["pelvis"])
        trunk = turn([0, 1, 0], a["neck_01"] - a["spine_04"])
        worlds["hips"] = bottom
        for k, f in zip(["spine_1", "spine_2", "spine_3"], [0.28, 0.65, 1.0]):
            worlds[k] = (
                R.from_rotvec(R.from_matrix(trunk @ bottom.T).as_rotvec() * f).as_matrix() @ bottom
            )
    for s, tag in [("left_", "_l"), ("right_", "_r")]:

        def gv(x, y):
            return geo[s + y] - geo[s + x]

        def av(x, y):
            return a[y + tag] - a[x + tag]

        if name != "base":
            for x, y, u, w in [
                ("shoulder", "arm", "clavicle", "upperarm"),
                ("arm", "elbow", "upperarm", "lowerarm"),
                ("elbow", "hand", "lowerarm", "hand"),
                ("leg", "knee", "thigh", "calf"),
                ("knee", "foot", "calf", "foot"),
            ]:
                old = worlds.get(s + "arm", np.eye(3)) if x == "elbow" else np.eye(3)
                worlds[s + x] = turn(old @ gv(x, y), av(u, w)) @ old
            worlds[s + "foot"] = np.eye(3)
            bind = frame(gv("hand", "hand_middle_1"), gv("hand_pinky_1", "hand_index_1"))
            goal = frame(av("hand", "middle_01"), av("pinky_01", "index_01"))
            worlds[s + "hand"] = goal @ bind.T
        if name in ("left", "right"):
            worlds[s + "eye"] = rot("y", 19 if name == "left" else -19)
        if name in ("read", "seewatch", "watch", "sit", "nod"):
            pitch = {"read": 39, "seewatch": 28, "watch": 25, "sit": 7, "nod": 14}[name]
            yaw = 10 if name in ["watch", "seewatch"] else 0
            worlds["neck"] = rot("y", yaw * 0.4) @ rot("x", pitch * 0.52)
            worlds["head"] = rot("y", yaw) @ rot("x", pitch)
    rv = []
    for n, p in zip(jn, g.joint_parent_indices):
        parent = worlds[jn[p]] if p >= 0 else np.eye(3)
        current = worlds.setdefault(n, parent)
        rv.append(R.from_matrix(parent.T @ current).as_rotvec())
    return g.world_aligned_to_bone_aligned_rotations(np.float32(rv))


if __name__ == "__main__":
    g = model()
    v = g(identity=np.load("data/body.npy"))
    for n, e in sampler().items():
        y = points((e @ g.expression_basis.reshape(len(e), -1)).reshape(-1, 3))
        print(n, e.min(), e.max(), (y[[37, 41, 43, 47, 48, 54, 62, 66, 8], 1] * 1000).round(1))
