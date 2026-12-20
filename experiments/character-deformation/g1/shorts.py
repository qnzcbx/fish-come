"""展示层运动短裤。沿身体三角面裁剪出连续的腰头与双腿下摆，保留对应顶点和重心坐标。"""
import json
from pathlib import Path
import numpy as np
from scipy.sparse import coo_matrix,diags
out=Path(__file__).resolve().parents[1]/'views/g1'
def normals(points,f):
    p=points[f];n=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
    a=np.zeros_like(points)
    for k in f.T:np.add.at(a,k,n)
    return a/np.maximum(1e-9,np.linalg.norm(a,axis=1)[:,None])
def intervals(xyz):
    x,y,z=xyz.T;x=abs(x)
    top=1.068+.014*np.clip((x-.03)/.116,0,1)-.066*z
    hem=.798+.114*x
    return np.array([top-y,y-hem]).T
def make(key):
    poses=np.fromfile(out/(key+'.bin'),'<f4').reshape(-1,54412,3).astype(float)
    f=np.fromfile(out/'faces.bin','<u4').reshape(-1,3).astype(int)
    base=poses[0];val=intervals(base)
    x,y,z=base.T
    # 几何裁片直接取自母版。公共边的同一裁点只建立一次。
    region=(abs(x)<.225)&(y>.747)&(y<1.127)
    ids=[];weights=[];keys={};tri=[]
    def node(a,b,t):
        if b<a:a,b,t=b,a,1-t
        mark=(a,b,round(t,6))
        if mark not in keys:
            keys[mark]=len(ids);ids.append((a,b));weights.append((1-t,t))
        return keys[mark]
    bands=np.array([0,.0015,.003,.006,.009,.010,.012,.026,.028,.03,.032,.035])
    for face in f[region[f].all(axis=1)]:
        axis=int(np.argmin(val[face].mean(0)))
        v=val[face,axis]
        if v.max()<=0:continue
        levels=[0]+list(bands[(bands>max(0.,v.min()))&(bands<v.max())])+[1.]
        for low,high in zip(levels,levels[1:]):
            polygon=[]
            for i in range(3):
                j=(i+1)%3
                if low<=v[i]<high:polygon.append(node(face[i],face[i],0.))
                for boundary in ((low,high) if v[j]>v[i] else (high,low)):
                    if min(v[i],v[j])<boundary<max(v[i],v[j]):
                        polygon.append(node(face[i],face[j],(boundary-v[i])/(v[j]-v[i])))
            for j in range(2,len(polygon)):tri.append([polygon[0],polygon[j-1],polygon[j]])
    face=np.array(tri,np.int32);ids=np.array(ids);weights=np.array(weights)
    d=np.sum(val[ids]*weights[:,:,None],axis=1)
    top,hem=d.T
    rest=(base[ids]*weights[:,:,None]).sum(axis=1)
    x,y,z=rest.T
    def bell(v,r):return np.exp(-(v/r)**2)
    # 腰带、压线与防卷边。叠合处略厚，裤身只有很浅的张力起伏。
    edge=(.00098*bell(top-.003,.003)+.00083*bell(top-.028,.0022)
          +.00072*bell(hem-.002,.0024)+.00054*bell(hem-.010,.0019))
    color=np.tile([.061,.065,.078],(len(ids),1))
    color[top<.031]*=.68
    color[hem<.01]*=.84
    color[abs(top-.028)<.00075]*=1.48
    color[abs(hem-.010)<.00075]*=1.38
    color[abs(hem-.006)<.00075]*=1.17
    color*=1-.135*(np.abs(z-.025)<.008)[:,None]
    # 少量柔化后在臀沟和前片保留布面余量，避免裤子复制细小的身体沟壑。
    u=f.ravel();v=np.roll(f,1,axis=1).ravel()
    link=coo_matrix((np.ones(len(u)),(u,v)),shape=(len(base),len(base))).tocsr()
    link=diags(1/link.sum(axis=1).A1)@link
    allpos=[];gap=[]
    for i,p in enumerate(poses):
        n=normals(p,f)
        q=p.copy()
        for _ in range(7):q+=.48*(link@q-q)
        padding=np.maximum(((q-p)*n).sum(axis=1),0)
        smooth=.16+.78*bell(abs(base[:,0]),.077)*bell(base[:,1]-.928,.078)
        raw=(p[ids]*weights[:,:,None]).sum(axis=1)
        axes=(n[ids]*weights[:,:,None]).sum(axis=1)
        axes/=np.maximum(1e-6,np.linalg.norm(axes,axis=1)[:,None])
        extra=np.sum((padding*smooth)[ids]*weights,axis=1)
        wave=.00048*np.sin((hem+.035*abs(x)+.012*np.cos(17*x))*178)*bell(hem-.04,.022)
        if i==7:
            wave+=.0013*np.sin((y-.21*abs(x))*143)*bell(y-.966,.052)*np.clip(z/.073,0,1)
        thickness=.00205+edge+extra+wave
        thickness*=1-.71*bell(x,.016)*bell(y-.84,.06)
        shell=raw+thickness[:,None]*axes
        gap.append([round(float(thickness.min()*1000),3),round(float(thickness.max()*1000),3)])
        allpos.append(shell)
    # 双面折进腰口和裤脚，剖面有连续厚度。
    edges=np.stack([face.ravel(),np.roll(face,-1,axis=1).ravel()],axis=1)
    _,e,count=np.unique(np.sort(edges,axis=1),axis=0,return_counts=True,return_index=True)
    border=edges[e[count==1]]
    unique=np.unique(border)
    assert np.max(np.min(d[unique],axis=1))<.00001
    extra={i:len(ids)+j for j,i in enumerate(unique)}
    rim=[]
    for a,b in border:rim.extend([[b,a,extra[a]],[b,extra[a],extra[b]]])
    for i,p in enumerate(allpos):
        inner=(poses[i][ids[unique]]*weights[unique,:,None]).sum(axis=1)
        allpos[i]=np.vstack((p,inner+.07*(p[unique]-inner)))
    ids=np.vstack([ids,ids[unique]]);weights=np.vstack([weights,weights[unique]])
    face=np.vstack((face,rim)).astype('<u4')
    color=np.vstack([color,color[unique]*.68]).astype('<f4')
    allpos=np.array(allpos,'<f4')
    with (out/(key+'.kit.bin')).open('wb') as fp:
        np.array([len(ids),len(face)],'<u4').tofile(fp)
        face.tofile(fp);color.tofile(fp);allpos.tofile(fp)
    if key=='G1':
        np.savez(out/'wrap.npz',ids=ids,weights=weights,face=face,color=color,pos=allpos)
        (out/'garment.json').write_text(json.dumps(dict(vertices=len(ids),faces=len(face),rim=len(border),clearance_mm=gap),indent=2))
    print(key,len(ids),len(face),len(border),gap[7])
if __name__=='__main__':
    for k in ('F','G1','Trial'):make(k)
