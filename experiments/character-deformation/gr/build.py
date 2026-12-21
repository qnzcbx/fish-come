"""从只读 G1 母版构造独立的 G1.1。只允许在独立后台运行。"""
from pathlib import Path
import sys,json,math
import bpy,numpy as np
from mathutils import Matrix,Vector,Euler
from mathutils.kdtree import KDTree
root=Path(__file__).resolve().parents[1]
out=root/'views/gr'
src=root/'views/g1'
if not bpy.app.background or Path(bpy.data.filepath).resolve()!=(src/'G1-185-Fit.blend').resolve():raise RuntimeError('请从 G1-185-Fit.blend 在后台构建')
sc=bpy.context.scene
sc.frame_set(2)
get=bpy.data.objects.get
body=get('G1.Body');rig=get('G1.Rig')
def read(k):return json.loads((out/(k+'.json')).read_text('utf8'))
def vec(k):return np.fromfile(out/(k+'.bin'),'<f4').reshape(-1,3)
def Z(a):return (a[:,[0,2,1]]*np.array([1,-1,1],np.float32)).copy()
def verts(o):
    v=np.empty((len(o.data.vertices),3),np.float32);o.data.vertices.foreach_get('co',v.ravel())
    return v
def tint(m,data,layer):
    attr=m.color_attributes.get(layer) or m.color_attributes.new(name=layer,type='FLOAT_COLOR',domain='POINT')
    if data.shape[1]==3:data=np.column_stack([data,np.ones(len(data))])
    attr.data.foreach_set('color',np.asarray(data,dtype='f').ravel());return attr
def group(name):
    col=bpy.data.collections.new(name);sc.collection.children.link(col);return col
def principled(m):return next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
def basic(name,rough,attr='GR 色层'):
    m=bpy.data.materials.new(name);m.use_nodes=True
    b=principled(m);b.inputs['Roughness'].default_value=rough
    v=m.node_tree.nodes.new('ShaderNodeVertexColor');v.layer_name=attr;v.location=(-450,210)
    m.node_tree.links.new(v.outputs['Color'],b.inputs['Base Color'])
    m.diffuse_color=(.047,.022,.013,1);return m
def geometry(name,a,col):
    v=Z(a['position'].reshape(-1,3));f=a['index'].reshape(-1,3)
    g=bpy.data.meshes.new(name)
    g.vertices.add(len(v));g.vertices.foreach_set('co',v.ravel())
    g.loops.add(f.size);g.loops.foreach_set("vertex_index",f.ravel().astype('i'))
    g.polygons.add(len(f));g.polygons.foreach_set("loop_start",np.arange(0,f.size,3,dtype='i'))
    g.polygons.foreach_set("use_smooth",np.ones(len(f),bool));g.update()
    tint(g,a['color'].reshape(-1,3),'GR 色层')
    if 'uv' in a:
        layer=g.uv_layers.new(name='发片图集');layer.data.foreach_set('uv',a['uv'].reshape(-1,2)[f.ravel()].ravel())
    ob=bpy.data.objects.new(name,g);col.objects.link(ob);return ob
def attach(ob):
    # 初始头骨姿态为单位矩阵。保持对象的世界坐标与本地旋转轴。
    world=ob.matrix_world.copy()
    ob.parent=rig;ob.parent_type='BONE';ob.parent_bone='head'
    target=rig.matrix_world@rig.pose.bones['head'].matrix@Matrix.Translation((0,rig.data.bones['head'].length,0))
    ob.matrix_parent_inverse=target.inverted()
    ob.matrix_basis=world
def load(name,fields):
    raw=(out/(name+'.bin')).read_bytes()
    a={};start=0
    for k,n in fields.items():
        a[k]=np.frombuffer(raw,'<u4' if k=='index' else '<f4',n,start);start+=n*4
    assert start==len(raw)
    return a

