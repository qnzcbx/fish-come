"""按真实表情权重检查双侧内外眼睑，聚合相交面片所处的静息位置。"""
from pathlib import Path
import numpy as np, json,sys
from mathutils.bvhtree import BVHTree
out=Path(__file__).resolve().parents[1]/'views/gr'
base=np.fromfile(out.parent/'g1/G1.bin','<f4').reshape(10,-1,3)[0]*1000
f=np.fromfile(out.parent/'g1/faces.bin','<u4').reshape(-1,3)
keys=json.loads((out/'model.json').read_bytes())['keys']
pieces=np.fromfile(out/'moves.bin','<f4').reshape(len(keys),-1,3)*1000
ix=np.fromfile(out/'index.bin','<u4')
near=(abs(base[:,0])<59)&(abs(base[:,1]-1732)<22)&(base[:,2]>48)
f=f[near[f].all(axis=1)]
idx,inv=np.unique(f.ravel(),return_inverse=True);f=inv.reshape(-1,3)
data={k:np.zeros(base.shape) for k in keys}
for k,m in zip(keys,pieces):data[k][ix]=m
def check(w,tag):
    v=base[idx].copy()
    for k,value in w.items():v+=value*data[k][idx]
    t=BVHTree.FromPolygons(v.tolist(),f.tolist(),all_triangles=True)
    hits=np.array([(i,j) for i,j in t.overlap(t) if i<j and set(f[i]).isdisjoint(f[j])],int)
    if '--verbose' not in sys.argv:
        if len(hits):print(tag,len(hits),end=' / ')
        return len(hits)
    if len(hits):
        r=base[idx][f[hits]].mean(2)
        p=v[f[hits]].mean(2)
        d=data['oldBlink'][idx][f[hits]].mean(2)
        side=(d[:,:,1]<-1.).sum(1)
        for i,label in enumerate(['下睑','睑缘接触','上睑']):
            s=side==i
            if s.any():
                vals=np.c_[abs(r[s,:,0]).ravel(),r[s,:,1:].reshape(-1,2),p[s,:,1:].reshape(-1,2),d[s,:,1].ravel()]
                print(tag,label,len(vals)//2,np.percentile(vals,[0,50,100],axis=0).round(2).tolist())
    return len(hits)
motion=json.loads((out/'motion.json').read_bytes())
static={j+10:check(pose['weights'],str(10+j)) for j,pose in enumerate(motion['poses'])}
for amount in [.25,.7,.85,.93,.97,.99]:check({'Fit':1,'Blink':amount,'Bend':amount*(1-amount)*4},str(amount))
legacy=check({'oldBlink':1},'旧')
if '--animation' in sys.argv:
    cache={}
    for i,item in enumerate(motion['animation']):
        key=tuple(item['weights'].values())
        if key not in cache:cache[key]=check(item['weights'],'帧'+str(i+24))
    print('表情曲线',len(motion['animation']),'实际不同组合',len(cache),'存在眼睑自交的组合',sum(v>0 for v in cache.values()))
    (out/'lid-check.json').write_text(json.dumps(dict(static=static,sourceBlink=legacy,
        frames=len(motion['animation']),combinations=len(cache),maxPairs=max(cache.values())),indent=2),'utf8')
