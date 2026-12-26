"""陈彦然 · GNM 本地实验。坐标一律米，Y 上 Z 前。"""

import os, sys, time, json, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent
os.chdir(ROOT)
CACHE = ROOT.parents[2] / ".cache" / "gnm"
sys.path.insert(0, str(CACHE / "src"))
import numpy as np
import psutil
from gnm.shape import gnm_numpy, gnm_utils
from scipy.spatial.transform import Rotation as R


def save(path, raw):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(
        json.dumps(
            raw,
            ensure_ascii=False,
            indent=2,
            default=lambda x: x.tolist() if hasattr(x, "tolist") else str(x),
        ),
        encoding="utf8",
    )


def model(part="body"):
    return gnm_numpy.GNM.from_custom_file(str(CACHE / f"gnm_{part}.npz"))


def regions(g):
    return {
        k: np.asarray(v)
        for k, v in gnm_utils.region_to_component_indices_map(gnm_utils.BasisType.IDENTITY, g).items()
    }


def mem():
    return psutil.Process().memory_info().peak_wset / 2**20


def load(path):
    with np.load(path) as z:
        return dict(z)


if __name__ == "__main__":
    import trimesh

    Path("data").mkdir(exist_ok=True)

    t = time.perf_counter()
    g = model()
    t1 = time.perf_counter()
    identity = np.zeros(g.identity_dim, np.float32)
    expression = np.zeros(g.expression_dim, np.float32)
    rotations = np.zeros((g.num_joints, 3), np.float32)
    translation = np.zeros(3, np.float32)
    v = g(identity=identity, expression=expression, rotations=rotations, translation=translation)
    t2 = time.perf_counter()
    trimesh.Trimesh(vertices=v, faces=g.triangles, process=False).export(str(CACHE / "gnm_body.obj"))
    print(
        "vertices",
        v.min(0),
        v.max(0),
        "bases",
        g.vertex_identity_basis.shape,
        g.joint_identity_basis.shape,
        g.expression_basis.shape,
    )
    print(g.vertex_group_names, regions(g).keys(), vars(g.deformation_rig).keys())
    for i, n in enumerate(g.joint_names):
        if not any(f in n for f in ["thumb", "index", "pinky", "ring", "middle"]):
            print(i, n, g.template_joint_positions[i], g.joint_parent_indices[i])
    groups = {k: g.vertex_group_indices(k) for k in g.vertex_group_names}
    np.savez("data/groups.npz", **groups)
    rig = g.deformation_rig
    out = dict(
        load_s=t1 - t,
        forward_s=t2 - t1,
        peak_MiB=mem(),
        min=v.min(0),
        max=v.max(0),
        shape=v.shape,
        quads=g.quads.shape,
        triangles=g.triangles.shape,
        tiles=np.unique(g.quad_udim_tiles, return_counts=True),
        groups={k: len(i) for k, i in groups.items()},
        rotation=g.rotation_frame,
        regions={k: len(i) for k, i in regions(g).items()},
        expression=g.expression_dim,
        controls=g.joint_names,
        parents=g.joint_parent_indices,
        joints=g.template_joint_positions,
        weights=rig.skinning_weights.shape,
        weight_error=np.abs(rig.skinning_weights.sum(0) - 1).max(),
        identity=g.identity_names,
        expression_names=g.expression_names,
    )
    save("checks/official.json", out)
    print("timing", t1 - t, t2 - t1, mem())
    import moderngl as mg

    ctx = mg.create_standalone_context()
    print(ctx.info["GL_RENDERER"])
