"""Blender 后台只读复查官方两套动作，不执行源文件内的脚本。"""
from pathlib import Path
import json
import bpy
import numpy as np
from mathutils import Vector

out=Path(__file__).resolve().parent/"views/f/handcraft"
def inspect(name,clips):
    bpy.ops.wm.open_mainfile(filepath=str(out/(name+".blend")),load_ui=False,use_scripts=False)
    sc=bpy.context.scene
    arm=bpy.data.objects["Armature"]
    assert sc.render.fps==60
    print(name,len(arm.data.bones),len(bpy.data.actions),flush=True)
    unit=sc.unit_settings.scale_length
    print("unit",unit,flush=True)
    sc.render.engine="BLENDER_WORKBENCH"
    sc.render.resolution_percentage=100
    sc.render.resolution_x=480
    sc.render.resolution_y=360
    sc.render.image_settings.file_format="JPEG"
    sc.render.image_settings.quality=92
    sc.display.shading.color_type="MATERIAL"
    sc.display.shading.light="STUDIO"
    sc.display.shading.show_cavity=True
    sc.display.shading.show_shadows=True
    data=bpy.data.cameras.new("检查")
    data.type='ORTHO'
    cam=bpy.data.objects.new("观察",data)
    sc.collection.objects.link(cam)
    sc.camera=cam
    report={}
    for take,frames in clips.items():
        act=bpy.data.actions[("HC_" if name=="Interactions" else "")+take+"_r"]
        arm.animation_data.action=act
        arm.animation_data.action_slot=act.slots[0]
        report[take]=dict(markers={m.name:m.frame for m in act.pose_markers},frames=list(act.frame_range),poses=[])
        for f in frames:
            sc.frame_set(f)
            bpy.context.view_layer.update()
            p=lambda n:arm.matrix_world@arm.pose.bones[n+"_r"].head
            wrist=p("hand")
            center=(p("middle_02")+p("index_02")+wrist)/3
            x=(p("middle_01")-wrist).normalized()
            y=(p("index_01")-p("pinky_01")).normalized()
            z=x.cross(y).normalized()
            cam.location=center+(-z+.50*y+.8*x)*.7/unit
            cam.rotation_euler=(center-cam.location).to_track_quat("-Z","Y").to_euler()
            data.ortho_scale=(.315 if take!="AdvanceLine" else .53)/unit
            data.clip_end=10/unit
            sc.render.filepath=str(out/(name+"-"+take+"-"+str(f)+".jpg"))
            report[take]["poses"].append([f,*[round((p(k+"_03")-wrist).length*unit*1000,2) for k in ["index","middle","ring","pinky","thumb"]]])
            bpy.ops.render.render(write_still=True)
    return dict(bones=len(arm.data.bones),actions=len(bpy.data.actions),takes=report)
if __name__=="__main__":
    if not bpy.app.background:raise RuntimeError("仅限 Blender 后台")
    result={}
    result["Handcraft"]=inspect("Handcraft",{"Rail":[25,59,74],"Handle":[63],"Card":[61],"Pinch":[64],"Stylus":[78],"Rest":[62],"Tap":[42],"Swipe":[93],"RollGrip":[46]})
    result["Interactions"]=inspect("Interactions",{"Rail":[74],"Cup":[51,74,104],"AdvanceLine":[42,68],"Card":[61,89],"Handle":[63],"Stylus":[78]})
    (out/"blender-check.json").write_text(json.dumps(result,ensure_ascii=False,indent=2),"utf8")
