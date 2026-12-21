"""以正面平行射线检查睑缘，眼球前面的皮肤交点才计入可见边界。"""
import numpy as np
def edge_ring(v,f):
    a=v[f]
    use=(a[:,:,0].min(axis=1)<52)&(a[:,:,0].max(axis=1)>11)&(a[:,:,1].min(axis=1)<1744)&(a[:,:,1].max(axis=1)>1722)&(a[:,:,2].max(axis=1)>74)
    a=a[use]
    def sample(x):
        m=(a[:,:,0].max(1)>x)&(a[:,:,0].min(1)<=x)
        t=a[m];q=np.roll(t,-1,axis=1)
        hit=(t[:,:,0]<=x)!=(q[:,:,0]<=x)
        l=t[hit];r=q[hit]
        pts=(l+(r-l)*((x-l[:,0])/(r[:,0]-l[:,0]))[:,None]).reshape(-1,2,3)
        k=np.linspace(0,1,60)
        val=(pts[:,0,None,:]*(1-k[None,:,None])+pts[:,1,None,:]*k[None,:,None]).reshape(-1,3)
        xx,y,z=val.T
        rr=np.maximum(0,13.32**2-(x-33.45)**2-(y-1732.94)**2)
        visible=z>80.91+np.sqrt(rr)+.55*np.exp(-(np.arccos(np.sqrt(rr)/13.32)/.32)**2)
        mid=1731.67+.11*(x-32)
        low=val[visible&(y<mid)]
        high=val[visible&(y>=mid)]
        return (low[low[:,1].argmax(),1:] if len(low) else [0,0],high[high[:,1].argmin(),1:] if len(high) else [0,0])
    return sample
if __name__=='__main__':
    from model import rest,faces
    line=edge_ring(rest,faces)
    for x in np.arange(20.,47.5,.5):
        (y,z),(y2,z2)=line(x)
        print('%5.1f %6.3f %5.2f %6.3f'%(x,y-1700,z,y2-1700))
