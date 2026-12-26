"""四组 A/C 独立人物。使用 Cycles 渲染肤色、眉眼和带遮罩的发片。"""
import bpy
from mathutils import Vector
import os,sys,math,json
from pathlib import Path
import numpy as np
root=Path(__file__).resolve().parent
os.chdir(root)
sys.path.insert(0,str(root))
from surface import parts, linear, KEYS
from crest import dress
source=root.parent/"models/D7-185-Crest.blend"
assert bpy.app.background
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
def xyz(x):return np.ascontiguousarray(x[:,[0,2,1]]*[1.,-1.,1.],dtype='f')
def aim(o,loc,center):
    o.location=loc
    o.rotation_euler=(Vector(center)-Vector(loc)).to_track_quat('-Z','Y').to_euler()

def pigments():

    result={}
    for name,rough,spec in [('Body',.53,.28),('Eye',.27,.38),('Mouth',.42,.32),
        ('Hair',.53,.22),('Strands',.6,.19),('Brow',.76,.14),('Lash',.72,.14),
        ('Iris',.25,.34),('Shorts',.83,.18),('Cap',.75,.13)]:
        m=bpy.data.materials.new(name);m.use_nodes=True
        nt=m.node_tree
        p=nt.nodes.get("Principled BSDF")
        def value(k,v):p.inputs[k].default_value=v
        src=nt.nodes.new('ShaderNodeVertexColor')
        src.layer_name='Tint';src.location=(-520,300)
        nt.links.new(src.outputs['Color'],p.inputs['Base Color'])
        value('Roughness',rough)
        value('Specular IOR Level',spec)
        if name=='Body':
            value('Subsurface Weight',.014)
            value('Subsurface Radius',(1.,.43,.27))
            value('Subsurface Scale',.0014)
            noise=nt.nodes.new('ShaderNodeTexNoise');noise.location=(-640,40)
            noise.inputs['Scale'].default_value=880
            noise.inputs['Detail'].default_value=2
            src2=nt.nodes.new('ShaderNodeTexCoord');src2.location=(-930,30)
            nt.links.new(src2.outputs['Object'],noise.inputs['Vector'])
            bump=nt.nodes.new('ShaderNodeBump');bump.location=(-305,70)
            bump.inputs['Strength'].default_value=.20
            bump.inputs['Distance'].default_value=.000081
            nt.links.new(noise.outputs['Fac'],bump.inputs['Height'])
            nt.links.new(bump.outputs['Normal'],p.inputs['Normal'])
            fine=nt.nodes.new('ShaderNodeTexNoise');fine.location=(-640,-300)
            fine.inputs['Scale'].default_value=165.
            fine.inputs['Detail'].default_value=4
            fine.inputs['Roughness'].default_value=.71
            nt.links.new(src2.outputs['Object'],fine.inputs['Vector'])
            tone=nt.nodes.new('ShaderNodeValToRGB');tone.location=(-365,-300)
            tone.color_ramp.elements[0].color=(.899,.82,.79,1)
            tone.color_ramp.elements[1].color=(1.10,1.17,1.19,1)
            nt.links.new(fine.outputs['Fac'],tone.inputs[0])
            pigment=nt.nodes.new('ShaderNodeMixRGB');pigment.location=(-245,510)
            pigment.blend_type='MULTIPLY';pigment.inputs[0].default_value=.84
            nt.links.new(src.outputs['Color'],pigment.inputs[1])
            nt.links.new(tone.outputs[0],pigment.inputs[2])
            nt.links.new(pigment.outputs[0],p.inputs['Base Color'])
        if name=='Shorts':
            value('Sheen Weight',.08)
            coord=nt.nodes.new('ShaderNodeTexCoord');coord.location=(-980,100)
            height=nt.nodes.new('ShaderNodeSeparateXYZ');height.location=(-745,70)
            nt.links.new(coord.outputs['Generated'],height.inputs[0])
            ramp=nt.nodes.new('ShaderNodeValToRGB');ramp.location=(-430,60)
            gradient=ramp.color_ramp
            gradient.elements[0].position=.0;gradient.elements[0].color=(.013,.020,.029,1.)
            gradient.elements[1].position=.052;gradient.elements[1].color=(.030,.044,.060,1.)
            gradient.elements.new(.909).color=(.013,.019,.027,1.)
            gradient.interpolation='CONSTANT'
            nt.links.new(height.outputs['Z'],ramp.inputs[0])
            nt.links.new(ramp.outputs['Color'],p.inputs['Base Color'])
        result[name]=m
    with bpy.data.libraries.load(str(source),link=False) as (a,b):
        b.materials=['Fitted cards']
    result['Hair']=b.materials[0]
    return result

