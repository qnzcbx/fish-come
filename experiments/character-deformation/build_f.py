"""Blender 5.2 后台专用。只从用户通过 Humanoit 正式导出的动画 GLB 制作本地研究母版。"""
from pathlib import Path
from collections import Counter
import json
import struct
import sys
import re
import bpy
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

HERE=Path(__file__).resolve().parent
OUT=HERE/"views/f"
sys.path.insert(0,str(HERE))
sys.dont_write_bytecode=True
from tapes import measure

def read_source(path):
    with path.open("rb") as f:
        head=f.read(20)
        assert head[:4]==b'glTF'
        doc=json.loads(f.read(struct.unpack_from('<I',head,12)[0]))
    meta=next(n["extras"]["ultrahuman"] for n in doc["nodes"] if "ultrahuman" in n.get("extras",{}))
    if meta['bind']!='A' or meta['joints']!=1185 or meta['weightSets']<2:
        raise ValueError("需要中性 A 姿、All weights 的官方动画绑定")
    return doc["asset"]["copyright"]

def collection(name):
    c=bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c

def assign(o,c):
    for old in list(o.users_collection):old.objects.unlink(o)
    c.objects.link(o)

def point(name):
    return rig.data.bones[name].head_local.copy()

def xyz(v):
    return (v.x,v.z,-v.y)

def vertices(obj):
    a=np.empty(len(obj.data.vertices)*3,np.float32)
    obj.data.vertices.foreach_get("co",a)
    return a.reshape(-1,3)

def summary():
    skin=vertices(body)
    keys=["upper","lower","wrist","mcp","thigh","knee","foot"]
    chain=["upperarm","lowerarm","hand","middle_01","thigh","calf","foot"]
    lengths=measure(skin[:,[0,2,1]]*[1,1,-1],dict(zip(keys,[xyz(point(k+"_l")) for k in chain])))
    # 围度截面沿髋肩相对位置取样，避免 F180 在 F185 的绝对高度误取到腋窝。
    if label=="F180":
        scan=skin[:,[0,2,1]]*[1,1,-1]
        scan[:,1]=np.interp(scan[:,1],[0,.09,.522,.9715,1.455,1.54385,1.8],[0,.09,.536,1.0015,1.503,1.595,1.85115])
        dims=measure(scan,dict(zip(keys,[xyz(point(k+"_l")) for k in chain])))
        for n in ["chest","waist","hip"]:lengths[n]=dims[n]
    lengths["hipWidth"]=round(float(np.ptp(skin[(abs(skin[:,2]-point("thigh_l").z)<.015)&(abs(skin[:,0])<.24),0]))*100,2)
    lengths["footLength"]=round(float(np.ptp(skin[skin[:,2]<.1,1]))*100,2)
    lengths["headsApprox"]=round(float(skin[:,2].max()/(skin[:,2].max()-point("neck_02").z)),2)
    def counts(o):
        return dict(v=len(o.data.vertices),tri=len(o.data.loop_triangles),uv=len(o.data.uv_layers),
          influenceHistogram=dict(Counter(sum(g.weight>0 for g in v.groups) for v in o.data.vertices)),
          keys=len(o.data.shape_keys.key_blocks)-1 if o.data.shape_keys else 0,
          activeBones=len({g.group for v in o.data.vertices for g in v.groups if g.weight>0}))
    return dict(cm=lengths,armature=len(rig.data.bones),groups={c.name:len(c.bones) for c in rig.data.collections},
                meshes={o.name:counts(o) for o in bpy.context.scene.objects if o.type=="MESH"})

def balanced():
    # 保留足底和头脸。小腿、大腿、躯干各自调长，腕以下整体平移，骨轴和滚转角保持。
    loss=float(vertices(body)[:,2].max())-1.8
    def warp(p):
        q=p.copy()
        x,z=abs(p[:,0]),p[:,2]
        def smooth(t):
            a=np.clip(t,0,1)
            return a*a*(3-2*a)
        arm=smooth((x-.185)/.092)*smooth((z-.78)/.12)
        shift=np.interp(z,[0,.09,.536,1.0015,1.503,1.595],[0,0,.014,.030,.048,loss])
        sleeves=np.clip((1.503-z)*.032,0,.013)
        q[:,2]-=shift*(1-arm)+(.048-sleeves)*arm
        q[:,0]-=np.sign(p[:,0])*(np.minimum(x,.185)*.012*smooth((z-.105)/.35)*(1-smooth((z-1.48)/.13))+.009*smooth((x-.19)/.30)*arm)
        q[:,1]-=arm*np.clip(p[:,1]*.025,-.004,.004)
        return q
    for o in list(bpy.context.scene.objects):
        if o.type!="MESH":continue
        sets=[o.data.vertices]
        if o.data.shape_keys:sets.extend(k.data for k in o.data.shape_keys.key_blocks)
        for seq in sets:
            v=np.empty(len(seq)*3,np.float32)
            seq.foreach_get("co",v)
            seq.foreach_set("co",warp(v.reshape(-1,3)).ravel())
        o.data.update()
    bpy.context.view_layer.objects.active=rig
    bpy.ops.object.mode_set(mode='EDIT')
    bones=list(rig.data.edit_bones)
    heads=np.array([b.head[:] for b in bones])
    for b,d in zip(bones,warp(heads)-heads):
        b.translate(Vector(d))
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.context.view_layer.update()
    assert abs(vertices(body)[:,2].max()-1.8)<.000002

