"""独立进程读回工程，检查骨架、面部与接触，并实际渲染。"""
import bpy,sys,json,math
from pathlib import Path
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
if not bpy.app.background:raise RuntimeError("仅允许独立后台检查")
root=Path(__file__).resolve().parents[1]
out=root/'views/gr'
sc=bpy.context.scene
get=bpy.data.objects.get
body=get('G1.Body');rig=get('G1.Rig')
candidate=bool(get('GR.Eye.L'))
prefix='GR' if candidate else 'G1'
def points(ob):
    ary=np.empty((len(ob.data.vertices),3),np.float32)
    ob.data.vertices.foreach_get('co',ary.ravel())
    return ary@np.array(ob.matrix_world)[:3,:3].T+np.array(ob.matrix_world)[:3,3]
def mesh(ob):
    ob.data.calc_loop_triangles()
    ix=np.empty((len(ob.data.loop_triangles),3),np.int32)
    ob.data.loop_triangles.foreach_get('vertices',ix.ravel())
    return ix
def loc(v):
    x,z,y=v*1000
    if y<1595:return '躯干四肢'
    if y<1630:return '下颌与舌底'
    if z>-.025*1000 and abs(x)>60:return '耳部'
    if y>1702:return '眼窝'
    if y>1673 and -z>92:return '鼻翼'
    if -z>91:return '唇缘'
    return '口腔内侧'
def intersections(frame):
    sc.frame_set(frame)
    dep=bpy.context.evaluated_depsgraph_get()
    ob=body.evaluated_get(dep)
    v=points(ob);f=mesh(ob)
    bvh=BVHTree.FromPolygons(v.tolist(),f.tolist(),all_triangles=True)
    # 头部位姿逆变换，将不同俯仰时的接触计数归入同一头部区域。
    head=rig.pose.bones['head']
    tr=np.array((rig.matrix_world@head.matrix@head.bone.matrix_local.inverted()@rig.matrix_world.inverted()).inverted())
    neutral=v@tr[:3,:3].T+tr[:3,3]
    hist={}
    for a,b in bvh.overlap(bvh):
        if a>=b or not set(f[a]).isdisjoint(f[b]):continue
        r=loc(neutral[f[a]].mean(0))
        hist[r]=hist.get(r,0)+1
    for k in ['Teeth']+(['GR.Eye.L','GR.Eye.R'] if candidate else ['Left eye','Right eye']):
        obj=get(k).evaluated_get(dep);vf=points(obj);ff=mesh(obj)
        t=BVHTree.FromPolygons(vf.tolist(),ff.tolist(),all_triangles=True)
        pairs=bvh.overlap(t)
        if pairs:
            regions={}
            for a,b in pairs:
                r=loc(neutral[f[a]].mean(0))
                regions[r]=regions.get(r,0)+1
            hist[k]=regions
    return hist
sc.frame_set(2)
base=body.data.shape_keys.key_blocks
body.data.calc_tangents()
a=np.empty((len(body.data.loops),3),np.float32);body.data.loops.foreach_get('tangent',a.ravel())
data=dict(bones=len(rig.data.bones),faceBones=sum(b.name.startswith('FACIAL') for b in rig.data.bones),
    vertices=len(body.data.vertices),uv=len(body.data.uv_layers),keys=len(base),active={k.name:k.value for k in base if k.value!=0},
    tangents=int(np.isfinite(a).all()),weights=max(len(v.groups) for v in body.data.vertices),objects={o.name:len(o.data.vertices) for o in sc.objects if o.type=='MESH'})
print(data,flush=True)
print('眼骨',[b.name for b in rig.data.bones if b.name.lower().endswith('eye')][:12])
print('着色器',[(n.type,n.name) for n in body.data.materials[0].node_tree.nodes if n.type in ('BSDF_PRINCIPLED','OUTPUT_MATERIAL','ATTRIBUTE','VERTEX_COLOR')])
print('眼球组',[(o.name,[(m.name,m.type) for m in o.modifiers]) for o in sc.objects if 'eye' in o.name])
data['checks']={}
for num in ([2,3,4,5,8,10,11,12,13,14,15,16,17,18] if candidate else [2,9]):
    data['checks'][num]=intersections(num)
    print(num,data['checks'][num],flush=True)
(out/(prefix+'-audit.json')).write_text(json.dumps(data,ensure_ascii=False,indent=2),'utf8')
if '--quick' in sys.argv:sys.exit()
sc.frame_set(2)
if get('G1.Hair'):get('G1.Hair').hide_render=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
import portrait
cam=sc.camera if candidate else portrait.install(sc)
sc.cycles.samples=16
sc.render.image_settings.file_format='JPEG';sc.render.image_settings.quality=97
sc.render.resolution_x=sc.render.resolution_y=804
def shot(tag,deg,frame,hair=False,span=.337,center=(0,-.018,1.707)):
    sc.frame_set(frame)
    if get('GR.Hair'):get('GR.Hair').hide_render=not hair
    portrait.frame(cam,deg,span,center)
    sc.render.filepath=str(out/(prefix+'-'+tag+'.jpg'))
    bpy.ops.render.render(write_still=True)
shot('bare',0,10 if candidate else 2,False,.323,(0,-.0165,1.717))
if candidate and not get('GR.Hair'):
    shot('profile',90,10);shot('three',45,10)
    sc.render.resolution_x=1170;sc.render.resolution_y=460
    shot('eyes',0,10,False,.153,(0,-.09,1.737))
    shot('close',0,12,False,.153,(0,-.09,1.737))
    sc.render.resolution_x=sc.render.resolution_y=680
    shot('smile',32,16)
if get('GR.Hair'):
    shot('face',0,10,True,.365);shot('hair-three',43,10,True,.355);shot('blink',-16,12,True,.349)
    shot('read',61,13,True,.39)
