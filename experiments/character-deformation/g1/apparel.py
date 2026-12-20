"""可隐藏的短裤展示几何。继承人体源顶点权重，按各检查帧补回局部接触差。"""
import bpy
import numpy as np
def fit(out,body,rig,ids,collection,material,meta,axis,report):
    wrap=np.load(out/'wrap.npz')
    pos=wrap['pos'];count=pos.shape[1]
    lookup=np.argsort(ids)
    mapping=lookup[wrap['ids']]
    factor=wrap['weights']
    mesh=bpy.data.meshes.new("G1 · 腰头、裤身与翻边")
    mesh.from_pydata(axis(pos[0]).tolist(),[],wrap['face'].tolist())
    mesh.update()
    mesh.polygons.foreach_set("use_smooth",np.ones(len(mesh.polygons),bool))
    shorts=bpy.data.objects.new("G1.Shorts",mesh)
    collection("05 · 贴身运动短裤").objects.link(shorts)
    mat=material("墨灰 · 细针织",(.061,.065,.078))
    nodes=mat.node_tree.nodes
    attribute=nodes.new("ShaderNodeVertexColor")
    attribute.layer_name="针织"
    shader=next(n for n in nodes if n.type=="BSDF_PRINCIPLED")
    shader.inputs['Roughness'].default_value=.865
    mat.node_tree.links.new(attribute.outputs[0],shader.inputs['Base Color'])
    mesh.materials.append(mat)
    attr=mesh.color_attributes.new(name="针织",type='FLOAT_COLOR',domain='POINT')
    attr.data.foreach_set('color',np.column_stack([wrap['color'],np.ones(count,'f')]).ravel())
    rows=[];cols=[];vals=[];g={}
    order={k:i for i,k in enumerate(meta["names"])}
    for i,(ab,uv) in enumerate(zip(mapping,factor)):
        mix={}
        for a,w in zip(ab,uv):
            if w<=0:continue
            for link in body.data.vertices[int(a)].groups:
                k=body.vertex_groups[link.group].name
                mix[k]=mix.get(k,0)+w*link.weight
        for k,weight in mix.items():
            if not weight:continue
            if k not in g:g[k]=shorts.vertex_groups.new(name=k)
            g[k].add([i],float(weight),'REPLACE')
            rows.append(i);cols.append(order[k]);vals.append(weight)
    shorts.modifiers.new("全权重跟随","ARMATURE").object=rig
    shorts.shape_key_add(name="Basis")
    first=np.unique(rows,return_index=True)[1]
    vals=np.asarray(vals)
    for i,(k,v) in enumerate(meta['poses'].items()):
        if i==0:continue
        influences=np.array(v['m']).reshape(-1,3,4)
        palette=np.add.reduceat(influences[cols]*vals[:,None,None],first,axis=0)
        adjusted=np.linalg.solve(palette[:,:,:3],(pos[i]-palette[:,:,3])[:,:,None])[:,:,0]
        # 检查帧间由 Blender 形态键插值。这里不模拟布料动力学。
        if i in (8,9):continue
        key=shorts.shape_key_add(name='G1 · 贴合 '+str(i),from_mix=False)
        key.data.foreach_set('co',axis(adjusted).astype('f').ravel())
        for t in range(10):
            key.value=1 if t==i or (i==2 and t in (8,9)) else 0
            key.keyframe_insert(data_path='value',frame=t)
    report["shorts"]={"vertices":count,"triangles":len(mesh.polygons),"groups":len(g)}
    return shorts
