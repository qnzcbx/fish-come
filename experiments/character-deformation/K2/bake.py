"""将静息、动作与表情的官方求值保存在米制空间；保留 K2 的绑定姿态增量。"""

from poses import *


def expressions(g, v):
    p, w = lm()
    P = points(v) * 1000
    E = (g.expression_basis[:, p] * w[None, :, :, None]).sum(2) * 1000
    S = sampler()

    def tune(x, blink=0, gap=0, smile=0):
        a = []
        b = []

        def req(k, y, target, sigma):
            a.append((E[:, k, 1] - E[:, y, 1]) / sigma)
            b.append((target - P[k, 1] + P[y, 1]) / sigma)

        for u, l in [(37, 41), (38, 40), (43, 47), (44, 46)]:
            req(u, l, 8.35 * (1 - blink) - blink * 0.42, 0.14)
        for u, l in [(61, 67), (62, 66), (63, 65)]:
            req(u, l, gap * (1 if u == 62 else 0.69) - 0.15, 0.18)
        for k in (48, 54):
            req(k, 62, 0.4 + smile - gap * 0.42, 0.7)
        a = np.asarray(a)
        b = np.asarray(b)
        return np.float32(x + a.T @ np.linalg.solve(a @ a.T + np.eye(len(b)), b - a @ x))

    z = np.zeros(g.expression_dim, "f")
    rest = tune(z)
    e = S["WINK_LEFT"] + S["WINK_RIGHT"]
    names = np.array(g.expression_names)
    e[~np.array(["eye_region" in n for n in names])] = 0
    shut = tune(e, blink=1)
    return dict(
        rest=rest,
        blink=shut,
        half=(rest + shut) * 0.5,
        smile=tune(S["HAPPY"] * 0.69, blink=0.17, gap=1.3, smile=3.85),
        hint=tune(S["HAPPY"] * 0.38, blink=0.07, smile=1.9),
        open=tune(S["SURPRISE"] * 0.55, gap=7),
    )


def pose_frame(g, i, j, d, name, expr):
    """先求原生蒙皮，接地后再由调用方选择是否叠加世界空间修正。"""
    r = articulate(g, j, name)
    t = np.zeros(3, np.float32)
    local = g.vertex_positions_bind_pose(i, expr) + d
    v = g.vertex_positions_world(local, j, r, t)
    t[1] = -v[:, 1].min()
    v += t
    tr = g.joint_transforms_world(j, r, t)
    return dict(v=v, joints=tr[:, :3, 3], mat=tr, rot=r, expr=expr, trans=t), local


def frames(g, i, j, d, corrected=True):
    neutral = g(identity=i) + d
    exp = expressions(g, neutral)
    for name in poses:
        frame, local = pose_frame(g, i, j, d, name, exp.get(name, exp["rest"]))
        if corrected:
            frame["v"] += np.load(f"measure/corrections/{name}.npy")
        if name == "base":
            frame.update(
                f=g.triangles,
                quads=g.quads,
                uv=g.quad_uvs_udim,
                names=g.joint_names,
                parents=g.joint_parent_indices,
                identity=i,
                raw=neutral,
                delta=d,
            )
        yield name, frame, local


def verify_archive(path, expected):
    with np.load(path) as stored:
        if set(stored.files) != set(expected):
            raise ValueError(f"{path} 数组名不一致")
        for key, value in expected.items():
            actual = stored[key]
            if actual.dtype.kind == "f":
                np.testing.assert_allclose(actual, value, rtol=0, atol=2e-6, err_msg=f"{path} / {key}")
            else:
                np.testing.assert_array_equal(actual, value, err_msg=f"{path} / {key}")


def run(g, *, uncorrected=False, check=False):
    i = load("data/transfer.npz")["identity"]
    j = g.joint_positions_bind_pose(i)
    d = np.sum(list(load("data/sculpt.npz").values()), axis=0).astype("f")
    # 校正前的数据单独暂存，生成碰撞修正时不会覆盖已有的 19 帧。
    dst = Path("measure/corrections/input" if uncorrected else "data")
    if not uncorrected:
        missing = [name for name in poses if not Path(f"measure/corrections/{name}.npy").is_file()]
        if missing:
            raise FileNotFoundError(f"缺少姿态修正 {missing}，请先运行 --uncorrected 及 measure/correct.py")
    if not check:
        dst.mkdir(parents=True, exist_ok=True)
    rig = dict(
        **vars(g.deformation_rig),
        basis=g.bone_aligned_template_joint_orientations,
        joints=j,
        parents=g.joint_parent_indices,
    )
    if check:
        verify_archive(dst / "rig.npz", rig)
    else:
        np.savez(dst / "rig.npz", **rig)
    params = {}
    post = {}
    tim = time.perf_counter()
    for name, frame, local in frames(g, i, j, d, corrected=not uncorrected):
        path = dst / ("K2.npz" if name == "base" else f"K2-{name}.npz")
        if check:
            verify_archive(path, frame)
            continue
        np.savez(path, **frame)
        if uncorrected:
            continue
        params[name] = dict(
            bone_aligned_radians=frame["rot"], expression=frame["expr"], translation=frame["trans"]
        )
        z = points(local) * 1000
        post[name] = dict(
            eye_gaps_mm=[z[u, 1] - z[l, 1] for u, l in [(37, 41), (38, 40), (43, 47), (44, 46)]],
            mouth_mm=z[62, 1] - z[66, 1],
            top=frame["v"][:, 1].max(),
            max_expr=np.abs(frame["expr"]).max(),
        )
        if name in ("base", "rest", "blink", "smile", "open", "sit"):
            print(name, post[name])
    if check:
        print(f"K2 · 骨架与 {len(poses)} 个姿态的全部数组通过只读复核")
    elif not uncorrected:
        save("data/identity.json", dict(zip(g.identity_names, i)))
        save("checks/K2-expressions.json", dict(metrics=post, wall_s=time.perf_counter() - tim, peak_MiB=mem()))
        save("data/K2-poses.json", params)


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="K2 姿态求值")
    parser.add_argument("--uncorrected", action="store_true", help="只生成姿态修正用的暂存输入")
    parser.add_argument("--check", action="store_true", help="只读复算，逐项核对现有结果")
    args = parser.parse_args()
    run(model(), **vars(args))
