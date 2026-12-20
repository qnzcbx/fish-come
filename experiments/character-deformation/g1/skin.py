"""从原 GLB 取样，不改原图。用同一顶点对应关系给工作台和观察页上色。
沿手背伸肌腱与末节骨局部坐标塑形。甲板沿原有同一表面变形。
"""
import io,json,struct
import numpy as np
from PIL import Image
from audit import Glb,out
from shorts import normals

def ramp(v,a,b):
    t=np.clip((v-a)/(b-a),0.,1.)
    return t*t*(3-2*t)
def bell(x,w):return np.exp(-(x/w)**2)
def unit(v):return v/np.linalg.norm(v)
def linear(c):
    v=np.clip(c/255.,0,1)
    return np.where(v<.04045,v/12.92,((v+.055)/1.055)**2.4)

def sample(name):
    manifest=json.loads((out/(name+'.surface.json')).read_text())
    file=out/manifest['source']
    glb=Glb(file)
    doc=glb.doc
    geom=doc['meshes'][0]['primitives'][0]['attributes']
    weld=np.fromfile(out/(name+'.uv.bin'),'<u2')
    _,idx=np.unique(weld,return_index=True)
    p=glb.read(geom['POSITION'])[idx].astype(float)*1000
    uv=glb.read(geom['TEXCOORD_0'])
    def texture(i):
        view=doc['bufferViews'][doc['images'][doc['textures'][i]['source']]['bufferView']]
        with file.open('rb') as fp:
            fp.seek(12)
            offset=28+struct.unpack('<I',fp.read(4))[0]
            fp.seek(offset+view['byteOffset'])
            src=np.asarray(Image.open(io.BytesIO(fp.read(view['byteLength']))))
        xy=uv*[src.shape[1],src.shape[0]]-.5
        lo=np.floor(xy).astype(int)
        samples=np.zeros((len(uv),3))
        for a,b in [(0,0),(0,1),(1,0),(1,1)]:
            ij=lo+[a,b]
            f=(1-abs(xy-ij)).prod(1)
            samples+=src[ij[:,1]%src.shape[0],ij[:,0]%src.shape[1],:3]*f[:,None]
        return np.stack([np.bincount(weld,weights=v)/np.bincount(weld) for v in samples.T],1)
    w=np.concatenate([glb.read(geom['WEIGHTS_'+str(i)]) for i in range(4)],axis=1)
    c=np.concatenate([glb.read(geom['JOINTS_'+str(i)]) for i in range(4)],axis=1)
    names=np.array([doc['nodes'][n]['name'] for n in doc['skins'][0]['joints']])
    dominant=names[c[np.arange(len(c)),w.argmax(1)]][idx]
    return p,texture(1),texture(0)[:,1],dominant

