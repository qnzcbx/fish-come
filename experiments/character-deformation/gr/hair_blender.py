"""只读自制发片和自绘透明度图集。控制点保存在 Blender 曲线及外置 JSON 两处。"""
import bpy,json,numpy as np
def install(out,load,geometry,group,attach,basic,principled,Z):
    cfg=json.loads((out/'hair.json').read_bytes())
    data=load('hair',cfg['fields'])
    col=group('G1.1 · 独立短发')
    ob=geometry('GR.Hair',data,col)
    ob.data.normals_split_custom_set_from_vertices(Z(data['normal'].reshape(-1,3)).tolist())
    m=basic('GR · 短发色素与透射',.48)
    ob.data.materials.append(m)
    p=principled(m)
    p.inputs['Specular IOR Level'].default_value=.29
    next(i for i in p.inputs if i.name in ['Anisotropic','Anisotropic IOR Level']).default_value=.55
    p.inputs['Anisotropic Rotation'].default_value=.25
    tree=m.node_tree;link=tree.links.new
    tex=tree.nodes.new('ShaderNodeTexImage');tex.location=(-840,-145)
    tex.image=bpy.data.images.load(str(out/'fibers.png'),check_existing=False)
    tex.image.colorspace_settings.name='Non-Color';tex.image.pack()
    mix=tree.nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=.81;mix.location=(-254,396)
    link(p.inputs['Base Color'].links[0].from_socket,mix.inputs[1]);link(tex.outputs['Color'],mix.inputs[2])
    link(mix.outputs[0],p.inputs['Base Color'])
    mask=tree.nodes.new('ShaderNodeMath');mask.operation='MULTIPLY';mask.inputs[1].default_value=1.67;mask.use_clamp=True
    mask.location=(-345,-207);link(tex.outputs['Alpha'],mask.inputs[0]);link(mask.outputs[0],p.inputs['Alpha'])
    m.surface_render_method='DITHERED'
    ob['发片数']=cfg['cards'];ob['来源']='40a / 40d 自建引导线与程序纹理，静态发片'
    bpy.context.view_layer.update();attach(ob)
    meta=json.loads((out/'guide.json').read_bytes())
    crv=bpy.data.curves.new('GR · 控制多段线','CURVE');crv.dimensions='3D'
    control=bpy.data.objects.new('GR.Guides',crv);col.objects.link(control)
    for g in meta:
        line=crv.splines.new('POLY');line.points.add(len(g['points'])-1)
        for point,(x,y,z) in zip(line.points,g['points']):point.co=(x*.001,-z*.001,1.733+y*.001,1)
    control['参数']=json.dumps([{k:v for k,v in row.items() if k!='points'} for row in meta],ensure_ascii=False)
    control['说明']='显示 GR.Guides 后编辑控制点。修改后用 gr/export_guides.py 写回工作区。'
    control.display_type='WIRE';control.show_in_front=True;control.hide_render=True
    bpy.context.view_layer.update();attach(control);control.hide_set(True)
    bpy.context.scene.cycles.transparent_max_bounces=12