def mesh(col,key,name,q,mats):
    label=key+'.'+name
    data=bpy.data.meshes.new(label)
    f=q['f']
    data.from_pydata(xyz(q['v']).tolist(),[],f.tolist())
    data.polygons.foreach_set('use_smooth',np.ones(len(f),bool))
    data.materials.append(mats[name])
    if name=='Body':
        data.materials.append(mats['Eye']);data.materials.append(mats['Mouth'])
        data.polygons.foreach_set('material_index',np.int32(q['side']))
    if name=='Hair':
        uv=data.uv_layers.new(name='D7 cards')
        uv.data.foreach_set('uv',np.ascontiguousarray(q['uv'][f],'f').ravel())
    if name=='Hair':
        colr=data.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
        values=np.load(root.parent/'K2/k0/hair_rgba.npy')
        colr.data.foreach_set('color',np.ascontiguousarray(values[f],'f').ravel())
    colors=data.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='POINT')
    colors.data.foreach_set('color',np.column_stack((linear(q['rgb']),np.ones(len(q['v']),'f'))).ravel())
    if name=='Hair':
        data.color_attributes.active_color_index=0
        data.color_attributes.render_color_index=0
    obj=bpy.data.objects.new(label,data);col.objects.link(obj)
    if name=='Iris':obj.visible_shadow=False
    return obj

def stage(s):
    # 第 141 帧的两个矩形光源和双通路背景，忽略母版中未参与渲染的灯组。
    with bpy.data.libraries.load(str(source),link=False) as (a,b):
        b.worlds=['I1 | Soft grey']
        b.objects=['Test | Window','Test | Pale wall','I1 | hair']
    s.world=b.worlds[0]
    for o in b.objects:
        assert not o.parent
        s.collection.objects.link(o)
        o.hide_viewport=o.type=='LIGHT'
    s.camera=b.objects[2]
    assert s.camera.type=='CAMERA'
    s.camera.name='正面'
    s.camera.location=(0,-1.506,1.734)
    s.camera.rotation_euler=(math.pi/2,0,0)
    s.camera.data.ortho_scale=.335
    for key,yaw,h,scale in [('全身',0,.939,2.04),('斜侧',30,1.734,.335)]:
        lens=bpy.data.cameras.new(key);lens.type='ORTHO';lens.ortho_scale=scale
        ob=bpy.data.objects.new(key,lens);s.collection.objects.link(ob)
        center=Vector((0,-.006,h));a=math.radians(yaw)
        aim(ob,center+Vector((math.sin(a),-math.cos(a),.062 if key=='全身' else 0))*3.,center)
    # 使用同色地面，仅让脚底真实几何产生接触遮挡。
    floor=bpy.data.meshes.new('接触地面')
    floor.from_pydata([(x,y,-.00021) for x,y in [(-2,-2),(2,-2),(2,2),(-2,2)]],[],[(0,1,2,3)])
    plane=bpy.data.objects.new('接触地面',floor);s.collection.objects.link(plane)
    plane.hide_viewport=True
    plane.visible_diffuse=plane.visible_glossy=plane.visible_shadow=False
    floorMat=bpy.data.materials.new('柔灰地面');floorMat.use_nodes=True
    nt=floorMat.node_tree
    ao=nt.nodes.new('ShaderNodeAmbientOcclusion');ao.location=(-350,0);ao.samples=12
    ao.inputs['Color'].default_value=(.68,.72,.77,1.)
    ao.inputs['Distance'].default_value=.215
    emit=nt.nodes.new('ShaderNodeEmission');emit.location=(0,-100)
    nt.links.new(ao.outputs['Color'],emit.inputs['Color'])
    nt.links.new(emit.outputs[0],nt.nodes.get('Material Output').inputs['Surface'])
    floor.materials.append(floorMat)
    # 全身补光只在全身相机拍摄时启用。
    for label,x,watts in [('低位反射',-1.,30),('腿部轮廓',.8,15)]:
        lamp=bpy.data.lights.new(label,'AREA');lamp.energy=watts;lamp.size=1.55
        ob=bpy.data.objects.new(label,lamp);s.collection.objects.link(ob)
        aim(ob,(x,-1.36 if x<0 else .96,.765),(0,.03,.79))
        ob.hide_render=ob.hide_viewport=True

def toggle(obj,i):
    for j in range(1,5):
        obj.hide_render=obj.hide_viewport=(i!=j)
        obj.keyframe_insert('hide_viewport',frame=j)
        obj.keyframe_insert('hide_render',frame=j)

