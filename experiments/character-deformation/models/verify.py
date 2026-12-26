"""在 Blender 后台核对 D7 母版，可按需补齐六视图。全程不回存工程。"""
import sys, hashlib, math
from pathlib import Path
import bpy
from mathutils import Vector

s = bpy.context.scene
source = Path(bpy.data.filepath).resolve()
assert source.name == 'D7-185-Crest.blend'
expected = '666b8dbf67ecf5add287bce2d081529f6cd39292150a17b01cd994487bed07a3'
assert bpy.app.background and s.frame_current == 141
with source.open('rb') as f:
    assert hashlib.file_digest(f, 'sha256').hexdigest() == expected
# 同时检查原生起点与两种导出，按文件本身的位置解析配套资料。
folder = source.parent
raw = folder / 'source'
for file, sha in (
    (folder / 'H4-185-Body-N.humanoit', 'a78b7c70ed3d3036fdd5d05cef0717c7da31394df56066c8146a2b1e790a6af6'),
    (raw / 'N-DCC.glb', 'b5d5fa0249c27d5580d84add911088895f5a780ea30dc7a607a6a06eb1d04a8a'),
    (raw / 'N-Portable.glb', '18a54cb81aa63d22ab06a02cad20b834c78f1af3d8337e3e531e91710058b409'),
    (raw / 'N-to-native.u16', '776f6e901157eec48ab87f484faf8e98d40d8a70bf8698e8946363c563f06dc8'),
):
    with file.open('rb') as f:
        assert hashlib.file_digest(f, 'sha256').hexdigest() == sha, file.name
assert not bpy.utils.blend_paths(absolute=True, packed=False) and not bpy.data.libraries
images = [img for img in bpy.data.images if img.source == 'FILE']
assert len(images) == 22 and all(im.packed_file for im in images)
mesh = s.objects['Fitted body'].data
assert (len(mesh.vertices), len(mesh.polygons), len(mesh.shape_keys.key_blocks)) == (56742, 108820, 86)
assert len(s.objects['Skeleton'].data.bones) == 1185
curves = [s.objects['D5 | ' + name] for name in
          ('Threads', 'Crown', 'Forelock', 'Edges', 'Hairline', 'Sideburn', 'Sweep')]
assert sum(len(obj.data.curves) for obj in curves) == 37583
# 这些前缀是 D7 内部原有的对象名，各组曲线直接保存在母版内。
for part, count in [('D6 | Nape', 5263), ('D6 | Occipital', 6518), ('D6 | Behind ear', 4968),
                    ('D6 | Flyaways', 4926), ('D6 | Flow', 4684), ('D7 | Crest', 2952)]:
    obj = s.objects[part]
    assert obj.type == 'CURVES' and len(obj.data.curves) == count
    curves.append(obj)
for frame in range(141, 149):
    s.frame_set(frame)
    assert all(not obj.hide_render and obj.parent_bone == 'head' for obj in curves)
    for name in ('D5 | Cheek plane', 'R2 Jaw Sweep', 'R1 Nasal Bridge'):
        assert mesh.shape_keys.key_blocks[name].value == 1
    assert s.objects['Individual brow hairs'].data.shape_keys.key_blocks['D | Brow sweep'].value == 1
    assert s.objects['Baked hair cards'].data.shape_keys.key_blocks[1].value == 1
s.frame_set(141)
print(f'{source.name} | 141-148 | 22 packed images | {len(curves)} hair groups | no external assets', flush=True)

# 各机位的方位、俯角、前后中心、高度中心和正交宽度，长度单位为毫米。
views = {
    'minus90': (-90, 0, 6, 1734, 335),
    'hero': (0, 0, 6, 1734, 335),
    'plus90': (90, 0, 6, 1734, 335),
    'left': (39, 0, 6, 1734, 335),
    'crown': (0, 57, 0, 1775, 300),
    'rear': (180, 0, 6, 1734, 335),
}
for view in (sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []):
    a, p, f, h, width = views[view]
    dest = folder / 'preview' / f'Crest141-{view}.png'
    dest.parent.mkdir(exist_ok=True)
    if dest.exists():
        print('Keep', dest.name)
        continue
    a, p = map(math.radians, (a, p))
    c = s.camera
    assert c.data.type == 'ORTHO' and s.render.engine == 'CYCLES'
    c.location = Vector((0,-f,h))*.001 + 1.5*Vector((math.sin(a)*math.cos(p),-math.cos(a)*math.cos(p),math.sin(p)))
    c.rotation_euler = (math.pi/2-p,0,a)
    c.data.ortho_scale = width*.001
    s.render.resolution_x = s.render.resolution_y = 752
    s.render.resolution_percentage = 100
    s.cycles.samples = 14
    s.render.threads = 6
    s.render.filepath = str(dest)
    s.render.use_persistent_data = True
    bpy.context.view_layer.update()
    bpy.ops.render.render(write_still=True)
    assert dest.is_file()
