"""核对用户官方导出的绑定。只取原文件内的资源偏移和接缝索引，禁止从旧人物转移权重。"""
import json, struct, sys
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
out=Path(__file__).resolve().parents[1]/'views/g1'
sys.path.insert(0,str(out.parents[1]))
from audit_f import Glb

def inspect(key):
    src=out/'G1-185-Official.glb' if key=='G1' else out.parent/'f/H185-animation.glb'
    base=np.fromfile(out/(key+'.tmp'),'<f4').reshape(-1,3)
    base[:,1]-=base[:,1].min()
    glb=Glb(src);d=glb.doc
    with src.open('rb') as f:
        f.seek(12);offset=28+struct.unpack('<I',f.read(4))[0]
    nodes=d['nodes']
    info=next(n['extras']['ultrahuman'] for n in nodes if 'ultrahuman' in n.get('extras',{}))
    assert info['bind']=='A' and info['weightSets']==4 and info['joints']==1185
    surf=d['meshes'][0]['primitives'][0]
    att=surf['attributes']
    p=glb.read(att['POSITION'])
    distance,imap=cKDTree(base).query(p)
    assert len(np.unique(imap))==54412 and np.max(distance)<.00001
    weights=np.concatenate([glb.read(att['WEIGHTS_'+str(i)])for i in range(4)],axis=1)
    assert abs(weights.sum(axis=1)-1).max()<1e-5
    # 检查绑定矩阵与整棵骨架的层级变换。
    worlds={}
    def walk(i,acc):
        n=nodes[i];local=np.eye(4)
        if 'matrix'in n:local=np.array(n['matrix']).reshape(4,4).T
        else:
            local[:3,:3]=Rotation.from_quat(n.get('rotation',[0,0,0,1])).as_matrix()*np.array(n.get('scale',[1,1,1]))
            local[:3,3]=n.get('translation',[0,0,0])
        worlds[i]=acc@local
        for j in n.get('children',[]):walk(j,worlds[i])
    for root in d['scenes'][d.get('scene',0)]['nodes']:walk(root,np.eye(4))
    rest=json.loads((out/(key+'.json')).read_text())['poses']['bind']['j']
    skin=d['skins'][0];matrix=glb.read(skin['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
    joints=np.stack([worlds[k] for k in skin['joints']])
    errors=[np.linalg.norm(worlds[i][:3,3]-rest[nodes[i]['name']]) for i in skin['joints'] if nodes[i]['name'] in rest]
    custom={}
    def view(i):
        v=d['bufferViews'][i]
        return [v.get('byteOffset',0)+offset,v['byteLength']]
    def accessor(i):
        a=d['accessors'][i]
        assert 'sparse' not in a and a.get('byteOffset',0)==0
        return [*view(a['bufferView']),a['componentType'],a['type']]
    custom['textures']=[view(d['images'][d['textures'][i]['source']]['bufferView']) for i in (1,3,4,0,2)]
    custom['source']='../g1/'+src.name if key=='G1' else '../f/'+src.name
    custom['parts']=[]
    for i in range(5):
        t=d['meshes'][i]['primitives'][0]
        a=t['attributes']
        custom['parts'].append({**{k:accessor(v) for k,v in a.items() if k in (['TEXCOORD_0'] if i==0 else ['POSITION','NORMAL','TEXCOORD_0','COLOR_0'])},'indices':accessor(t['indices'])})
    imap.astype('<u2').tofile(out/(key+'.uv.bin'))
    (out/(key+'.surface.json')).write_text(json.dumps(custom),'utf8')
    faces=glb.read(surf['indices']).reshape(-1,3)
    t=imap[faces]
    edges=np.sort(np.concatenate((t[:,[0,1]],t[:,[1,2]],t[:,[2,0]])).astype('i8'),axis=1)
    counts=np.unique(edges[:,0]*len(base)+edges[:,1],return_counts=True)[1]
    return dict(source=src.name,bones=len(skin['joints']),shapeKeys=len(surf['targets']),vertices=len(p),welded=len(np.unique(imap)),triangles=len(t),
        abnormalEdges=int((counts!=2).sum()),jointsMeasured=len(errors),maxJointErrorMm=max(errors)*1e3,inverseBindError=float(abs(joints@matrix-np.eye(4)).max()),
        maxVertexDeviationMm=float(distance.max()*1000),normalLengthError=float(abs(np.linalg.norm(glb.read(att['NORMAL']),axis=1)-1).max()),
        tangentNonFinite=int((~np.isfinite(glb.read(att['TANGENT']))).sum()),maxInfluences=int((weights>0).sum(1).max()),aboveFour=int(((weights>0).sum(1)>4).sum()),
        weightSumError=float(abs(weights.sum(1)-1).max()))
if __name__=='__main__':
    result={k:inspect(k) for k in ['F','G1']}
    print(result['G1'])
    (out/'rig.json').write_text(json.dumps(result,indent=2),'utf8')
