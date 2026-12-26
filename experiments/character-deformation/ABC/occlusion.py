"""在装配后的真实体表向外采样局部遮挡。与可开关的发型无关。"""
from pathlib import Path
import os,bpy,numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from math import cos,sin,sqrt,pi
ROOT=Path(__file__).resolve().parent
os.chdir(ROOT)

def shade(key):
    g=np.load("data/"+key+".npz")
    v=g["v"];f=g["skin_f"]
    tree=BVHTree.FromPolygons(v.tolist(),f.tolist(),all_triangles=True)
    n=np.zeros_like(v)
    w=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])
    for j in range(3): np.add.at(n,f[:,j],w)
    n/=np.maximum(np.linalg.norm(n,axis=1)[:,None],1.e-12)
    values=np.zeros(len(v),'f')
    for high in (True,False):
        count=64 if high else 24
        length=.018 if high else .033
        dirs=[]
        for i in range(count):
            a=2.39996323*i
            t=(i+.4)/count
            dirs.append(Vector((sqrt(t)*cos(a),sqrt(t)*sin(a),sqrt(1-t))))
        for j in np.flatnonzero(((v[:,1]>1.62)==high)&(np.linalg.norm(n,axis=1)>.5)):
            normal=Vector(n[j])
            origin=Vector(v[j])+normal*.00014
            rot=normal.to_track_quat('Z','Y').to_matrix()
            loss=0.
            for ray in dirs:
                hit=tree.ray_cast(origin,rot@ray,length)[3]
                if hit is not None:loss+=(1.-hit/length)**1.55
            values[j]=loss/count
    print(key,np.percentile(values,[50,90,97,99,100]),flush=True)
    return values

assert bpy.app.background
np.savez_compressed("data/occlusion.npz",**{k:shade(k) for k in ['K0-A','K0-C','K2-A','K2-C']})