# G1 构建时焊接了 UV 接缝。基于 Basis 恢复焊接后的原始编号，坐标逐点核对。
basis=Z(vec('basis'));tree=KDTree(len(basis))
for i,t in enumerate(basis):tree.insert(t,i)
tree.balance()
match=[tree.find(v.co) for v in body.data.vertices]
imap=np.array([i for _,i,_ in match]);assert len(set(imap))==len(basis) and max(d for _,_,d in match)<1e-6
config=read('model')
idx=np.fromfile(out/'index.bin','<u4')
arrays=vec('moves').reshape(-1,len(idx),3)
rest=verts(body);keys=body.data.shape_keys.key_blocks
fields={'Fit':'外形与静息眼睑','Blink':'闭合','Bend':'睑弧补偿','Up':'上视','Down':'下视','Smile':'浅笑','Focus':'专注','Lift':'提眉','Ease':'放松'}
controls={}
for k,arr in zip(config['keys'],arrays):
    if k not in fields:continue
    delta=np.zeros_like(rest);delta[idx]=Z(arr)
    key=body.shape_key_add(name='GR · '+fields[k],from_mix=False)
    key.data.foreach_set('co',(rest+delta[imap]).ravel());key.value=float(k=='Fit')
    controls[k]=key
# 牙齿与唇内壁共用同一连续局部位移场，保留独立的原齿列和张颌表情。
teeth=get('Teeth')
teeth0=np.fromfile(out/'teeth.bin','<f4').reshape(-1,6)
tv=verts(teeth);orig=Z(teeth0[:,:3]);change=Z(teeth0[:,3:])
if len(tv)!=len(orig) or abs(tv-orig).max()>.000001:
    match=KDTree(len(orig))
    for i,v in enumerate(orig):match.insert(v,i)
    match.balance();pairs=[match.find(v) for v in tv]
    assert max(d for _,_,d in pairs)<.00001
    change=change[[j for _,j,_ in pairs]]
tooth=teeth.shape_key_add(name='GR · 口腔适配',from_mix=False)
tooth.data.foreach_set('co',(tv+change).ravel());tooth.value=1
body.active_shape_key_index=60
body['GR 说明']='保留源网格及其原有形态。GR 外形、眼睑、微笑等相对形态可独立调整。帧 10–18 为静态表情，24–384 为连续测试。'
# 同一肤色数据驱动贴图混合与工作台，仅覆盖头颈区域。
m=body.data;skin=np.fromfile(out/'skin.bin','<f4').reshape(-1,4)[imap]
# 导出的静息自定义法线会在闭眼后保留折痕。仅让双眼睑的角法线由变形后的几何面重算。
if m.has_custom_normals:
    # 直接重置局部编码，避免用 Basis 中的向量重新编码整个人体。
    custom=m.attributes['custom_normal']
    vid=np.empty(len(m.loops),'i');m.loops.foreach_get('vertex_index',vid)
    x,d,z=basis[imap].T
    dynamic=(abs(x)<.06)&(abs(x)>.011)&(abs(z-1.732)<.03)&(d<-.068)
    for i in np.flatnonzero(dynamic[vid]):custom.data[int(i)].value=(0,0)
    m.update()
h=rest[:,2];blend=np.clip((h-1.51)/.112,0,1);blend=blend**2*(3-2*blend)
for name in ('G1 · 底色与原图比例','G1 · 粗糙度与细节','G1 Studio'):
    a=m.color_attributes.get(name)
    if a is None:continue
    buf=np.empty((len(a.data),4),'f');a.data.foreach_get('color',buf.ravel())
    sel=blend
    if len(buf)!=len(h):
        vi=np.empty(len(m.loops),'i');m.loops.foreach_get('vertex_index',vi);sel=blend[vi]
        buf[:,:3]+=(skin[vi,:3]-buf[:,:3])*sel[:,None]
    elif '底色' in name:
        buf[:,:3]+=(skin[:,:3]-buf[:,:3])*sel[:,None];buf[:,3]*=1-.9*sel
    elif '粗糙度' in name:
        zone=np.fromfile(out/'rough.bin','<f4')[imap]
        buf[:,:3]+=(zone[:,None]-buf[:,:3])*sel[:,None];buf[:,3]*=1-.39*sel
    a.data.foreach_set('color',buf.ravel())
