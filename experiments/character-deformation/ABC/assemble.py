"""保形接头。身体腿轴及肩胸不动。所有几何计算均以毫米为单位。"""
from join import *
from scipy.ndimage import gaussian_filter1d
from scipy.sparse import eye as identity
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree

def ease(x):
    x=np.clip(x,0,1)
    return x**3*(10-15*x+6*x*x)

def zipper(v,a,b):
    # 输入的两圈顶点方向相同，选择跨环连接，使三角面长边及细长程度的总代价最小。
    def rotate(k,i):return np.roll(k,-i)
    i,j=np.unravel_index(cdist(v[a],v[b]).argmin(),(len(a),len(b)))
    a=rotate(a,i); b=rotate(b,j)
    m,n=len(a),len(b)
    a=np.r_[a,a[0]];b=np.r_[b,b[0]]
    p=v[a,None,:];q=v[b][None,:,:]
    def cost(r,s,t):
        u=r-s;d=t-s
        l=(u**2+d**2+(u-d)**2).sum(-1)
        area=np.linalg.norm(np.cross(u,d),axis=2)
        return l+15*l/(area+1e-5)
    ca=cost(p[:-1],p[1:],q)
    cb=cost(q[:,:-1],q[:,1:],p)
    dp=np.full((m+1,n+1),np.inf);dp[0,0]=0
    sel=np.zeros_like(dp,bool)
    for i in range(m+1):
        for j in range(n+1):
            if not i and not j:continue
            left=dp[i-1,j]+ca[i-1,j] if i else np.inf
            right=dp[i,j-1]+cb[i,j-1] if j else np.inf
            sel[i,j]=left<right
            dp[i,j]=min(left,right)
    rows=[]
    i,j=m,n
    while i or j:
        if sel[i,j]:
            rows.append([a[i],a[i-1],b[j]])
            i-=1
        else:
            rows.append([a[i],b[j-1],b[j]])
            j-=1
    return np.array(rows)
def fair(v,f,free,w=.36):
    # 只在过渡带求离散双调和曲面，带外顶点为固定边界。抑制局部三角面变瘦。
    e=edge_table(f)
    idx=np.where(free)[0]
    h=csr_matrix((np.ones(len(e)),e.T),shape=(len(v),len(v)))
    h.data[:]=1
    degree=h.sum(1).A.ravel()
    L=identity(len(v),format='csr')-h.multiply(1/np.maximum(degree,1)[:,None])
    core=L[:,idx].tocsr()
    H=core.T@core+identity(len(idx))*w
    v=v.copy()
    v[idx]-=spsolve(H.tocsc(),core.T@(L@v))
    return v
def ring(v,r,thetas):
    p=v[r][:,[0,2]]
    c=(p.min(0)+p.max(0))/2
    t=np.arctan2((p-c)[:,1],(p-c)[:,0])
    rad=np.interp(thetas,t,np.linalg.norm(p-c,axis=1),period=2*np.pi)
    return c+np.c_[np.cos(thetas),np.sin(thetas)]*gaussian_filter1d(rad,2,mode='wrap')[:,None]

def soften(v,sf,kind):
    # 仅在颈根转折处平滑法向，保留锁骨、喉部和下颌。
    x,y,z=v.T
    if kind=='K0':
        weight=ease((y-1557)/23)*ease((1609-y)/23)*ease((-z-24)/32)*ease((89-abs(x))/43)
    else:
        weight=ease((y-1555)/21)*ease((1615-y)/26)*ease((abs(x)-38)/33)*ease((147-abs(x))/38)
    i=np.flatnonzero(weight>0)
    e=edge_table(sf)
    e=e[np.isin(e[:,0],i)]
    p=v.copy()
    for n in range(7):
        d=p[e[:,1]]-p[e[:,0]]
        w=1/np.maximum(np.linalg.norm(d,axis=1),.5)
        matrix=csr_matrix((w,e.T),shape=(len(v),len(v)))[i]
        t=matrix@p/matrix.sum(1).A-p[i]
        N=normal(p,sf)[i]
        step=(t*N).sum(1)[:,None]*N
        p[i]+=(.48*step+.05*t)*weight[i,None]
    return p,weight>0

