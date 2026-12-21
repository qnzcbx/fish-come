"""Head-A 的受控试验。眼球、全部光学参数和贴图沿用归档。"""
import numpy as np,json
from pathlib import Path
from scipy.spatial import cKDTree
from source import out,src,p,faces
from section import edge_ring
A=out.parents[0]/'G1.1-Head-A/views/gr'
config=json.loads((A/'model.json').read_bytes())
index=np.fromfile(A/'index.bin','<u4')
base_moves=np.fromfile(A/'moves.bin','<f4').reshape(-1,len(index),3)
a=p.copy()
a[index]+=base_moves[0]*1000
# 固定同一对睑缘拓扑点。内眦以泪阜靠鼻侧的折转点为界，外眦以睑缘交汇处为界。
med,lat=7875,7579
span=a[lat,0]-a[med,0]
def smooth(lo,hi,x):
    k=np.clip((x-lo)/(hi-lo),0,1)
    return k*k*(3-2*k)
def ga(x,c,r):return np.exp(-((x-c)/r)**2)
def shapes(v):
    X,y,z=v.T;x=np.abs(X)
    # 两个端点分开，主体只沿睑缘扇形过渡。瞳孔上下方不动。
    area=smooth(63,82,z)*smooth(1711,1726,y)*smooth(1752,1737,y)
    inner=smooth(9,17.98,x)*smooth(32.5,19.4,x)*area
    outer=smooth(34.5,47.8,x)*smooth(63,50,x)*area
    # 向外移动的眼角顺眶壁后收，泪阜与颞侧的组织体积连续。
    amount=span*.10
    wide=np.column_stack((np.sign(X)*(.79*outer-.21*inner),0*y,-.27*outer-.047*inner))*amount
    # 其余四个变量在第二轮分别加入。权重 1 对应本次对照的单项幅度。
    g=smooth(16,26,x)*smooth(51,40,x)*smooth(76,90,z)
    top=smooth(1731.1,1735.8,y)*smooth(1744,1737,y)*g
    bottom=smooth(1731.5,1728,y)*ga(y,1727,4.25)*g
    def v2(dy,dz=0):return np.stack([0*y,dy,dz+0*y],1)
    return dict(Width=wide,Height=v2(.35*top-.35*bottom),
        Curve=v2(-.34*ga(x,41,3.8)*bottom+.26*ga(x,36,6.6)*bottom+.36*ga(x,30,4.6)*top),
        Cover=v2(-.45*top,.14*top),
        Tilt=v2(-1.66*outer*ga(y,1733,9)))
def measures(v):
    section=edge_ring(v,faces)
    x=np.arange(23.,46.21,.10)
    ys=np.array([section(k) for k in x])[:,:,0]
    low,high=ys.T
    i0=np.argmin(abs(x-33.45))
    return {'span':round(float(v[lat,0]-v[med,0]),3),'corners':v[[med,lat],:2].round(3).tolist(),
        'aperture':round(float((high-low).max()),3),'center':ys[i0].round(3).tolist(),
        'curve':ys[np.searchsorted(x,[26,30,34,38,42]),0].round(3).tolist()}
def write():
    c=shapes(a)
    # 睫毛根采用相邻表面位移，同一根睫毛上的各点保持原长。
    fields=config['pieces']['lashes'];data=(A/'lashes.bin').read_bytes()
    offset=0;raw={}
    for k,n in fields.items():
        raw[k]=np.frombuffer(data,'<f4',n,offset);offset+=n*4
    roots=((raw['position']+raw['Fit']).reshape(-1,22,3)[:,:2].mean(1)*1000)
    d,j=cKDTree(a).query(roots,k=5)
    w=1/(.05+d)**2;w/=w.sum(1)[:,None]
    with (out/'trials.bin').open('wb') as f:
        for m in c.values():
            lash=np.repeat((m[j]*w[:,:,None]).sum(1),22,axis=0)
            (np.vstack([m[index],lash])*.001).astype('<f4').tofile(f)
    report={str(q):measures(a+c['Width']*q/10) for q in [0,5,8,10]}
    print(report)
    (out/'trials.json').write_text(json.dumps(report,indent=1))
if __name__=='__main__':write()
