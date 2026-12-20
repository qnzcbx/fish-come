"""检查非相邻三角形的实际交线，按原生绑定位置分区。"""
import sys, numpy as np, json
from mathutils.bvhtree import BVHTree
from pathlib import Path
home=Path(__file__).resolve().parents[1]/"views/g1"
if __name__=="__main__":
    key=sys.argv[-1]
    f=np.fromfile(home/'faces.bin','<u4').reshape(-1,3)
    a=np.fromfile(home/(key+'.bin'),'<f4').reshape(-1,54412,3)
    p=a[0][f].mean(axis=1)
    charts=[set(row) for row in f]
    for i in (0,1,2,5,6,7):
        tree=BVHTree.FromPolygons(a[i].tolist(),f.tolist(),all_triangles=True)
        pairs=np.array([(u,v) for u,v in tree.overlap(tree) if u<v and not charts[u]&charts[v]])
        if not len(pairs):continue
        q=np.abs(p[pairs[:,0]])
        r=np.abs(p[pairs[:,1]])
        print(i,len(q),end=' ')
        for name,mask in [('body',q[:,1]<1.59),('face',q[:,1]>=1.59)]:
            if i>0 and name=='face':continue
            if mask.any():
                c=np.column_stack([q[mask,:2],r[mask,:2]])
                pts,counts=np.unique(np.round(c*20).astype(int)*5,axis=0,return_counts=True)
                print(name,int(mask.sum()),[(int(counts[k]),pts[k].tolist()) for k in counts.argsort()[::-1][:4]],end=' ')
        print()