def lower():
    v,f=body('K0')
    base,r1=rims(v,f,1592,True)
    ref,faces=head('C');ref[:,2]-=18
    top,r2=rims(ref,faces,1619,False)
    bodyids=np.unique(base);hids=np.unique(top)
    mb=np.full(len(v),-1,int);mb[bodyids]=np.arange(len(bodyids))
    mh=np.full(len(ref),-1,int);mh[hids]=np.arange(len(hids))+len(bodyids)
    assert np.all(mh[ref[:,1]>=1625]>=0)
    a=mb[r1];b=mh[r2[::-1]]
    # 先用 C 定义拓扑。三组共用桥接三角面，所有头部面与眼口组件沿用原索引。
    bottom=v[bodyids]
    ang=np.arctan2(v[r1,2]+6,v[r1,0])
    direction=np.sign(np.diff(np.unwrap(ang)).sum())
    def gen(rel):
        chain=np.vstack((bottom,rel[hids]))
        loops=[a]
        for k,count in enumerate([86,92,98,103,111,119],1):
            t=k/7
            theta=np.arange(count)/count*2*np.pi*direction+np.pi/count*(k%2)
            xz=ring(chain,a,theta)*(1-t)+ring(chain,b,theta)*t
            y=chain[a,1].mean()*(1-t)+chain[b,1].mean()*t
            loops.append(len(chain)+np.arange(count))
            chain=np.vstack((chain,np.c_[xz[:,0],np.full(count,y),xz[:,1]]))
        loops.append(b)
        return chain,loops
    chain,loops=gen(ref)
    mesh=np.vstack([mb[base],mh[top]]+[zipper(chain,a,b) for a,b in zip(loops,loops[1:])])
    keep=np.zeros(len(mesh),bool)
    keep[:]=True
    skin=load(SRC/'data/groups.npz')['skin']
    mask=np.isin(np.load(SRC/'data/head-to-body.npy'),skin)
    keep[len(base):len(base)+len(top)]=mask[top].all(1)
    sf=mesh[keep]
    assert len(boundary(sf))==0
    assert np.allclose(normal(chain,sf)[loops[3],0]*chain[loops[3],0]>=-5,True)
    def build(tag):
        hv,hf=head(tag);hv[:,2]-=18
        v,loops=gen(hv)
        z=v[:,1];free=(z>1580)&(z<1628)
        fix=hv[:,1]>=1628
        assert (mh[fix]>=0).all()
        # 桥接边界先做带限均匀化，然后松弛法向曲率。
        v=fair(v,sf,free,.063)
        v=fair(v,sf,free,.032)
        return v,mesh,sf,mh,free,fix,hv,hf
    return build

def matching():
    source,f=body('K2')
    groups=load(SRC/'data/groups.npz')
    sf=f[np.all(np.isin(f,groups['skin']),axis=1)]
    m=np.load(SRC/'data/head-to-body.npy')
    def build(tag):
        h,hf=head(tag);h[:,2]+=14.5
        v=source.copy()
        # 共用四边面。由原头颈内侧到肩部作 C2 混合，颏底上方严格等于原头。
        y=h[:,1]
        boundaryids=np.unique(boundary(hf))
        rim=boundaryids[y[boundaryids]<1630]
        ramp=ease((y-1554)/74)
        d=cKDTree(h[rim]).query(h)[0]
        ramp*=ease(d/32)
        protect=y>=1628
        ramp[protect]=1
        v[m]+=(h-v[m])*ramp[:,None]
        v[m[protect]]=h[protect]
        transition=np.zeros(len(v),bool);transition[m]=(ramp>0)&(ramp<1)
        return v,f,sf,m,transition,protect,h,hf
    return build

def make():
    summary={}
    for bodykind,builder in [('K2',matching),('K0',lower)]:
        fuse=builder()
        for tag in 'AC':
            key=bodykind+'-'+tag
            v,f,sf,m,region,lock,h,hf=fuse(tag)
            v,extra=soften(v,sf,bodykind)
            region|=extra
            assert np.all(m[lock]>=0)
            assert np.max(abs(v[m[lock]]-h[lock]))<1e-8
            assert abs(v[:,1].max()-1850)<.001
            z=np.float32(v/1000)
            cut,ff,cc=hems(z,sf)
            shorts=cut(z+normal(z,sf)*.0046)
            record=dict(v=z,f=np.int32(f),skin_f=np.int32(sf),head=np.float32(h/1000),head_f=np.int32(hf),mapping=m,transition=region,protected=lock,shorts=shorts,shorts_f=ff,shorts_rgb=np.float32(cc))
            np.savez_compressed('data/'+key+'.npz',**record)
            raw=load(SRC/'head'/f'{tag}.npz')['v']*1000
            summary[key]=dict(verts=len(v),triangles=len(f),skin=len(sf),protected=int(sum(lock)),transition=int(region.sum()),height_mm=np.ptp(v[:,1]),shift_mm=np.median(h-raw,axis=0),max_protected_delta_mm=np.abs(v[m[lock]]-h[lock]).max())
            print(key,summary[key],flush=True)
    save("checks/assembly.json",summary)
if __name__=='__main__':make()

