"""在同一 K2 塑形与扭腕姿态下，只切换辅助骨。两组都不叠加外部碰撞修正。"""

import sys
import numpy as np
from motion import P, R, geometry, material_ring, area, save

sys.path.insert(0, str(R))
from lab import model, load


def compare():
    g = model()
    base = load(R / "data/K2.npz")
    pose = load(R / "data/K2-twist.npz")
    r = load(R / "data/rig.npz")
    v, f, j, _ = geometry(R / "data/K2.npz")
    i = base["identity"]
    local = g.vertex_positions_bind_pose(i, pose["expr"]) + base["delta"]
    joints = g.joint_positions_bind_pose(i)

    def deform(engine):
        return engine.vertex_positions_world(local, joints, pose["rot"], pose["trans"])

    a = deform(g.without_helper_joints()).astype(float) * 1000
    native = deform(g)
    np.testing.assert_allclose(
        native + np.load(P / "corrections/twist.npy"), pose["v"], rtol=0, atol=2e-6
    )
    b = native.astype(float) * 1000
    out = dict(model="K2", pose="twist", world_corrections=False, rings={}, helpers={})
    p, q = j["left_elbow"], j["left_hand"]
    for frac in [17, 35, 50, 65, 75, 80, 83, 85, 90, 95, 99]:
        ring = material_ring(v, f, p, q, frac / 100)
        original = area(v, ring)
        aa, bb = area(a, ring), area(b, ring)
        u, w, t = ring

        def pts(v):
            return v[u] * (1 - t) + v[w] * t

        out["rings"][str(frac)] = dict(
            A_mm2=original,
            control_mm2=aa,
            helper_mm2=bb,
            control_delta_pct=100 * (aa / original - 1),
            helper_delta_pct=100 * (bb / original - 1),
            point_max_shift_mm=np.linalg.norm(pts(a) - pts(b), axis=1).max(),
        )
        print(
            frac,
            round(original, 2),
            round(100 * (aa / original - 1), 2),
            round(100 * (bb / original - 1), 2),
        )
    for i in np.flatnonzero(r["twist_driver_indices"] >= 0):
        ctl = r["control_joint_indices"][i]
        drv = r["twist_driver_indices"][i]
        weight = r["skinning_weights"][i]
        out["helpers"][r["joint_names"][i]] = dict(
            control=r["joint_names"][ctl],
            driver=r["joint_names"][drv],
            fraction=r["twist_fractions"][i],
            A_weight_centroid_mm=np.average(v, axis=0, weights=weight),
            posed_weight_centroid_mm=np.average(b, axis=0, weights=weight),
            nonzero=int(np.count_nonzero(weight > 1e-6)),
        )
    return out


if __name__ == "__main__":
    save(P / "twist.json", compare())
