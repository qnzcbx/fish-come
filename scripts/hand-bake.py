"""将两份 CC0 网格映射到以腕为原点的毫米空间。只在重做资产时运行。"""
import json, hashlib, subprocess, shutil
from urllib.request import urlopen
from pathlib import Path
import numpy as np

base=Path('.cache/hands')
base.mkdir(exist_ok=True,parents=True)
dest=Path('public/assets/hands')
dest.mkdir(exist_ok=True,parents=True)
url='https://raw.githubusercontent.com/makehumancommunity/makehuman/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/'
for name,src,digest in [
 ('mh-base.obj',url+'3dobjs/base.obj','8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c'),
 ('mh-default_weights.mhw',url+'rigs/default_weights.mhw','0f3641d651ae3d00ad6b4ccee43142edb109d3bd909d27d9e4139ef1beed8625'),
 ('mh-default.mhskel',url+'rigs/default.mhskel','99f179bce0aa850b45d4191a1d0d234c5851f881c057439470ded3bddf729a24'),
 ('fps.7z','https://opengameart.org/sites/default/files/fps%20arms.7z','31f6c7bd5caea8856c4aafca8461f38a3c8bfdd3d8f05c898e403b9475e54562')]:
    p=base/name
    if not p.exists():p.write_bytes(urlopen(src,timeout=60).read())
    if hashlib.sha256(p.read_bytes()).hexdigest()!=digest:raise ValueError(name)
subprocess.run(['tar','-xf',base/'fps.7z','-C',base,'FPS ARMS RIG 1.fbx','new_diff.png'],check=True)
subprocess.run(['node','scripts/hand-fbx.mjs'],check=True)
shutil.copyfile(base/'new_diff.png',dest/'study.png')
def read(n):return (base/n).read_text(encoding='utf8')
def norm(a):return a/np.linalg.norm(a)

# 对位置、指骨权重一起做 Catmull-Clark 细分。截口在衣袖下。
def split(v,f):
    face=v[f].mean(1)
    a,b=f.ravel(),np.roll(f,-1,axis=1).ravel()
    edges,e=np.unique(np.sort(np.stack((a,b),1),axis=1),axis=0,return_inverse=True)
    e=e.ravel()
    counts=np.bincount(e)[:,None]
    mid=v[edges].mean(1)
    add=np.zeros_like(mid)
    np.add.at(add,e,face.repeat(4,0))
    points=np.where(counts==2,(2*mid+add)/4,mid)
    n=np.bincount(a)[:,None]
    total=np.zeros_like(v)
    np.add.at(total,a,face.repeat(4,0)+2*mid[e])
    smooth=(total/n+(n-3)*v)/n
    border=edges[counts[:,0]==1].ravel()
    smooth[border]=v[border]
    e=e.reshape(-1,4)+len(v)
    fs=np.stack((f,e,(len(v)+len(edges)+np.arange(len(f)))[:,None].repeat(4,1),np.roll(e,1,axis=1)),axis=2)
    return np.vstack((smooth,points,face)),fs.reshape(-1,4)

digits=['thumb','index','middle','ring','pinky']
def source(oga):
    if oga:
        d=json.loads(read('oga.json'))
        v=np.array(d['p']).reshape(-1,3)*1000
        f=np.arange(len(v)).reshape(-1,3)
        uv=np.array(d['uv']).reshape(-1,2)
        keys=['forearmL','handL']+['palm_'+s+'L' for s in digits[1:]]+[('' if i==0 else 'f_')+s+'0'+str(j)+'L' for i,s in enumerate(digits) for j in range(1,4)]
        bones={k:np.array(x)*1000 for k,*x in d['bones']}
        idx=np.array(d['idx']).reshape(-1,4)
        weight=np.array(d['w']).reshape(-1,4)
        w=np.stack([(weight*(idx==list(bones).index(k))).sum(1) for k in keys],1)
    else:
        obj=read('mh-base.obj')
        v=np.array([l.split()[1:4] for l in obj.splitlines() if l.startswith('v ')],float)*100
        f=np.array([[int(i.split('/')[0])-1 for i in l.split()[1:]] for l in obj.split('g body')[1].split('g ')[0].splitlines() if l.startswith('f ')])
        uv=np.zeros((len(v),2))
        rig=json.loads(read('mh-default.mhskel'))
        weights=json.loads(read('mh-default_weights.mhw'))['weights']
        keys=['lowerarm01.L','wrist.L']+['metacarpal%d.L'%i for i in range(1,5)]+['finger%d-%d.L'%(i,j) for i in range(1,6)for j in range(1,4)]
        bones={k:v[rig['joints'][rig['bones'][k]['head']]].mean(0) for k in keys}
        w=np.zeros((len(v),len(keys)))
        for i,k in enumerate(keys+['lowerarm02.L']):
            for vertex,weight in weights[k]:w[vertex,i%len(keys)]+=weight
    joints=np.stack([bones[k] for k in keys])
    origin=joints[1].copy()
    x=norm(origin-joints[0])
    z=norm(np.cross(x,joints[18]-joints[9]))
    basis=np.array([x,np.cross(z,x),z]).T
    p=(v-origin)@basis
    joints=(joints-origin)@basis
    use=(w.sum(1)>.65)&(p[:,0]>-174)
    f=f[use[f].all(1)]
    take,idx=np.unique(f,return_inverse=True)
    f=idx.reshape(f.shape)
    data=np.column_stack((p,w,uv))[take]
    print(keys[0],len(f),len(take),'非零平均权重数',np.mean((data[:,3:-2]>0).sum(1)))
    if not oga:
        for _ in range(2):data,f=split(data,f)
        f=np.vstack((f[:,[0,1,2]],f[:,[2,3,0]]))
    return data,f,joints

