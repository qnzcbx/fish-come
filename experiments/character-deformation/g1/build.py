"""Blender 5.2 后台构建。本地用户亲自导出的绑定是唯一入口，保留原始形态和动画能力。"""
import sys,json,math,re
from pathlib import Path
import bpy,numpy as np
from mathutils import Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
if not bpy.app.background:raise RuntimeError("仅允许在独立后台实例运行")
sys.dont_write_bytecode=True
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from build_f import read_source,vertices
out=root/"views/g1"
source=out/json.loads((out/"rig.json").read_text("utf8"))["G1"]["source"]
copyright_text=read_source(source)
meta=json.loads((out/"G1.json").read_text("utf8"))
report=json.loads((out/"rig.json").read_text("utf8"))["G1"]
assert report["maxVertexDeviationMm"]<.001 and report["maxInfluences"]>4
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source),merge_vertices=True,disable_bone_shape=True,bone_heuristic="BLENDER",guess_original_bind_pose=True)
rig=bpy.data.objects["Skeleton"]
body=bpy.data.objects["Fitted body"]
mesh=body.data
scene=bpy.context.scene
rig.name="G1.Rig"
body.name="G1.Body"
assert len(mesh.vertices)==54412 and len(rig.data.bones)==1185
print('已核对绑定和网格',flush=True)
def coll(name):
    col=bpy.data.collections.new(name)
    scene.collection.children.link(col)
    return col
def move_to(ob,col):
    for other in list(ob.users_collection):other.objects.unlink(ob)
    col.objects.link(ob)
