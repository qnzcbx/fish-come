"""仅在后台读回完成版。四种姿态为头颈与道具占位的临时压力检查，绝不写回工程。"""
import bpy,sys,json,math,numpy as np
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
from pathlib import Path
root=Path(__file__).resolve().parents[1];out=root/'views/gr'
assert bpy.app.background and Path(bpy.data.filepath).name=='G1.1-185.blend'
sys.path.insert(0,str(root/'gr'));import portrait
get=bpy.data.objects.get
sc=bpy.context.scene;rig=get('G1.Rig');hair=get('GR.Hair');head=rig.pose.bones['head'];body=get('G1.Body')
def world(k):return rig.matrix_world@rig.pose.bones[k].matrix
def start(k):return world(k).translation
def V(x,y,z):return Vector((x,-z,y))
def update():bpy.context.view_layer.update()
def guard():
    bpy.context.view_layer.update()
    mat=world('head').inverted()@hair.matrix_world
    return np.array(mat)
sc.frame_set(10)
ref=guard()
checks={}
for f in [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,42,120,175,245,303,384]:
    sc.frame_set(f)
    checks[f]=float(abs(guard()-ref).max())
assert max(checks.values())<.00001
print('hair',max(checks.values()),flush=True)
sc.frame_set(10);update()
# 唇缘相交按摄像机方向回投，比较三角面交叠位置到最外层嘴唇的深度。
def lines(frame):
    sc.frame_set(frame);update()
    inv=rig.data.bones['head'].matrix_local@world('head').inverted()
    def bvh(ob):
        target=ob.evaluated_get(bpy.context.evaluated_depsgraph_get());mesh=target.data
        v=np.empty(len(mesh.vertices)*3,'f');mesh.vertices.foreach_get('co',v)
        mat=np.array(inv@target.matrix_world)
        v=v.reshape(-1,3)@mat[:3,:3].T+mat[:3,3]
        mesh.calc_loop_triangles()
        f=np.empty(len(mesh.loop_triangles)*3,'i');mesh.loop_triangles.foreach_get('vertices',f)
        f=f.reshape(-1,3)
        return v,f,BVHTree.FromPolygons(v.tolist(),f.tolist(),all_triangles=True)
    v,f,t=bvh(body);w,g,teeth=bvh(get('Teeth'))
    report={}
    for name,target in [('self',t),('teeth',teeth)]:
        vals=[]
        for i,j in t.overlap(target):
            if name=='self' and (i>=j or not set(f[i]).isdisjoint(f[j])):continue
            c=v[f[i]].mean(0)
            if abs(c[0])>.033 or abs(c[2]-1.661)>.012 or c[1]>-.063:continue
            pt=t.ray_cast(Vector((c[0],-.21,c[2])),Vector((0,1,0)),.2)[0]
            if pt is not None:vals.append((c[1]-pt[1])*1000)
        report[name]={'pairs':len(vals),'near_0.5mm':int(sum(v<.5 for v in vals)), 'depth_median_mm':round(float(np.median(vals)),2) if vals else None}
    return report
mouth={str(j):lines(j) for j in (10,13,16,18)}
print(mouth,flush=True)
(out/'follow.json').write_text(json.dumps(dict(drift=checks,mouth=mouth),indent=1))
if '--fast' in sys.argv:sys.exit()
def turn(k,q):
    m=world(k)
    rig.pose.bones[k].matrix=rig.matrix_world.inverted()@Matrix.Translation(m.translation)@q.to_matrix().to_4x4()@Matrix.Translation(-m.translation)@m
    update()
def aim(k,b,d):
    turn(k,(start(b)-start(k)).rotation_difference(d))
def arm(side,goal,hint):
    a='upperarm_'+side;b='lowerarm_'+side;c='hand_'+side
    upper=(start(b)-start(a)).length;lower=(start(c)-start(b)).length
    ray=goal-start(a);d=min(ray.length,upper+lower-.001);u=ray.normalized()
    forward=(upper*upper-lower*lower+d*d)/(2*d)
    pole=hint-start(a);pole=(pole-u*pole.dot(u)).normalized()
    elbow=start(a)+u*forward+pole*math.sqrt(max(0,upper*upper-forward*forward))
    aim(a,b,elbow-start(a));aim(b,c,goal-start(b))
def hand(side,d,normal):
    h='hand_'+side
    aim(h,'middle_01_'+side,d)
    u=d.normalized()
    cross=(start('index_01_'+side)-start('pinky_01_'+side)).normalized()
    want=normal.cross(u).normalized()
    if cross.dot(want)<0:want.negate()
    turn(h,(cross-u*cross.dot(u)).normalized().rotation_difference(want))
