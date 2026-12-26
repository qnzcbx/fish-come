"""生成独立的静态 GLB、各动作的绝对位置与骨架叠图数据。"""
from pathlib import Path
import hashlib
import io
import json
import struct
import sys
import time

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from look import package, normal, unit, poses

OUT = ROOT / 'webdata'
OUT.mkdir(exist_ok=True)
rig = np.load(ROOT / 'data/rig.npz')
major = json.loads((ROOT / 'k0/joints.json').read_text(encoding='utf8'))['base']


def dump(path, payload):
    path.write_text(json.dumps(payload, ensure_ascii=False, allow_nan=False, indent=2), encoding='utf8')


def skeleton(tag, p, base):
    joints = p['joints']
    if tag == 'K0':
        indices = [i for i,n in enumerate(base['names']) if n in major]
        parent_ids = []
        for i in indices:
            k = int(base['parents'][i])
            while k>=0 and k not in indices:
                k = int(base['parents'][k])
            parent_ids.append(indices.index(k) if k>=0 else -1)
        return dict(names=base['names'][indices].tolist(),
                    joints=joints[indices].tolist(), parents=parent_ids)
    count = len(joints)
    names = rig['joint_names'].tolist()
    assert names[:count] == base['names'].tolist()
    parent_ids = base['parents'].tolist()
    points = list(joints)
    # 辅助扭转实际由官方蒙皮器求值。这里只按扭转比例标出它在对应骨段上的位置。
    for i in range(count,len(names)):
        a = int(rig['control_joint_indices'][i])
        child, = np.flatnonzero(base['parents']==a)
        ratio = float(rig['twist_fractions'][i])
        points.append(joints[a]*(1-ratio)+joints[child]*ratio)
        parent_ids.append(a)
    return dict(names=names,joints=np.array(points).tolist(),parents=parent_ids,
                twist_display='辅助点用于示意分段，非关节变换的实际原点',
                twist_driver_indices=rig['twist_driver_indices'].tolist(),
                twist_fractions=rig['twist_fractions'].tolist())


def linear(c):
    c = np.clip(np.asarray(c,dtype='<f4'),0,1)
    return np.where(c<=.04045, c/12.92, ((c+.055)/1.055)**2.4)


def make_glb(tag, meshes, base):
    scene = dict(name=tag,nodes=[])
    doc = dict(asset=dict(version="2.0",generator="鱼来 · K2"),scene=0,scenes=[scene],
               meshes=[],materials=[],nodes=[],accessors=[],bufferViews=[],
               extras=dict(units="m",up="+Y",front="+Z",pose="A",geometry="baked"))
    binary = bytearray()
    def add_view(blob,target=None):
        b = dict(buffer=0,byteOffset=len(binary),byteLength=len(blob))
        if target:
            b['target']=target
        doc['bufferViews'].append(b)
        binary.extend(blob)
        binary.extend(b'\0' * (-len(binary)%4))
        return len(doc['bufferViews'])-1
    def attr(values,kind,bounds=False):
        indices = kind=='SCALAR'
        arr = np.ascontiguousarray(values,dtype='<u4' if indices else '<f4')
        assert arr.ndim==(1 if indices else 2) and np.isfinite(arr).all()
        view = add_view(arr.tobytes(),34963 if indices else 34962)
        node = dict(componentType=5125 if indices else 5126,bufferView=view,count=len(arr),type=kind)
        if bounds:
            node.update(min=arr.min(axis=0).tolist(), max=arr.max(axis=0).tolist())
        doc['accessors'].append(node)
        return len(doc['accessors'])-1
    # 发卡颜色由顶点控制。内嵌纹理只引用项目自带的原始透明度通道。
    with Image.open(ROOT/'k0/hair.png') as img:
        mask = Image.new('RGBA',img.size,'white')
        mask.putalpha(img.getchannel('A'))
    png=io.BytesIO()
    mask.save(png,'PNG')
    doc['images']=[dict(bufferView=add_view(png.getvalue()),mimeType='image/png',name='Hair alpha')]
    doc['textures']=[dict(source=0)]
    stats={}
    for name,mesh in meshes.items():
        v,f = np.asarray(mesh['v'],dtype='<f4'),np.asarray(mesh['f'])
        assert f.ndim==2 and f.shape[1]==3 and f.min()>=0 and f.max()<len(v)
        n = normal(v,f)
        if tag=='K0' and name=='Body':
            sm = np.zeros_like(n)
            np.add.at(sm,base['native'],n)
            n = unit(sm[base['native']])
        # 极小睫毛三角面在预览法线的分母下限以内，交换格式仍要求单位向量。
        length = np.linalg.norm(n,axis=1)
        invalid = length==0
        n[invalid] = [0,0,1]
        small = (np.abs(length-1)>1e-6) & ~invalid
        n[small] /= length[small,None]
        pbr = dict(metallicFactor=0.,roughnessFactor=.31 if name=='Eye' else .82)
        material = dict(name=tag+'_'+name,pbrMetallicRoughness=pbr,doubleSided=True)
        attrs = dict(POSITION=attr(v,'VEC3',True),NORMAL=attr(n,'VEC3'),
                     COLOR_0=attr(linear(mesh['rgb']),'VEC3'))
        if name=='Hair':
            uv = mesh['uv'].copy()
            uv[:,1] = 1-uv[:,1]
            attrs['TEXCOORD_0'] = attr(uv,'VEC2')
            pbr['baseColorTexture'] = dict(index=0)
            material.update(alphaMode='MASK',alphaCutoff=.17)
        i=len(doc['nodes'])
        doc['materials'].append(material)
        primitive = dict(attributes=attrs,indices=attr(f.ravel(),'SCALAR'),material=i)
        doc['meshes'].append(dict(name=name,primitives=[primitive]))
        doc['nodes'].append(dict(mesh=i,name=name))
        scene['nodes'].append(i)
        stats[name]=dict(vertices=len(v),triangles=len(f),fallback_normals=int(invalid.sum()))
    doc['buffers']=[dict(byteLength=len(binary))]
    j=json.dumps(doc,separators=(',',':'),allow_nan=False).encode('utf8')
    j+=b' '*(-len(j)%4)
    out=struct.pack('<4sIII4s',b'glTF',2,28+len(j)+len(binary),len(j),b'JSON')+j
    out+=struct.pack('<I4s',len(binary),b'BIN\0')+binary
    (OUT/(tag+'.glb')).write_bytes(out)
    return dict(meshes=stats,size=len(out),sha256=hashlib.sha256(out).hexdigest())


def build(tag):
    start=time.perf_counter()
    exported=[]
    for key,meshes,p,base in package(tag):
        joints=skeleton(tag,p,base)
        dump(OUT/(key+'.json'),joints)
        if key==tag:
            result=make_glb(tag,meshes,base)
            topo={k:np.asarray(q['f']).copy() for k,q in meshes.items()}
            result['display_joints']=len(joints['names'])
        else:
            assert meshes.keys()==topo.keys()
            for k,q in meshes.items():
                assert np.array_equal(q['f'],topo[k]),(key,k)
            np.savez(OUT/(key+'.npz'),**{k:np.asarray(q['v'],dtype='<f4') for k,q in meshes.items()})
        exported.append(key)
    result.update(elapsed_s=time.perf_counter()-start,exported=exported)
    assert len(exported)==len(poses)
    print(tag,result['size'],result['elapsed_s'],len(exported),flush=True)
    return result


if __name__=='__main__':
    dump(OUT/'exports.json',{tag:build(tag) for tag in ['K0','K2']})