def bake(oga):
    data,f,j=source(oga)
    p=data[:,:3]
    w=data[:,3:-2]
    x,y,z=p.T
    # 两种腕围在表带下收束到相同的椭圆，渐进接回手掌和前臂。
    def smooth(a):
        u=np.clip(a,0,1)
        return u*u*(3-2*u)
    k=smooth((-x+15)/38)*smooth((x+112)/49)
    yy=y
    zz=z+5
    r=np.maximum(.1,np.hypot(yy/28,zz/21))
    y[:]=yy*(1-k+k/r)
    z[:]=zz*(1-k+k/r)-5
    # 蒙皮链从肘向腕递进，表带范围刚性跟随最末扭转骨。
    hand=smooth((x+19)/32)
    w[:,0]=0
    w[:,1]+=np.maximum(0,1-w.sum(1))
    w*=hand[:,None]
    blend=np.clip((x+215)/50,0,3)
    twist=np.maximum(0,1-abs(blend[:,None]-np.arange(4)))*(1-hand[:,None])
    weights=np.column_stack((twist,w[:,1:]))
    ids=np.argsort(-weights,axis=1)[:,:4]
    weights=np.take_along_axis(weights,ids,axis=1)
    weights/=weights.sum(1)[:,None]
    # 掌心、指节、甲床、指尖和表带接触区分别着色。
    color=np.ones_like(p)
    if not oga:
        joint=np.linalg.norm(p[:,None,:]-j[6:],axis=2).min(1)
        blush=np.exp(-(joint/15)**2)
        light=smooth((-z-21)/17)*smooth(x/65)
        color=np.array([194,130,97])+blush[:,None]*[7,-5,-3]+light[:,None]*[14,12,12]
        color+=np.sin(p@[.09,.14,.16])[:,None]*[2,2,1]
        for i in range(5):
            a=j[8+i*3]
            axis=norm(a-j[7+i*3])
            local=p-a
            target=local[w[:,8+i*3]>.94]
            along=target@axis
            tip=target[along>along.max()-2].mean(0)
            axis=norm(tip)
            top=np.array([0,0,1]) if i else np.array([-.55,-.85,.35])
            side=norm(np.cross(top,axis))
            h=local@np.cross(axis,side)
            s=local@side
            t=local@axis/np.linalg.norm(tip)
            rim=((t-.68)/.29)**4+(s/(5 if i else 6.2))**4
            nail=smooth((1.25-rim)*2)*smooth((h-1)/2)*(w[:,8+i*3]>.65)
            color+=nail[:,None]*([26,28,33]+smooth((t-.83)/.09)[:,None]*[6,16,11])
        # 顺掌骨方向压出很浅的伸肌腱和骨节。横向褶线随指节的局部方向变化。
        dorsal=smooth((z+17)/13)
        for start in [8,11,14,17]:
            a=j[start]
            line=a[1]*(.39+x/150)+1.4*np.sin(x*.059+start)
            tendon=np.exp(-((y-line)/3.8)**2)*smooth((x-3)/28)*smooth((a[0]-x)/20)*dorsal
            z+=tendon*.54
            color+=tendon[:,None]*[3,2,1]
            knuckle=np.exp(-((x-a[0])/10)**2-((y-a[1])/7.8)**2)*dorsal
            z+=knuckle*1.15
            color+=knuckle[:,None]*[6,-4,-2]
            for n in [start,start+1,start+2]:
                axis=norm(j[n+1]-j[n]) if n==start else norm(j[n]-j[n-1])
                side=norm(np.cross([0,0,1],axis))
                top=np.cross(axis,side)
                q=p-j[n]
                d=q@axis
                s=q@side
                h=q@top
                t=d+.036*s*s+.36*np.sin(s*1.2+n)
                folds=np.exp(-(t/1.12)**2)+.48*np.exp(-((t+3)/.92)**2)+.36*np.exp(-((t-2.4)/.83)**2)
                region=folds*np.exp(-(s/6.6)**4)*(np.abs(h)<18)*smooth((np.abs(h)-2)/4)
                color-=region[:,None]*[18,20,16]
                z-=region*np.sign(h)*.28
        color*=1-.06*np.exp(-((x[:,None]+42)/12)**6)
        color/=255
        data[:,-2:]=np.column_stack((x+.32*z,y+.46*z))/28
    # 紧凑二进制文件，所有坐标和权重使用小端，头部另存关节位置。
    assert len(p)<65536
    header=json.dumps(dict(count=len(p),j=j[1:].round(4).tolist())).encode()
    header+=b' '*(-len(header)%4)
    with (dest/('study.bin' if oga else 'arm.bin')).open('wb') as out:
        out.write(len(header).to_bytes(4,'little'))
        out.write(header)
        for array,kind in [(p,'<f4'),(data[:,-2:],'<f4'),(ids,'u1'),(weights*65535+.5,'<u2'),(color.clip(0,1)*255+.5,'u1'),(np.zeros(len(p)),'u1'),(f,'<u2')]:
            out.write(array.astype(kind).tobytes())
    print(len(p),len(f),p.min(0),p.max(0))
for study in (True,False):bake(study)