def curl(side,a):
    for name in ['index','middle','ring','pinky']:
        for i,theta in enumerate([.6,1.,.55]):
            b=rig.pose.bones[name+'_0'+str(i+1)+'_'+side]
            b.rotation_quaternion=b.rotation_quaternion@Matrix.Rotation(math.radians(theta*a),3,'Z').to_quaternion()
    update()
props=[]
def cylinder(pos,r,h,d,c):
    bpy.ops.mesh.primitive_cylinder_add(vertices=40,radius=r,depth=h,location=pos)
    o=bpy.context.object;props.append(o);o.rotation_euler=d.to_track_quat('Z','Y').to_euler()
    mat=bpy.data.materials.new('占位');mat.diffuse_color=(*c,1);mat.use_nodes=True
    p=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED');p.inputs['Base Color'].default_value=(*c,1)
    o.data.materials.append(mat)
    return o
def pose(tag):
    for ob in props:ob.hide_render=True
    sc.frame_set(2);sc.frame_set(7 if tag=='desk' else 10);update()
    a=start('head')
    def gaze(x,y):
        for s in ['L','R']:
            o=get('GR.Eye.'+s);o.animation_data.action=None
            o.rotation_quaternion=(Matrix.Rotation(x,3,'X')@Matrix.Rotation(y,3,'Z')).to_quaternion()
    gaze(.318 if tag in ['watch','desk'] else .086 if tag=='cup' else .0,0)
    if tag in ['watch','desk']:
        keys=body.data.shape_keys
        keys.animation_data.action=None
        for k in keys.key_blocks:
            if k.name=='GR · 下视':k.value=.78
            if k.name=='GR · 闭合':k.value=.08
    else:
        for k in body.data.shape_keys.key_blocks:
            if k.name in ['GR · 下视','GR · 闭合']:k.value=0
    if tag=='watch':
        arm('l',V(.038,1.331,.376),V(.35,1.21,.135))
        hand('l',V(-1,.14,.23),V(0,.57,-.91))
        w=start('hand_l');v=(start('lowerarm_l')-w).normalized();p=w+.042*v
        cylinder(p,.037,.028,v,(.025,.02,.017))
        cylinder(p+V(0,.026,-.019),.023,.009,V(0,.72,-.6),(.069,.103,.115))
        turn('neck_02',Matrix.Rotation(.493,3,'X').to_quaternion())
    if tag=='cup':
        arm('r',V(-.099,1.570,.178),V(-.265,1.31,.29))
        hand('r',V(.41,.91,-.15),V(1,-.38,-.08));curl('r',41)
        cylinder(V(-.006,1.649,.163),.041,.085,V(.07,1,-.63),(.18,.34,.31))
        turn('neck_02',Matrix.Rotation(-.105,3,'X').to_quaternion())
    if tag=='rod':
        arm('r',V(-.132,1.254,.385),V(-.285,1.19,.171))
        hand('r',V(-.05,.5,1),V(1,0,0));curl('r',61)
        d=V(.01,.56,1).normalized();cylinder(start('middle_01_r')+V(.029,0,.007)+d*.354,.014,.981,d,(.04,.035,.027))
        turn('neck_02',Matrix.Rotation(.25,3,'Z').to_quaternion())
    if tag=='desk':
        turn('neck_02',Matrix.Rotation(.107,3,'X').to_quaternion())
        for side,k in [('r',-1),('l',1)]:
            arm(side,a+V(k*.195,-.327,.442),a+V(.26*k,-.395,.125))
            hand(side,V(-k*.057,-.125,1),V(0,1,0))
        bpy.ops.mesh.primitive_cube_add(size=1,location=a+V(0,-.408,.563))
        table=bpy.context.object;table.scale=(1.2,.375,.038);props.append(table)
        for k in [-1,1]:
            bpy.ops.mesh.primitive_cube_add(size=1,location=a+V(k*.089,-.376,.527))
            book=bpy.context.object;book.scale=(.177,.267,.019);book.rotation_euler[1]=-.068*k;props.append(book)
    # Cycles 会重新求值活动的动作。冻结这轮测试的临时骨架，渲完随即恢复。
    action=rig.animation_data.action;slot=rig.animation_data.action_slot
    rig.animation_data.action=None
    assert abs(guard()-ref).max()<.00001
    portrait.frame(sc.camera,{'desk':46,'cup':-46,'rod':-28,'watch':37}[tag],.85 if tag!='desk' else 1.02,a+V(0,-.189,.17))
    sc.render.filepath=str(out/('move-'+tag+'.jpg'));bpy.ops.render.render(write_still=True)
    rig.animation_data.action=action;rig.animation_data.action_slot=slot
sc.cycles.samples=8
sc.render.image_settings.file_format='JPEG';sc.render.image_settings.quality=96
sc.render.resolution_x=sc.render.resolution_y=515
for tag in ['watch','cup','rod','desk']:pose(tag)