def material(name,c):
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=(*c,1)
    mat.use_nodes=True
    shader=next(n for n in mat.node_tree.nodes if n.type=="BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value=mat.diffuse_color
    shader.inputs["Roughness"].default_value=.76
    return mat
def points(name):
    return np.fromfile(out/name,'<f4').reshape(-1,3)
def axis(v):
    return (v[:,[0,2,1]]*np.array([1,-1,1],np.float32)).copy()
def undo(v):
    return v[:,[0,2,1]]*np.array([1,1,-1],np.float32)
def map_ids():
    native=points("G1.tmp")
    native[:,1]-=native[:,1].min()
    tree=KDTree(len(native))
    for i,p in enumerate(axis(native)):tree.insert(p,i)
    tree.balance()
    matching=[tree.find(v.co) for v in mesh.vertices]
    assert max(v[2] for v in matching)<1e-5
    ids=np.array([v[1] for v in matching])
    assert len(set(ids))==len(native)
    return ids
body_col,rig_col,head_col,style_col,seat_col=[coll(k) for k in ["01 · 身体与精修层","02 · 原生全权重骨架","03 · 原生面部与牙齿","04 · 临时发型 · 可隐藏","06 · 坐面检查"]]
for ob in list(scene.objects):
    move_to(ob,body_col if ob==body else rig_col if ob.type!="MESH" else head_col)
    if ob.type=="MESH":
        for m in ob.data.materials:
            m.diffuse_color=(*((.036,.023,.021) if "brow" in ob.name or "lashes" in ob.name else (.49,.42,.365) if "eye" in ob.name else (.685,.45,.335)),1)
rig["来源"]=copyright_text
rig["说明"]=source.name+" · A 姿全权重。0 帧为绑定姿态，1–9 帧为独立检查点。"
rig.show_in_front=True
rig.data.display_type="STICK"
for col in list(rig.data.collections):rig.data.collections.remove(col)
groups=[rig.data.collections.new(k) for k in ["躯干与四肢","扭转","辅助骨","手与脚","面部与口腔"]]
for bone in rig.data.bones:
    k=bone.name
    group=4 if k.startswith('FACIAL') else 1 if "twist" in k else 3 if re.match(r'(thumb|index|middle|ring|pinky|ball|toe)_',k) else 0 if re.fullmatch(r'root|pelvis|spine_0\d|neck_0\d|head|(clavicle|upperarm|lowerarm|hand|thigh|calf|foot)_[lr]',k) else 2
    groups[group].assign(bone)
for i in (1,2,4):groups[i].is_visible=False
report['boneGroups']={group.name:len(group.bones) for group in groups}
report['meshes']={o.name:[len(o.data.vertices),len(o.data.polygons),len(o.data.uv_layers),len(o.data.shape_keys.key_blocks)-1 if o.data.shape_keys else 0] for o in scene.objects if o.type=='MESH'}
ids=map_ids()
rest=vertices(body)
delta=axis(points("G1.delta.tmp"))[ids]
keys=mesh.shape_keys.key_blocks
assert len(keys)==52
cor=body.shape_key_add(name="G1 · 局部修形 · 0 还原官方形体",from_mix=False)
cor.data.foreach_set('co',(rest+delta).ravel())
cor.value=1
hand=body.shape_key_add(name="G1 · 双手 · 指节与甲板",from_mix=False)
hand.data.foreach_set('co',(rest+axis(points('G1.hand.tmp'))[ids]).ravel())
hand.value=1
body["编辑说明"]="保留 Basis、51 个表情和 A 姿全权重。身体、双手和腋窝分层。展示短裤独立，身体另有可撤销的内衬材质。"
body.active_shape_key_index=len(keys)-2
folds=points("folds.tmp").reshape(-1,len(rest),3)
for i in [1,2,4,5,6,7]:
    key=body.shape_key_add(name="G1 · 腋窝折叠 · "+str(i),from_mix=False)
    key.data.foreach_set("co",(rest+axis(folds[i])[ids]).ravel())
    for t in range(10):
        key.value=1 if (t==i or (i==2 and t in (8,9))) else 0
        key.keyframe_insert(data_path="value",frame=t)

mesh.update()
report['deltaMm']=[round(float(t),3) for t in np.percentile(np.linalg.norm(delta,axis=1)*1000,[50,90,100])]
report['maxWeights']=max(len(v.groups) for v in mesh.vertices)
report['maxWeightSumError']=max(abs(sum(x.weight for x in v.groups)-1.) for v in mesh.vertices)
mesh.calc_tangents()
tangents=np.empty(len(mesh.loops)*3,np.float32)
mesh.loops.foreach_get("tangent",tangents)
report["badTangents"]=int(np.count_nonzero(~np.isfinite(tangents)))
mesh.free_tangents()
# 材质预览与工作台共享肤色。保留原有贴图节点，用位置掩码限制面部和指端的细节。
skin=np.fromfile(out/'G1.skin.bin','<f4').reshape(-1,4)[ids]
def skin_shader():
    mat=mesh.materials[0]
    mat.name="G1 · 肤色、甲板与表面细节"
    nodes=mat.node_tree.nodes
    link=mat.node_tree.links.new
    bsdf=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    raw=bsdf.inputs['Base Color'].links[0].from_socket
    orig=bsdf.inputs['Roughness'].links[0].from_socket
    def attribute(name,values,x,y):
        a=mesh.color_attributes.new(name=name,domain='POINT',type='FLOAT_COLOR')
        a.data.foreach_set('color',values.astype('f').ravel())
        node=nodes.new('ShaderNodeVertexColor')
        node.layer_name=node.label=name
        node.location=(bsdf.location.x+x,bsdf.location.y+y)
        return node
    p0=undo(rest)
    x,y,z=p0.T
    def ease(v):return np.clip(v,0,1)**2*(3-2*np.clip(v,0,1))
    front=ease((y-1.61)/.065)*ease((z-.058)/.035)
    fingers=ease((abs(x)-.445)/.046)*ease((1.097-y)/.041)
    d=np.maximum(front,fingers)
    mix=attribute('G1 · 底色与原图比例',np.column_stack((skin[:,:3],d*(.14+.26*front)*(1-skin[:,3]))),-690,560)
    add=nodes.new('ShaderNodeMixRGB')
    add.label="面部与手部原生纹理"
    add.location=(bsdf.location.x-280,bsdf.location.y+330)
    link(mix.outputs[1],add.inputs[0]);link(mix.outputs[0],add.inputs[1])
    link(raw,add.inputs[2]);link(add.outputs[0],bsdf.inputs['Base Color'])
    power=.67-.28*skin[:,3]
    spec=attribute("G1 · 粗糙度与细节",np.column_stack((power,power,power,d*.66)),-710,-805)
    layer=nodes.new('ShaderNodeMixRGB')
    layer.location=(bsdf.location.x-305,bsdf.location.y-715)
    layer.label="皮肤与指甲粗糙度"
    link(spec.outputs[1],layer.inputs[0]);link(spec.outputs[0],layer.inputs[1])
    link(orig,layer.inputs[2]);link(layer.outputs[0],bsdf.inputs['Roughness'])
    for node in nodes:
        if node.type=='NORMAL_MAP':link(spec.outputs[1],node.inputs['Strength'])
    for k,v in [('Subsurface Weight',.155),('Subsurface Scale',.00132),('Subsurface Radius',(1.,.48,.29)),('IOR',1.4)]:
        if k in bsdf.inputs:bsdf.inputs[k].default_value=v
skin_shader()
# 腰胯区域保留可撤销的深灰内衬。
shorts=material('展示 · 运动短裤内衬',(.05,.055,.069))
mesh.materials.append(shorts)
faces=np.empty((len(mesh.polygons),3),np.int32)
mesh.loops.foreach_get("vertex_index",faces.ravel())
x,y,z=undo(rest)[faces].mean(axis=1).T
band=(abs(x)<.241)&(y<1.068+.013*np.clip((abs(x)-.03)/.115,0,1)-.05*z)&(y>.816-.045*abs(x))
band &= (y<1.041)&(y>.845)
mesh.polygons.foreach_set("material_index",band.astype(np.int32))
mesh.update()
# 工作台的独立顶点色使打开母版时即可观察眼睛、嘴唇与短裤，不改原有 UV、面部贴图和表情。
def workbench_color(ob):
    data=ob.data
    xyz=undo(vertices(ob))
    x,y,z=xyz.T
    count=len(x)
    colors=np.tile([.703,.455,.335,1.],(count,1)).astype(np.float32)
    def mix(pigment,weight):
        colors[:,:3]+=(np.array(pigment)-colors[:,:3])*weight[:,None]
    if ob==body:
        colors[:,:3]=skin[:,:3]
        colors=colors[faces.ravel()]
        colors[np.repeat(band,3),:3]=[.056,.059,.07]
        domain='CORNER'
    else:
        domain='POINT'
        if 'eye' in ob.name.lower():
            cx,cy,cz=(xyz.min(axis=0)+xyz.max(axis=0))*.5
            r=((x-cx)**2+(y-cy-.0006)**2)**.5
            colors[:,:3]=[.68,.61,.54]
            mix([.062,.027,.012],np.clip((.0068-r)/.0011,0,1))
            mix([.003,.003,.004],np.clip((.0037-r)/.001,0,1))
        elif "Teeth" not in ob.name:
            colors[:,:3]=[.028,.019,.017]
    attr=data.color_attributes.new(name="G1 Studio",domain=domain,type='FLOAT_COLOR')
    attr.data.foreach_set("color",colors.astype('f').ravel())
    data.color_attributes.active_color_index=data.color_attributes.find(attr.name)
for obj in [body,*head_col.objects]:
    if obj.type=="MESH":workbench_color(obj)
def attach_hair():
    pos=axis(points("hair-p.tmp"))
    tri=np.fromfile(out/'hair-i.tmp','<u4').reshape(-1,3).astype(np.int32)
    g=bpy.data.meshes.new("短发束 · 独立几何")
    g.vertices.add(len(pos));g.vertices.foreach_set("co",pos.ravel())
    g.loops.add(tri.size);g.loops.foreach_set("vertex_index",tri.ravel())
    g.polygons.add(len(tri));g.polygons.foreach_set("loop_start",np.arange(0,tri.size,3,dtype=np.int32))
    g.polygons.foreach_set("use_smooth",np.ones(len(tri),bool));g.update()
    c=g.color_attributes.new(name="墨色",type="FLOAT_COLOR",domain="POINT")
    c.data.foreach_set("color",np.column_stack([points("hair-c.tmp"),np.ones(len(pos),np.float32)]).ravel())
    # 在工作台显示发片几何，材质预览以透明度图集还原碎发。
    uv=np.fromfile(out/'hair-uv.tmp','<f4').reshape(-1,2)
    tex=g.uv_layers.new(name="发片")
    tex.data.foreach_set("uv",uv[tri.ravel()].ravel())
    mat=material("G1 · 墨黑发片",(.018,.016,.021))
    nodes=mat.node_tree.nodes
    attr=nodes.new("ShaderNodeVertexColor");attr.layer_name=c.name
    bsdf=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    link=mat.node_tree.links.new
    strands=nodes.new("ShaderNodeTexImage")
    strands.image=bpy.data.images.load(str(out/"card-atlas.png"))
    strands.image.colorspace_settings.name="Non-Color"
    strands.image.pack()
    strands.location=(-690,120);attr.location=(-690,-240)
    tint=nodes.new("ShaderNodeMixRGB")
    tint.blend_type='MULTIPLY';tint.inputs[0].default_value=1
    tint.location=(-380,100)
    link(attr.outputs[0],tint.inputs[1]);link(strands.outputs['Color'],tint.inputs[2])
    link(tint.outputs[0],bsdf.inputs['Base Color'])
    link(strands.outputs['Alpha'],bsdf.inputs['Alpha'])
    bsdf.inputs['Roughness'].default_value=.63
    bsdf.inputs['Specular IOR Level'].default_value=.27
    if hasattr(mat,'surface_render_method'):mat.surface_render_method='DITHERED'
    g.materials.append(mat)
    ob=bpy.data.objects.new("G1.Hair",g)
    style_col.objects.link(ob)
    ob['来源']='G1 Hair Studio 中心线测量与独立图集的静态预览。仅限本机非商业研究。'
    ob.vertex_groups.new(name='head').add(list(range(len(pos))),1,'REPLACE')
    ob.modifiers.new('跟随头骨','ARMATURE').object=rig
    return ob
hair=attach_hair()
sys.path.insert(0,str(Path(__file__).resolve().parent))
from apparel import fit
garment=fit(out,body,rig,ids,coll,material,meta,axis,report)
print('已添加独立修形和短发',len(hair.data.vertices),flush=True)
def key_poses():
    # 将蒙皮矩阵换回经过导入器重定向的骨坐标。每帧父逆矩阵都独立计算。
    rot=Matrix.Rotation(math.pi/2,4,"X")
    back=rot.inverted()
    scene.render.fps=12
    scene.frame_start=0;scene.frame_end=9
    labels=["原生绑定 A","标准","自然站立","双臂前伸","侧举 90°","屈肘 90°","深屈肘","坐姿","阅读低头","微笑"]
    for i,(name,pose) in enumerate(meta["poses"].items()):
        scene.timeline_markers.new(labels[i],frame=i)
        mats={}
        for j,k in enumerate(meta["names"]):
            m=pose['m'][12*j:12*j+12]
            mats[k]=rot@Matrix((m[:4],m[4:8],m[8:12],[0,0,0,1]))@back if m else Matrix.Identity(4)
        for k,d in mats.items():
            p=rig.pose.bones[k]
            parent=mats[p.parent.name] if p.parent else Matrix.Identity(4)
            bind=p.bone.matrix_local
            old=p.rotation_quaternion.copy()
            p.rotation_mode='QUATERNION';p.matrix_basis=bind.inverted()@parent.inverted()@d@bind
            if p.rotation_quaternion.dot(old)<0:p.rotation_quaternion.negate()
            for ch in ("location","rotation_quaternion","scale"):p.keyframe_insert(data_path=ch,frame=i,group=k)
        for ob in (body,*head_col.objects):
            if ob.type!="MESH" or not ob.data.shape_keys:continue
            for field in ['mouthSmileLeft','mouthSmileRight','eyeSquintLeft','eyeSquintRight','eyeLookDownLeft','eyeLookDownRight']:
                shape=ob.data.shape_keys.key_blocks.get(field)
                if not shape:continue
                shape.value=(.21 if field.startswith('mouth') else .05) if i==9 and 'Look' not in field else .34 if i==8 and 'Look' in field else 0
                shape.keyframe_insert(data_path='value',frame=i)
    rig.animation_data.action.name="G1 · 结构检查点 · 0 为绑定"
key_poses()
target=points("G1.bin").reshape(-1,len(rest),3)
sit=target[7]
base=target[0]
mask=(base[:,1]>.82)&(base[:,1]<1.06)&(abs(base[:,0])<.2)&(sit[:,2]<.135)
height=float(sit[mask,1].min())
report['hairVertices']=len(hair.data.vertices)
report['seatHeightCm']=round(height*100,3)
bpy.ops.mesh.primitive_cube_add(size=1,location=(0,-.055,height-.0145))
seat=bpy.context.object;seat.name="G1 · 坐面基准"
seat.dimensions=(.485,.43,.029)
move_to(seat,seat_col)
seat.data.materials.append(material("坐面 · 仅检查",(.128,.16,.173)))
for i in (0,6,7,8):
    seat.hide_viewport=seat.hide_render=i!=7
    for k in ("hide_viewport","hide_render"):seat.keyframe_insert(data_path=k,frame=i)
report['checks']={}
rest_hair=points('hair-p.tmp')
head_offset=meta['names'].index('head')*12
# 坐标偏差和非邻接相交均基于实际依赖图。只记录三角面对数，不把它误作交叠深度。
points_in_faces=[set(f) for f in faces]
for i,pose in enumerate(meta['poses']):
    scene.frame_set(i)
    graph=bpy.context.evaluated_depsgraph_get()
    arr=vertices(body.evaluated_get(graph))
    err=np.linalg.norm(undo(arr)-target[i][ids],axis=1)*1000
    actual=undo(vertices(garment.evaluated_get(graph)))
    with np.load(out/'wrap.npz') as w:
        offset=np.linalg.norm(actual-w['pos'][i],axis=1)*1000
    result={'shortsMaxMm':round(float(offset.max()),4),'rmsMm':round(float((err@err/len(err))**.5),4),'maxMm':round(float(err.max()),4)}
    # 用独立的实时预览矩阵复算全部顶点，检查头骨旋转时发型是否漂移。
    m=meta['poses'][pose]['m']
    if m:
        head_matrix=np.asarray(m[head_offset:head_offset+12]).reshape(3,4)
        expected=rest_hair@head_matrix[:,:3].T+head_matrix[:,3]
    else:
        expected=rest_hair
    actual_hair=undo(vertices(hair.evaluated_get(graph)))
    result['hairMaxMm']=round(float(np.linalg.norm(actual_hair-expected,axis=1).max()*1000),5)
    if i<8:
        tree=BVHTree.FromPolygons(arr.tolist(),faces.tolist(),all_triangles=True)
        pairs=[(a,b) for a,b in tree.overlap(tree) if a<b and not points_in_faces[a]&points_in_faces[b]]
        regions={}
        for a,b in pairs:
            x,z,y=rest[faces[a]].mean(0)
            area="面部" if y>1.595 else "手腕及手" if abs(x)>.448 else "腋肩或肘" if y>1.17 else "足" if y<.15 else "髋膝及大腿"
            regions[area]=regions.get(area,0)+1
        result['crossings']=regions
    report['checks'][pose]=result
    print(pose,result,flush=True)
scene.frame_set(2)
bpy.ops.object.select_all(action="DESELECT")
body.select_set(True);bpy.context.view_layer.objects.active=body
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type!="VIEW_3D":continue
        space=area.spaces.active
        space.region_3d.view_location=(0,0,.944)
        space.region_3d.view_distance=5.39
        space.region_3d.view_rotation=(.707107,.707107,0,0)
        space.region_3d.view_perspective="ORTHO"
        space.overlay.show_overlays=False
        space.shading.type="SOLID";space.shading.color_type="VERTEX"
        space.shading.show_cavity=False
        space.shading.show_object_outline=False
        space.shading.cavity_type="WORLD"
        space.shading.background_type="WORLD"
        space.shading.show_specular_highlight=False
if not scene.world:scene.world=bpy.data.worlds.new("G1 · 背景")
scene.world.color=(.375,.369,.392)
scene.render.engine="BLENDER_WORKBENCH"
scene.display.shading.color_type="VERTEX"
scene.display.shading.background_type="WORLD"
scene.display.shading.show_specular_highlight=False
scene.display.shading.show_cavity=False
scene.display.shading.show_object_outline=False
scene.display.shading.cavity_type="WORLD"
bpy.context.preferences.filepaths.save_version=0
(out/"blender.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),"utf8")
dest=out/("G1-185-Fit.next.blend" if "--stage" in sys.argv else "G1-185-Fit.blend")
bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True)
