from pathlib import Path
import bpy, json

here = Path(__file__).resolve().parent
root = here.parents[1]
masters = {
    180: root / "art/figure/angler.blend",
    185: root / "artifacts/05-A-R6/body-variants/tall.blend",
}


def inspect():
    out = {}
    for file in [
        *masters.values(),
        *(root / "art/figure").rglob("*.glb"),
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
        out[file.relative_to(root).as_posix()] = rows
    (here / "audit.json").write_text(
        json.dumps(out, ensure_ascii=False, indent=1), encoding="utf8"
    )


if __name__ == "__main__":
    inspect()