def fit(name):
    p,src,r,labels=sample(name)
    f=np.fromfile(out/'faces.bin','<u4').reshape(-1,3)
    n=normals(p,f)
    x,y,z=p.T
    meta=json.loads((out/(name+'.json')).read_text())
    j={k:np.array(v)*1000 for k,v in meta['poses']['bind']['j'].items()}
    delta=np.zeros_like(p)
    # 按头部关节定位耳廓，连续地消除 UV 本身的深红色差。恢复肤色的明暗由灯光负责。
    ear=ramp(abs(x),60,75)*ramp(y,1658,1686)*ramp(y,1772,1743)*ramp(abs(z),60,30)
    c=src*[1.014,1.053,1.139]+[.8,1,2]
    avg=np.array([212,168,149])
    c=c*.83+avg*.17
    c+=(avg+(src-[200,134,104])*[.23,.22,.22]-c)*ear[:,None]*.94
    # 官方色图及法线图在领口、腰部和腕部有成圈的深色分区。按人体位置连续衰减。
    skin=avg+np.column_stack((1.7*np.sin(x*.033+y*.021),1.2*np.sin(y*.036+z*.057),.95*np.cos(y*.024+x*.013)))
    skin+=bell(y-1450,135)[:,None]*[1.7,-.8,-1.5]
    outer=ramp(y,1605,1662)
    outer=np.maximum(outer,ramp(abs(x),451,496)*ramp(y,1114,1069))
    outer=np.maximum(outer,ramp(y,90,43))
    c=skin+(c-skin)*outer[:,None]
    c+=bell(abs(x)-102,10)[:,None]*bell(y-1385,8)[:,None]*ramp(z,63,97)[:,None]*[-38,-56,-41]
    # 膝、肘和手掌的过渡只使用结点和当前身形定位。
    report={}
    finger=np.zeros(len(p))
    for side in ('l','r'):
        q=lambda k:j[k+'_'+side]
        for k,d in [('calf',56),('lowerarm',45)]:
            c+=bell(np.linalg.norm(p-q(k),axis=1),d)[:,None]*[3.,-3.2,-3.8]
        wrist=q('hand')
        hand=(np.linalg.norm(p-wrist,axis=1)<245)&(np.abs(x)>404)&(y<wrist[1]+27)
        ids=np.flatnonzero(hand)
        s=p[ids];N=n[ids]
        back=unit(q('middle_01_mcp')-q('middle_01'))
        front=ramp(N@back,.26,-.71)
        c[ids]+=(front*ramp(wrist[1]-s[:,1],-22,27))[:,None]*[8,4,7]
        move=np.zeros(len(ids))
        for k in ['thumb','index','middle','ring','pinky']:
            a,b,h=[q(k+'_0'+str(i)) for i in range(1,4)]
            if k!='thumb':
                # 腕部至掌指关节的渐细伸肌腱及关节隆起。
                o=wrist+.35*(a-q('middle_01'))
                axis=unit(a-o)
                l=unit(np.cross(axis,back))
                t=(s-o)@axis/np.linalg.norm(a-o)
                band=bell((s-o)@l,3.4)*ramp(t,-.06,.28)*ramp(t,1.025,.83)*ramp(N@back,.1,.85)
                move+=.75*band
                c[ids]+=band[:,None]*[3.3,3.6,3.8]
            # 不改变节段长度。用局部表面位移加强指节，收窄中段，保留柔软的指腹。
            for i,(o,v) in enumerate([(a,b-a),(b,h-b),(h,h-b)]):
                if k=='thumb' and i==0:continue
                up=q(k+('_01_mcp' if i==0 else '_02_pip' if i==1 else '_02_dip'))-o if k!='thumb' else q('thumb_02_mcp' if i==1 else 'thumb_03_pip')-o
                longitudinal=unit(v)
                dorsal=unit(up-longitudinal*(longitudinal@up))
                offset=s-o
                D=offset@longitudinal
                dist=np.linalg.norm(offset-np.outer(D,longitudinal),axis=1)
                reach=14.9 if i==0 or k=='thumb' else 11.9 if i==1 else 10.6
                region=ramp(dist,reach+2.8,reach-1.5)
                top=ramp(N@dorsal,-.16,.84)
                base=bell(D,7.8 if i==0 else 4.5)*region
                crease=(bell(D+1.8,1.35)+.68*bell(D-1.5,1.1))*region
                move+=base*((.87 if i==0 else .49)*top+.11)-crease*(.16+.08*top)
                c[ids]+=base[:,None]*[4,-4.7,-3.8]-crease[:,None]*[8.,10.,9.]
                if i<2:
                    move-=.37*region*bell(D-.53*np.linalg.norm(v),.24*np.linalg.norm(v))*(1-.42*top)
            tips=np.flatnonzero(labels==k+'_03_'+side)
            plate=tips[r[tips]<128]
            assert len(plate)>19,(name,k,side,len(plate))
            tip=p[tips][np.linalg.norm(p[tips]-h,axis=1).argsort()[-6:]].mean(0)
            axis=unit(tip-h)
            normal=unit(n[plate].mean(0))
            lat=unit(np.cross(normal,axis))
            T=unit(np.cross(lat,normal))
            center=p[plate].mean(0)
            d=p[tips]-center
            u,v=d@lat,d@T
            along=(p[plate]-center)@T
            across=(p[plate]-center)@lat
            u=(u-np.mean([across.min(),across.max()]))/(np.ptp(across)*.5)
            t=(v-along.min())/np.ptp(along)
            distal=ramp((p[tips]-h)@axis,2,16)
            pad=ramp(n[tips]@normal,-.1,-.8)
            delta[tips]+=n[tips]*(distal*(.36*pad-.28*(1-pad)))[:,None]
            c[tips]+=distal[:,None]*[6.,-2.8,.8]
            # 原生粗糙度标出每一片指甲的真实边界，包括侧甲沟和甲根。
            mark=ramp(r[tips],138,107)
            free=ramp(t+.069*u*u,.848,.99)
            moon=ramp(t+.21*u*u,.23,.014)*(.8 if k=='thumb' else .39)
            platecolor=np.tile([222.,166.,156.],(len(tips),1))
            platecolor+=bell(u,.65)[:,None]*[5,6,6]
            platecolor+=moon[:,None]*[11,31,25]
            platecolor+=(np.array([243,224,208])-platecolor)*free[:,None]
            c[tips]+=(platecolor-c[tips])*mark[:,None]
            finger[tips]=mark
            relief=mark*(.19+.215*bell(u,.72)+.15*free)
            delta[tips]+=n[tips]*relief[:,None]
            report[k+'_'+side]=dict(vertices=len(plate),length=round(float(np.ptp(along)),2),width=round(float(np.ptp(across)),2),rim=round(float(relief.max()),3))
        delta[ids]+=N*np.clip(move,-.49,.98)[:,None]
    # 仅将手部位移做一次邻域混合，避免破坏甲缘。
    u=f.ravel();v=np.roll(f,-1,axis=1).ravel()
    smooth=np.stack([np.bincount(u,weights=a[v])/np.bincount(u) for a in delta.T],axis=1)
    delta+=.18*(smooth-delta)
    corrected=linear(c)
    np.column_stack((corrected,finger)).astype('<f4').tofile(out/(name+'.skin.bin'))
    if name!='G1':return
    print('十指',report)
    print('手部最大位移 mm',np.linalg.norm(delta,axis=1).max())
    # 在所有检查帧中用原生完整权重施加同一个相对形态键。
    poses=np.fromfile(out/'G1.bin','<f4').reshape(-1,len(p),3)
    ids=np.fromfile(out/'jointIds.tmp','<u2')
    offsets=np.fromfile(out/'offsets.tmp','<u4')
    weights=np.fromfile(out/'weights.tmp','<f4')
    hand=delta*.001
    for i,pose in enumerate(meta['poses'].values()):
        if not pose['m']:poses[i]+=hand
        else:
            transforms=np.array(pose['m']).reshape(-1,3,4)
            A=np.add.reduceat(transforms[ids,:,:3]*weights[:,None,None],offsets[:-1],axis=0)
            poses[i]+=np.einsum('ijk,ik->ij',A,hand)
    poses.tofile(out/'G1.bin')
    hand.astype('<f4').tofile(out/'G1.hand.tmp')
    stats={}
    for k,mask in [('ear',(abs(x)>76)&(y>1677)&(y<1744)&(abs(z)<34)),('neck',(abs(x)>38)&(y>1556)&(y<1594))]:
        stats[k]=dict(original=np.median(src[mask],0).round(1).tolist(),adjusted=np.median(c[mask],0).round(1).tolist())
    print(stats)
    (out/'skin.json').write_text(json.dumps(dict(samples=stats,nails=report,handMaxMm=float(np.linalg.norm(delta,axis=1).max())),indent=2))
if __name__=='__main__':
    fit('F')
    fit('G1')
