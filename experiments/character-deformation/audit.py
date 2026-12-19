from pathlib import Path
import bpy, json, numpy as np

here = Path(__file__).resolve().parent
root = here.parents[1]
masters = {
    180: root / "art/figure/angler.blend",
    185: root / "artifacts/05-A-R6/body-variants/tall.blend",
}


def neighborhood(mesh, rig):
    # 在源网格中统计，不混入材质拆点和导出后的三角化。
    xyz = np.array([v.co[:] for v in mesh.vertices])
    edges = np.array([e.vertices[:] for e in mesh.edges])
    stats = {}
    for name in ("UpperL", "ForeL", "Roll2L", "HandL", "ShinL", "ThighL"):
        center = np.array(rig.data.bones[name].head_local)
        mask = np.linalg.norm(xyz - center, axis=1) < 0.098
        i, j = edges[mask[edges].all(axis=1)].T
        lens = np.linalg.norm(xyz[i] - xyz[j], axis=1) * 1000
        stats[name] = {
            "vertices": int(mask.sum()),
            "edge_mm_p05_p50_p95": np.round(
                np.percentile(lens, [5, 50, 95]), 3
            ).tolist(),
        }
    # 受力形态不应把膝侧当作座面。对两侧髌骨与膝窝都复核完整向量。
    seated = mesh.shape_keys.key_blocks.get("Seated")
    if seated is not None:
        q = np.array([v.co[:] for v in seated.data])
        for side in "LR":
            center = np.array(rig.data.bones["Shin" + side].head_local)
            x, y, h = (xyz - center).T
            mask = (abs(x) < 0.078) & (abs(y) < 0.103) & (abs(h) < 0.065)
            delta = np.linalg.norm(q[mask] - xyz[mask], axis=1)
            stats["Knee" + side] = {
                "samples": int(mask.sum()),
                "seat_key_max_mm": round(float(delta.max() * 1000), 5),
            }
    return {
        "points": len(xyz),
        "quads": sum(len(f.vertices) == 4 for f in mesh.polygons),
        "max_weights": max(len(v.groups) for v in mesh.vertices),
        "within_98mm": {k: v for k, v in stats.items() if not k.startswith("Knee")},
        "seat_isolation": {k: v for k, v in stats.items() if k.startswith("Knee")},
    }


def inspect():
    out = {}
    for file in [
        *masters.values(),
        *(here / "models").glob("*.blend"),
        root / "art/figure/angler.glb",
        root / "art/figure/runtime/tall.glb",
        *(here / "models").glob("*.glb"),
    ]:
        if file.suffix == ".blend":
            bpy.ops.wm.open_mainfile(filepath=str(file), load_ui=False)
        else:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            bpy.ops.import_scene.gltf(filepath=str(file))
        rows = {}
        for o in bpy.context.scene.objects:
            if o.type == "MESH":
                rows[o.name] = [
                    len(o.data.vertices),
                    len(o.data.polygons),
                    [k.name for k in o.data.shape_keys.key_blocks]
                    if o.data.shape_keys
                    else [],
                    [m.type for m in o.modifiers],
                ]
            if o.type == "ARMATURE":
                rows[o.name] = {
                    b.name: [round(x, 5) for x in b.head_local] for b in o.data.bones
                }
        if file.suffix == ".blend":
            rows["topology"] = neighborhood(
                bpy.data.objects["Skin"].data, bpy.data.objects["Angler"]
            )
            if file.stem in ("D180", "D185"):
                checks = rows["topology"]["seat_isolation"]
                assert len(checks) == 2 and all(
                    entry["seat_key_max_mm"] < 0.01 for entry in checks.values()
                ), checks
        out[file.relative_to(root).as_posix()] = rows
    (here / "audit.json").write_text(
        json.dumps(out, ensure_ascii=False, indent=1), encoding="utf8"
    )


if __name__ == "__main__":
    inspect()
