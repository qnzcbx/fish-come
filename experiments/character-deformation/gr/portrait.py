"""与观察页共用的正面取景。只在新建的 GR 工程中布置独立灯组。"""
import bpy, math
from mathutils import Vector
def install(sc):
    # 背景仅供相机可见，环境补光与背景亮度分别可调。
    w=bpy.data.worlds.new('GR · 浅灰摄影棚')
    sc.world=w
    w.color=(.71,.71,.70)
    w.use_nodes=True
    nodes=w.node_tree.nodes
    main=next(n for n in nodes if n.type=='BACKGROUND')
    ray=nodes.new('ShaderNodeLightPath')
    tint=nodes.new('ShaderNodeMixRGB')
    ray.location=(-720,180);tint.location=(-440,260)
    tint.inputs[1].default_value=(.346,.338,.337,1)
    tint.inputs[2].default_value=(.718,.718,.711,1)
    w.node_tree.links.new(ray.outputs['Is Camera Ray'],tint.inputs[0])
    w.node_tree.links.new(tint.outputs['Color'],main.inputs['Color'])
    sc.view_settings.view_transform='Standard';sc.view_settings.look='None'
    sc.view_settings.exposure=0;sc.view_settings.gamma=1
    sc.render.engine='CYCLES'
    sc.cycles.use_denoising=True;sc.cycles.samples=32;sc.cycles.preview_samples=10
    sc.cycles.max_bounces=4;sc.cycles.use_preview_denoising=True
    sc.render.resolution_percentage=100
    sc.render.resolution_x=sc.render.resolution_y=1200
    sc.render.film_transparent=False
    col=bpy.data.collections.new('GR · 摄影棚')
    sc.collection.children.link(col)
    def add(name,data):
        ob=bpy.data.objects.new(name,data);col.objects.link(ob);return ob
    def light(name,position,watts,size,tint,gloss=False):
        lamp=bpy.data.lights.new(name,'AREA')
        lamp.energy=watts*.463;lamp.size=size;lamp.shape='DISK';lamp.color=tint
        ob=add(name,lamp);ob.location=position
        ob.rotation_euler=(Vector((0,0,1.727))-ob.location).to_track_quat('-Z','Y').to_euler()
        ob.visible_glossy=gloss
    light('GR · 正面柔光',(-.095,-1.37,2.285),16,.395,(.97,.985,1),True)
    light('GR · 左上大柔光箱',(-1.45,-1.66,3.6),92,2.55,(1,.955,.922))
    light('GR · 右侧填充',(1.62,-1.16,2.45),38,1.95,(.91,.952,1))
    light('GR · 后侧轮廓',(.7,1.54,2.77),57,1.85,(1,.94,.89))
    cam=sc.camera=add('GR · 无发人像',bpy.data.cameras.new('GR · 正交'))
    cam.data.type='ORTHO'
    frame(cam,0)
    return cam

def frame(cam,deg,span=.405,center=(0,-.0165,1.702)):
    c=Vector(center);r=math.radians(deg)
    cam.location=c+Vector((math.sin(r),-math.cos(r),0))*2
    cam.rotation_euler=(c-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.ortho_scale=span