# 让张开的睑褶与闭合的上睑共享同一材质，以闭合形态键驱动眼褶阴影变化。
correction=vec('lid-tint')[imap]
# 三个色通道分别以 0.5 为中性值，以适配 Blender 顶点色数据范围。
tint(m,.5+.5*correction,'GR · 眼褶展开')
mat=m.materials[0]
bsdf=principled(mat)
# 使用分区粗糙度接收宽面光。柔化正面高光，保留鼻尖的曲面转折。
if not bsdf.inputs['Specular IOR Level'].is_linked:bsdf.inputs['Specular IOR Level'].default_value=.28
bsdf.inputs['Subsurface Weight'].default_value=.092
bsdf.inputs['Subsurface Scale'].default_value=.00145
tree=mat.node_tree;nodes=tree.nodes;link=tree.links.new
orig=bsdf.inputs['Base Color'].links[0].from_socket
attr=nodes.new('ShaderNodeVertexColor');attr.layer_name='GR · 眼褶展开'
sub=nodes.new('ShaderNodeVectorMath');sub.operation='SUBTRACT';sub.inputs[1].default_value=(.5,.5,.5)
add=nodes.new('ShaderNodeVectorMath');add.operation='MULTIPLY_ADD'
link(attr.outputs[0],sub.inputs[0]);link(sub.outputs[0],add.inputs[0]);link(orig,add.inputs[2])
link(add.outputs[0],bsdf.inputs['Base Color'])
for n,x in [(attr,-720),(sub,-490),(add,-235)]:n.location=(bsdf.location.x+x,bsdf.location.y+645)
for i in range(3):
    driver=add.inputs[1].driver_add('default_value',i).driver
    driver.type='SCRIPTED';driver.expression='2.0 * fraction0'
    var=driver.variables.new();var.name='fraction0';var.type='SINGLE_PROP'
    tr=var.targets[0];tr.id_type='KEY';tr.id=body.data.shape_keys;tr.data_path=controls['Blink'].path_from_id('value')
# 仅在本次构建的新场景移除研究发型，原 G1 文件保持只读。
bpy.data.objects.remove(get('G1.Hair'),do_unlink=True)
for name in ('Individual brow hairs','Articulated lashes','Right eye','Left eye'):
    ob=get(name);ob.hide_render=ob.hide_viewport=True
col=group('G1.1 · 虹膜、眉毛与睫毛')
eyes={}
for k,fields0 in config['pieces'].items():
    a=load(k,fields0);eye=k.startswith('eye')
    ob=geometry('GR.Eye.'+k[-1] if eye else 'GR.'+k,a,col)
    ob.data.materials.append(basic(ob.name,.455 if eye else .84))
    if eye:
        p=principled(ob.data.materials[0]);p.inputs['IOR'].default_value=1.382
        p.inputs['Specular IOR Level'].default_value=.109
    if eye:
        origin=Vector((.03345 if k=='eyeL' else -.03345,-.08091,1.73294))
        ob.data.transform(Matrix.Translation(-origin));ob.location=origin
        ob.rotation_mode='QUATERNION'
        eyes[k]=ob
    else:
        ob.shape_key_add(name='Basis');v=verts(ob)
        for field,control in controls.items():
            key=ob.shape_key_add(name=control.name,from_mix=False)
            key.data.foreach_set('co',(v+Z(a[field].reshape(-1,3))).ravel())
            fcurve=key.driver_add('value');drv=fcurve.driver;drv.type='AVERAGE'
            var=drv.variables.new();var.name='amount';var.type='SINGLE_PROP';tr=var.targets[0]
            tr.id_type='KEY';tr.id=body.data.shape_keys;tr.data_path=control.path_from_id('value')
    bpy.context.view_layer.update();attach(ob)
