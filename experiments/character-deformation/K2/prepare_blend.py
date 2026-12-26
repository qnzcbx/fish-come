"""计算 Blender 骨架关键帧矩阵，并将动作纠正还原至蒙皮之前的空间。"""

from poses import *
from gnm.shape.gnm_deformation_rig import deformation_joint_transforms_world
from look import package
from shoot import props

g = model()
rig = g.deformation_rig
i = np.load("data/K2.npz")["identity"]
j = g.joint_positions_bind_pose(i)


def lbstf(q):
    tf = deformation_joint_transforms_world(
        q["mat"],
        g.bone_aligned_to_world_aligned_rotations(q["rot"]),
        g.bone_aligned_template_joint_orientations,
        rig,
    ).copy()
    tf[:, :3, 3] -= np.einsum("ijk,ik->ij", tf[:, :3, :3], j[rig.control_joint_indices])
    return tf


poses_tf = []
for n in poses:
    q = load("data/K2" + ("" if n == "base" else "-" + n) + ".npz")
    poses_tf.append(lbstf(q))
np.savez("data/actions.npz", tf=np.array(poses_tf), names=poses)
for tag in ["K2"]:
    out = {}
    positions = {}
    for key, scene, p, base in package(tag, ["base", "sit", "read", "seewatch", "watch"]):
        if key == tag:
            for name, obj in scene.items():
                for k in ["v", "f", "rgb", "uv"]:
                    if k in obj:
                        out[name + "_" + k] = obj[k]
        else:
            items = {"Shorts": scene["Shorts"]}
            props(items, key[3:], p, base)
            del items["Shorts"]
            for name, obj in items.items():
                for k in obj:
                    out[key[3:] + "-" + name + "_" + k] = obj[k]
    q = load(f"data/{tag}.npz")
    basis = g.vertex_positions_bind_pose(i, np.zeros(g.expression_dim, "f"))
    out["basis"] = basis
    for n, tf in zip(poses, poses_tf):
        p = load("data/" + tag + ("" if n == "base" else "-" + n) + ".npz")
        local = g.vertex_positions_bind_pose(i, p["expr"]) + q["delta"]
        T = (rig.skinning_weights.T @ tf.reshape(len(tf), 16)).reshape(-1, 4, 4)
        err = p["v"] - (np.einsum("vij,vj->vi", T[:, :3, :3], local) + T[:, :3, 3])
        corrected = np.linalg.solve(T[:, :3, :3], err[..., None])[..., 0]
        out["exp_" + n] = local - q["delta"] - basis
        if np.max(abs(corrected)) > 0.00001:
            out["fix_" + n] = corrected
        print(tag, n, "inverse correction mm", np.round(abs(corrected).max() * 1000, 3))
    np.savez("data/" + tag + "-blender.npz", **out)
