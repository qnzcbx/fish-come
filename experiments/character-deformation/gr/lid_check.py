"""单独用漫反射检查上睑是否因材质以外的原因出现折痕。"""
import bpy
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import portrait
sc=bpy.context.scene
sc.frame_set(12)
sc.cycles.samples=5
sc.render.resolution_x=880
sc.render.resolution_y=320
sc.render.image_settings.file_format='JPEG'
sc.render.image_settings.quality=98
ob=bpy.data.objects['G1.Body']
m=bpy.data.materials.new('临时白模');m.use_nodes=True
for n in m.node_tree.nodes:
    if n.type=='BSDF_PRINCIPLED':
        n.inputs['Base Color'].default_value=(.6,.5,.45,1)
        n.inputs['Roughness'].default_value=.73
ob.data.materials.clear()
ob.data.materials.append(m)
portrait.frame(sc.camera,0,.076,(.0334,-.09,1.736))
sc.render.filepath=str(Path(__file__).resolve().parents[1]/'views/gr/lid-white.jpg')
bpy.ops.render.render(write_still=True)
