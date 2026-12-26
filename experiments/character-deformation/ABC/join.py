"""垂臂静态装配。以毫米计算，只对独立头施加整体平移，过渡留在颈部。"""
from probe import *
from studio import normal
from garment import hems
from scipy.spatial.distance import cdist
from scipy.sparse import csr_matrix
from collections import Counter

def edge_table(f):
    return np.stack((f,np.roll(f,-1,1)),axis=-1).reshape(-1,2)
def boundary(f):
    e=edge_table(f)
    _,ix,c=np.unique(np.sort(e,axis=1),axis=0,return_index=True,return_counts=True)
    return e[ix[c==1]]
def rims(v,f,t,below):
    use=(v[f,1].mean(1)<t)==below
    while True:
        ed=boundary(f[use]);ed=ed[abs(v[ed,1].mean(1)-t)<20]
        a,b=np.unique(ed,return_counts=True)
        if max(b)<=2:break
        for k in a[b>2]:
            use[np.any(f==k,axis=1)]=True
    ring=[int(ed[0,0])]
    link=dict(ed.tolist())
    while True:
        k=link[ring[-1]]
        if k==ring[0]:break
        assert k not in ring
        ring.append(k)
    return f[use],np.array(ring)