def setup():
    assert not bpy.data.filepath
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene
    s.unit_settings.system='METRIC';s.frame_start=1;s.frame_end=4;s.render.fps=1
    s.render.engine='CYCLES';s.cycles.device='CPU'
    s.cycles.samples=24;s.cycles.max_bounces=3;s.cycles.transparent_max_bounces=18
    s.cycles.glossy_bounces=1;s.cycles.diffuse_bounces=1;s.render.hair_type='STRAND';s.render.hair_subdiv=0
    s.cycles.use_denoising=True;s.cycles.adaptive_threshold=.035
    s.render.resolution_x=864;s.render.resolution_y=864;s.render.resolution_percentage=100
    s.render.image_settings.file_format='JPEG';s.render.image_settings.quality=98
    s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast';s.view_settings.exposure=0
    mats=pigments()
    for i,key in enumerate(KEYS,1):
        a=np.load('data/'+key+'.npz')
        col=bpy.data.collections.new(key);s.collection.children.link(col)
        for name,q in parts(key).items():
            if name=='Strands':continue
            obj=mesh(col,key,name,q,mats)
            if name=='Body':
                obj.vertex_groups.new(name='07 · 原头保护区').add(a['mapping'][a['protected']].tolist(),1.,'REPLACE')
                obj.vertex_groups.new(name='颈部过渡').add(np.where(a['transition'])[0].tolist(),1.,'REPLACE')
            toggle(obj,i)
        for strand in dress(s,col,key):toggle(strand,i)
        s.timeline_markers.new(f'{i}   {key}',frame=i)
    stage(s)
    s.frame_set(2)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                sp=area.spaces.active;sp.overlay.show_overlays=False
                sp.region_3d.view_perspective='CAMERA'
                sp.region_3d.view_distance=.91
                sp.region_3d.view_location=(0,0,1.66);sp.shading.color_type='VERTEX'
    bpy.data.texts.new('说明').write("第 1–4 帧依次为 K0-A、K0-C、K2-A、K2-C。方向键切换。F12 查看透明发片与皮肤。默认相机为 D7 正面，另有斜侧和全身。每套保留两个顶点组标记原头与颈部过渡。无动作骨架。")
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'ABC-185.blend'),compress=True)

def verify():
    s=bpy.context.scene;report={}
    for i,key in enumerate(KEYS,1):
        s.frame_set(i);bpy.context.view_layer.update()
        items=parts(key);del items['Strands']
        curves=[o for o in s.objects if o.type=='CURVES' and not o.hide_render]
        assert len(curves)==13 and all(o.name.startswith(key+'.') and not o.hide_viewport for o in curves)
        assert sum(len(o.data.curves) for o in curves)==66894
        assert {o.name for o in s.objects if o.type=='MESH' and not o.hide_render and o.name!='接触地面'}=={key+'.'+n for n in items}
        for n,q in items.items():
            o=s.objects[key+'.'+n];assert not o.hide_viewport
            v=np.empty(q['v'].shape,'f');o.data.vertices.foreach_get('co',v.ravel())
            err=np.max(abs(v-xyz(q['v'])))*1000
            assert err<.0001
            c=np.empty((len(v),4),'f');o.data.color_attributes['Tint'].data.foreach_get('color',c.ravel())
            assert np.allclose(c[:,:3],linear(q['rgb']),atol=1e-6)
            report[o.name]=dict(verts=len(v),error_mm=float(err))
    assert not bpy.data.libraries and all(i.packed_file for i in bpy.data.images if i.source=='FILE')
    (root/'checks/blend.json').write_text(json.dumps(report,indent=2))

def render():
    s=bpy.context.scene
    for mode in ("face","body"):
        if "--hero" in args and mode=="body":continue
        if "--body" in args and mode=="face":continue
        s.camera=bpy.data.objects['正面' if mode=='face' else '全身']
        assert s.camera.data.type=='ORTHO'
        s.render.use_persistent_data=True
        for name in ['低位反射','腿部轮廓']:s.objects[name].hide_render=mode!='body'
        s.render.resolution_x,s.render.resolution_y=(864,864) if mode=='face' else (555,1350)
        s.cycles.samples=22 if mode=='face' else 18
        if '--test' in args:
            s.cycles.samples=10
            s.render.resolution_percentage=87
        for i,k in enumerate(KEYS,1):
            if '--test' in args and k!='K0-C':continue
            if '--only' in args and k not in args:continue
            s.frame_set(i)
            dst='checks/preview-' if '--test' in args else 'renders/'
            s.render.filepath=str(root/(dst+k+'-'+mode+'.jpg'))
            bpy.ops.render.render(write_still=True)
if '--check' in args:verify()
else:
    if not bpy.data.filepath:setup()
    if '--save-only' not in args:render()
