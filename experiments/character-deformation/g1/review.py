"""只读重开母版，用 Blender 工作台检查顶点色与阴影。"""
import bpy,math
from pathlib import Path
from mathutils import Vector
import numpy as np
if not bpy.app.background:raise RuntimeError()
out=Path(__file__).resolve().parents[1]/'views/g1'
sc=bpy.context.scene
sc.frame_set(2)
mesh=bpy.data.objects['G1.Body'].data
assert bpy.data.objects['G1.Shorts'] and bpy.data.objects['G1.Hair']
a=np.empty((len(mesh.loops),4),'f')
mesh.color_attributes['G1 Studio'].data.foreach_get('color',a.ravel())
ix=np.empty(len(a),'i')
mesh.loops.foreach_get('vertex_index',ix)
p=np.empty((len(mesh.vertices),3),'f')
mesh.vertices.foreach_get('co',p.ravel())
x,z,y=p[ix].T
for part,mask in [('耳廓',(abs(x)>.076)&(y>1.677)&(y<1.744)&(abs(z)<.034)),('下颌',(abs(x)>.03)&(y>1.619)&(y<1.661)&(abs(z)<.075)),('颈侧',(abs(x)>.038)&(y>1.556)&(y<1.594))]:
    print(part,len(a[mask]),np.round(np.median(a[mask],axis=0),4),flush=True)
sc.render.engine='BLENDER_WORKBENCH'
sc.render.resolution_percentage=100
sc.render.image_settings.file_format="JPEG"
sc.render.image_settings.quality=95
sc.render.resolution_x=640;sc.render.resolution_y=640
sc.display.render_aa='16'
sc.display.shading.color_type='VERTEX'
sc.display.shading.show_object_outline=False
bpy.ops.object.camera_add()
cam=bpy.context.object;sc.camera=cam;cam.data.type="ORTHO"
for name,angle,mode,y,size in [('ear',70,'STUDIO',1.73,.345),('basecolor',70,'FLAT',1.73,.345),('fit',-14,'STUDIO',.912,.588)]:
    theta=math.radians(angle)
    target=Vector((0,0,y));cam.location=target+Vector((math.sin(theta),-math.cos(theta),.025))*3
    cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.ortho_scale=size
    sc.display.shading.light=mode;sc.display.shading.show_cavity=False
    sc.display.shading.show_specular_highlight=False
    sc.render.filepath=str(out/('workbench-'+name+'.jpg'))
    bpy.ops.render.render(write_still=True)

# 只在独立进程里改变检查灯光，不把相机和灯光写回母版。
import sys
if '--material' in sys.argv:
    sc.render.engine='CYCLES'
    sc.cycles.samples=6
    sc.cycles.max_bounces=3
    sc.cycles.use_denoising=True
    sc.render.resolution_x=576
    sc.render.resolution_y=576
    sc.world.use_nodes=False
    sc.world.color=(.425,.446,.49)
    def light(where,power,size,color):
        bpy.ops.object.light_add(type="AREA",location=where)
        ob=bpy.context.object
        ob.data.energy=power
        ob.data.color=color
        ob.data.shape='DISK'
        ob.data.size=size
        ob.rotation_euler=(Vector((0,0,1.53))-ob.location).to_track_quat('-Z','Y').to_euler()
    light((1.6,-2.4,3.45),95,2.1,(1.,.965,.94))
    light((-.96,1.38,2.5),42,1.2,(.94,.965,1.))
    for name,ang,tilt,center,span,num in [('ear',72,4,(0,0,1.722),.36,2),('nails',78,15,(.548,-.252,.996),.191,0),('read',50,9,(0,-.036,1.717),.367,8)]:
        sc.frame_set(num)
        a,t=map(math.radians,(ang,tilt))
        target=Vector(center)
        cam.location=target+Vector((math.sin(a)*math.cos(t),-math.cos(a)*math.cos(t),math.sin(t)))*2
        cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
        cam.data.ortho_scale=span
        sc.render.filepath=str(out/('material-'+name+'.jpg'))
        bpy.ops.render.render(write_still=True)