# 角膜和虹膜是独立曲面，前者只增加湿润反射，让入射光透向虹膜。
for key,fields0 in config['caps'].items():
    ob=geometry('GR.Cornea.'+key[-1],load(key,fields0),col)
    ob.parent=eyes['eye'+key[-1]]
    ob.visible_shadow=False;ob.display_type='WIRE'
    mat=bpy.data.materials.new('GR · 角膜 '+key[-1]);mat.use_nodes=True
    m=mat.node_tree;p=principled(mat)
    p.inputs['Base Color'].default_value=(0,0,0,1);p.inputs['Roughness'].default_value=.115
    p.inputs['IOR'].default_value=1.38
    end=next(n for n in m.nodes if n.type=='OUTPUT_MATERIAL')
    add=m.nodes.new('ShaderNodeAddShader');trans=m.nodes.new('ShaderNodeBsdfTransparent')
    trans.location=(-140,470);add.location=(315,390);end.location=(575,300)
    m.links.new(p.outputs[0],add.inputs[0]);m.links.new(trans.outputs[0],add.inputs[1])
    m.links.new(add.outputs[0],end.inputs[0]);ob.data.materials.append(mat)
# 在绑定/垂臂两种对照间不覆盖原始骨骼或已有十个姿势的任何关键帧。
anim=read('motion')
labels=['平视','半闭','闭眼','阅读','抬眼','远望','浅笑','专注','放松']
for i,label in enumerate(labels):sc.timeline_markers.new('GR '+label,frame=10+i)
for num,label in [(24,'连续测试'),(42,'眨眼'),(120,'低头'),(175,'抬眼'),(245,'微笑'),(303,'转头')]:
    sc.timeline_markers.new('GR '+label,frame=num)
for pb in rig.pose.bones:
    for path in ('location','rotation_quaternion','scale'):pb.keyframe_insert(data_path=path,frame=10,group=pb.name)
for ob in (body,*[get(k) for k in ('Individual brow hairs','Articulated lashes','Right eye','Left eye','Teeth')]):
    if not ob.data.shape_keys:continue
    for key in ob.data.shape_keys.key_blocks:
        if key.name.startswith('G1 · 腋窝') or key.name.startswith(('mouthSmile','eyeSquint','eyeLookDown')):
            key.keyframe_insert(data_path='value',frame=10)
rot=Matrix.Rotation(math.pi/2,4,'X')
def orientation(p,y,r):return rot@Euler(tuple(map(math.radians,(p,y,r))),'YXZ').to_matrix().to_4x4()@rot.inverted()
def apply(num,v):
    for k,control in controls.items():
        control.value=v['weights'][k];control.keyframe_insert(data_path='value',frame=num)
    for name,ob in eyes.items():
        side=1 if name.endswith('L') else -1
        ob.rotation_quaternion=orientation(v['down'],v['side']-side*v['converge'],0).to_quaternion()
        ob.keyframe_insert(data_path='rotation_quaternion',frame=num)
    # 颈二绕自身根转动，头骨继承旋转，原面部骨系照常工作。
    neck=rig.pose.bones['neck_02'];bind=neck.bone.matrix_local.to_3x3()
    neck.rotation_quaternion=(bind.inverted()@orientation(v['pitch'],v['yaw'],v['tilt']).to_3x3()@bind).to_quaternion()
    neck.keyframe_insert(data_path='rotation_quaternion',frame=num,group=neck.name)
for i,t in enumerate(anim['poses']):apply(i+10,t)
for i,t in enumerate(anim['animation']):apply(i+24,t)
sc.frame_start=0;sc.frame_end=384;sc.render.fps=24
sc.frame_set(10);bpy.context.view_layer.update()
print('新眼球中心',[tuple(round(x,4) for x in o.matrix_world.translation) for o in eyes.values()],flush=True)
if '--bare' not in sys.argv:
    sys.path.insert(0,str(Path(__file__).resolve().parent))
    from hair_blender import install
    install(out,load,geometry,group,attach,basic,principled,Z)
sys.path.insert(0,str(Path(__file__).resolve().parent))
import portrait
portrait.install(sc)
for area in bpy.context.screen.areas if bpy.context.screen else []:
    if area.type=='VIEW_3D':
        r=area.spaces.active.region_3d
        r.view_distance=.57;r.view_location=(0,-.01,1.70)
        r.view_rotation=Matrix.Rotation(math.pi/2,3,'X').to_quaternion();r.view_perspective='ORTHO'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.outliner.orphans_purge(do_recursive=True)
dest=out/('G1.1-Head-B.blend' if '--bare' in sys.argv else 'G1.1-185.blend')
bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True)