def organize():
    rig.name="F.Rig"
    body.name="F.Body"
    rig.data.display_type='STICK'
    rig.show_in_front=True
    coll=[collection(label) for label in ("01 · 躯体","02 · 骨架","03 · 面部","04 · 服装","05 · IK 目标","06 · 导入附件")]
    for ob in list(bpy.context.scene.objects):
        assign(ob,coll[0 if ob==body else 1 if ob==rig or ob.type=='EMPTY' else 5 if "shorts" in ob.name else 2])
    for c in list(rig.data.collections):rig.data.collections.remove(c)
    groups=[rig.data.collections.new(x) for x in ("主骨","扭转","肌肉与关节校正","手指与足趾","面部与口腔","不直接蒙皮")]
    live={obj.vertex_groups[g.group].name for obj in bpy.context.scene.objects if obj.type=="MESH" for v in obj.data.vertices for g in v.groups if g.weight>0}
    for bone in rig.data.bones:
        n=bone.name
        if n.startswith("FACIAL"):g=4
        elif "twist" in n:g=1
        elif re.match(r"(thumb|index|middle|ring|pinky|ball|toe)_",n):g=3
        elif re.fullmatch(r"(root|pelvis|spine_0\d|neck_0\d|head|(clavicle|upperarm|lowerarm|hand|thigh|calf|foot)_[lr])",n):g=0
        else:g=2
        groups[g].assign(bone)
        if n not in live:groups[5].assign(bone)
    groups[4].is_visible=False
    groups[5].is_visible=False
    for side in ("l","r"):
        for start,bend,end,direction in [("upperarm","lowerarm","hand",Vector((0,1,0))),("thigh","calf","foot",Vector((0,-1,0)))]:
            def control(name,p):
                empty=bpy.data.objects.new(name,None)
                coll[4].objects.link(empty)
                empty.empty_display_type="SPHERE"
                empty.empty_display_size=.032
                empty.location=p
                return empty
            suffix="_"+side
            target=control("IK."+end+suffix,point(end+suffix))
            pole=control("Pole."+bend+suffix,point(bend+suffix)+direction*.23)
            # 使用子骨头部为 IK 末端，不重新定向导入的骨轴。初始保持绑定姿态。
            c=rig.pose.bones[end+suffix].constraints.new("IK")
            c.name="编辑用 · "+end
            c.target=target
            c.pole_target=pole
            c.chain_count=2
            c.use_tail=False
            c.use_stretch=False
            c.influence=0
    coll[4].hide_viewport=True
    coll[5].hide_viewport=True
    for ob in coll[2].objects:
        if ob.name not in ["Left eye","Right eye"]: ob.hide_set(True)
    rig.hide_set(True)
    # 身体分区用面属性保存，不改 UV、材质、绑定权重或形态顺序。
    attr=body.data.attributes.new("F_region","INT","FACE")
    for f in body.data.polygons:
        p=f.center
        attr.data[f.index].value=(1 if p.z>point("neck_02").z else 2 if abs(p.x)>.245 and p.z>1.0 else 3 if p.z>1.07 else 4 if p.z>.8 else 5 if p.z>.11 else 6)
    body["分区"]="1头 2臂 3胸背 4髋 5腿 6足"
    return coll

def preview(path):
    # 将 F 的三行仿射蒙皮矩阵转回 Blender 的骨骼空间。只烘焙编辑预览，运行模型仍为 A 姿。
    poses=json.loads(path.read_text("utf8"))
    assert len(poses)==25
    axis=Matrix.Rotation(np.pi/2,4,"X")
    undo=axis.inverted()
    scene=bpy.context.scene
    scene.render.fps=12
    scene.frame_start=0
    scene.frame_end=73
    for f,n in [(0,"A 姿"),(1,"接近"),(13,"握持"),(25,"提杯"),(37,"饮茶"),(61,"放回")]:
        scene.timeline_markers.new(n,frame=f)
    for i,pose in enumerate([poses[0],*poses]):
        matrices={}
        for name,*rows in pose:
            p=rig.pose.bones[name]
            skin=Matrix((rows[0:4],rows[4:8],rows[8:12],[0,0,0,1]))
            matrices[name]=axis@skin@undo if i else Matrix.Identity(4)
        for name,delta in matrices.items():
            p=rig.pose.bones[name]
            parent=matrices[p.parent.name] if p.parent else Matrix.Identity(4)
            bind=p.bone.matrix_local
            basis=bind.inverted()@parent.inverted()@delta@bind
            q=p.rotation_quaternion.copy()
            p.rotation_mode="QUATERNION"
            p.matrix_basis=basis
            if q.dot(p.rotation_quaternion)<0:p.rotation_quaternion.negate()
            frame=1+3*(i-1) if i else 0
            for key in ("location","rotation_quaternion","scale"):
                p.keyframe_insert(data_path=key,frame=frame,group=name)
    rig.animation_data.action.name=label+" · 端杯预览（0 帧为绑定姿态）"
    scene.frame_set(0)

def save_master():
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active=body
    body.select_set(True)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type!="VIEW_3D":continue
            s=area.spaces.active
            s.region_3d.view_location=(0,0,.955)
            s.region_3d.view_distance=5.0
            s.region_3d.view_rotation=(.707107,.707107,0,0)
            s.region_3d.view_perspective="ORTHO"
            s.overlay.show_overlays=False
            s.shading.color_type="SINGLE"
            s.shading.single_color=(.71,.72,.69)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/(label+".blend")),compress=True)

def runtime():
    # 母版保留完整表情、牙齿和材质。研究白模将不动的面部权重归至首个躯体祖先，位置与 UV 保留。
    rig.hide_set(False)
    rig.animation_data_clear()
    for p in rig.pose.bones:p.matrix_basis=Matrix.Identity(4)
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="DESELECT")
    for bone in rig.pose.bones:
        for constraint in list(bone.constraints):bone.constraints.remove(constraint)
    export=[body,*clothes]
    for obj in export:
        obj.hide_set(False)
        obj.select_set(True)
        obj.shape_key_clear()
        groups=obj.vertex_groups
        rollup={}
        for g in groups:
            b=rig.data.bones.get(g.name)
            if not b or not b.name.startswith("FACIAL"):continue
            while b and b.name.startswith("FACIAL"):b=b.parent
            if b:rollup[g.index]=groups[b.name]
        if rollup:
            for v in obj.data.vertices:
                for i,w in [(g.group,g.weight) for g in v.groups if g.group in rollup]:
                    rollup[i].add([v.index],w,"ADD")
            for i in sorted(rollup,reverse=True):groups.remove(groups[i])
    bpy.context.view_layer.objects.active=rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for bone in list(rig.data.edit_bones):
        if bone.name.startswith("FACIAL"):rig.data.edit_bones.remove(bone)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.context.view_layer.update()
    print("Runtime bones",len(rig.data.bones),flush=True)
    bpy.ops.export_scene.gltf(filepath=str(OUT/(label+".glb")),export_format='GLB',
      export_yup=True,use_selection=True,export_animations=False,export_skins=True,
      export_rest_position_armature=True,export_all_influences=True,export_morph=False,
      export_copyright=copyright_text,export_materials="NONE",export_normals=True,
      export_texcoords=True,export_tangents=False,export_extras=False,export_apply=False)

if __name__=="__main__":
    if not bpy.app.background:raise RuntimeError("只允许独立后台构建，保护正在编辑的场景")
    args=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    label="F180" if "180" in args else "F185"
    source=OUT/"H185-animation.glb"
    copyright_text=read_source(source)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source),merge_vertices=True,disable_bone_shape=True,bone_heuristic="BLENDER",guess_original_bind_pose=True)
    rig=bpy.data.objects["Skeleton"]
    body=bpy.data.objects["Fitted body"]
    assert len(body.data.vertices)==54412 and len(rig.data.bones)==1185
    rig["来源"]=copyright_text
    rig["出口"]="仅本地研究。导出完整多权重，姿态修正由实验室解算。"
    if label=="F180":balanced()
    collections=organize()
    from tailor_f import fit
    clothes=fit(HERE/("models/E"+label[1:]+".blend"),rig,body,collections[3]) if "body" not in args else []
    report=summary()
    (OUT/(label+"-master.json")).write_text(json.dumps(report,ensure_ascii=False,indent=2),"utf8")
    print(report["cm"],flush=True)
    if "clip" in args:preview(OUT/(label+"-clip.json"))
    save_master()
    runtime()

