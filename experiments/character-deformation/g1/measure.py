"""同一拓扑，同一横截面定义。内部 Y 向上，长度米，报告厘米。"""
import numpy as np
import json
from scipy.spatial import ConvexHull
from pathlib import Path
out=Path(__file__).resolve().parents[1]/'views/g1'

def read(name):
    pos=np.fromfile(out/(name+'.tmp'),'<f4').reshape(-1,3).astype(float)
    a=json.loads((out/(name+'.landmarks.json')).read_text())['a']
    if name=='G1':
        for k in ('delta','hand'):pos+=np.fromfile(out/('G1.'+k+'.tmp'),'<f4').reshape(-1,3)
    return pos,{k:np.asarray(v) for k,v in a.items()}

def measure(p,j,f):
    floor=p[:,1].min()
    top=p[:,1].max()
    d={}
    def note(k,x):d[k]=round(float(x)*100,2)
    def dist(k,a,b):note(k,np.linalg.norm(j[a]-j[b]))
    def tape(o,n,hint,full=False):
        # 通过三角形的共享边追踪截环。只保留目标所在的环，避免把手臂计入胸围。
        n=n/np.linalg.norm(n)
        x=np.array([1,0,0]) if abs(n[0])<.91 else np.array([0,0,1])
        x=x-n*n.dot(x);x/=np.linalg.norm(x)
        z=np.cross(x,n)
        s=(p-o)@n
        hit=s[f]>=0
        t=f[(hit[:,0]!=hit[:,1])|(hit[:,0]!=hit[:,2])]
        if not len(t):raise ValueError(hint)
        edges=np.stack([t,np.roll(t,-1,axis=1)],axis=2)
        a,b=edges[(s[edges[:,:,0]]>=0)!=(s[edges[:,:,1]]>=0)].T
        u,v=np.minimum(a,b),np.maximum(a,b)
        unique,idx,rev=np.unique(u*len(p)+v,return_inverse=True,return_index=True)
        u,v=u[idx],v[idx]
        points=p[u]+(p[v]-p[u])*(s[u]/(s[u]-s[v]))[:,None]
        adj=[[] for i in points]
        for i,k in rev.reshape(-1,2):adj[i].append(k);adj[k].append(i)
        seen=set();loops=[]
        for i in range(len(adj)):
            if i in seen:continue
            stack=[i];q=[]
            while stack:
                l=stack.pop()
                if l in seen:continue
                q.append(l);seen.add(l);stack+=adj[l]
            if len(q)>6:loops.append(points[q])
        r=min(loops,key=lambda pts:np.linalg.norm(pts.mean(0)-o))
        flat=(r-o)@np.stack([x,z],axis=1)
        hull=ConvexHull(flat)
        if full:return hull.area,*np.ptp(flat,axis=0),r
        return hull.area
    y=np.array([0.,1,0])
    note("height",top-floor)
    note("footLength",np.ptp(p[(p[:,0]>0)&(p[:,1]<floor+.10),2]))
    note("headWidth",np.ptp(p[p[:,1]>top-.196,0]))
    note("headRef",top-j['neck_02'][1])
    d['heads']=round(float((top-floor)/(top-j['neck_02'][1])),2)
    for k,n in [('shoulder','upperarm'),('hips','thigh'),('elbow','lowerarm'),('knee','calf'),('wrist','hand'),('ankle','foot')]:
        note(k+'Y',j[n+'_l'][1]-floor)
        dist(k+'Span',n+'_l',n+'_r')
    for k,n,t in [('upper','upperarm','lowerarm'),('fore','lowerarm','hand'),('palm','hand','middle_01'),('femur','thigh','calf'),('shin','calf','foot')]:
        dist(k,n+'_l',t+'_l')
    for k,n,t,fs in [('biceps','upperarm','lowerarm',[.46,.50,.54,.58]),('forearm','lowerarm','hand',[.2,.25,.30,.35,.4]),('wrist','lowerarm','hand',[.94]),('thigh','thigh','calf',[.26,.29,.32]),('calf','calf','foot',[.22,.28,.3,.33,.36,.4,.43]),('ankle','calf','foot',[.88]),('knee','thigh','calf',[1])]:
        a=j[n+'_l'];v=j[t+'_l']-a
        note(k,max(tape(a+v*t,v,k) for t in fs))
    for k,ht in [('neck',(j['neck_02'][1]+j['neck_01'][1])*.5),('chest',floor+1.357),('waist',floor+1.15),('hip',floor+.951)]:
        size,width,depth,ring=tape(np.array([0,ht,0]),y,k,True)
        note(k,size);note(k+'W',width);note(k+'D',depth)
    def span(v):return np.linalg.norm(p[v[0]]-p[v[1]])
    note('acromial',span([46780,39161]))
    note('stylionToTip',span([25553,24306]))
    note('fingerSegment',sum(np.linalg.norm(j[f'middle_0{i}_l']-j[f'middle_0{i+1}_l']) for i in [1,2])+np.linalg.norm(p[24306]-j['middle_03_l']))
    note('neckHeight',np.linalg.norm(j['head']-j['neck_01']))
    for name,h,limit in [('Chest',1.357,.17),('Waist',1.15,.147),('Hip',.951,.17)]:
        ring=p[(np.abs(p[:,1]-floor-h)<=.012)&(abs(p[:,0])<limit)][:,[0,2]]
        note('legacy'+name,ConvexHull(ring).area)
    return d

if __name__=='__main__':
    f=np.fromfile(out/'faces.bin','<u4').reshape(-1,3)
    data={}
    for name in ('F','Base','G1'):
        p,j=read(name)
        data[name]=measure(p,j,f)
        info=json.loads((out/(name+'.json')).read_text())
        posed=np.fromfile(out/(name+'.bin'),'<f4').reshape(-1,len(p),3)
        for key in ('study','stand','elbow','deep','lateral','sit'):
            if key not in info['poses']:continue
            m=info['poses'][key]
            a=posed[m['i']]
            b={k:np.array(v) for k,v in m['j'].items()}
            if key=='study':
                height=b['upperarm_l'][1]
                shoulder=a[(a[:,1]>height-.058)&(a[:,1]<height+.059)]
                data[name]['shoulderOutline']=round(float(np.ptp(shoulder[:,0])*100),2)
                data[name]['outlineRatio']=round(data[name]['shoulderOutline']/data[name]['headWidth'],2)
                data[name]['projectedWaist']=round(float(np.ptp(a[(np.abs(a[:,1]-1.15)<.01)&(np.abs(a[:,0])<.19),0])*100),2)
            if key=='stand':
                data[name]['standingElbowY']=round(float(b['lowerarm_l'][1])*100,2)
                data[name]['standingWristY']=round(float(b['hand_l'][1])*100,2)
                data[name]['standingWristSpan']=round(float(np.linalg.norm(b['hand_l']-b['hand_r']))*100,2)
            def angle(u,v):
                return round(float(np.rad2deg(np.arccos(np.clip(np.dot(u,v)/np.linalg.norm(u)/np.linalg.norm(v),-1,1)))),2)
            if key in ('elbow','deep'):
                data[name][key+'Angle']=angle(b['lowerarm_r']-b['upperarm_r'],b['hand_r']-b['lowerarm_r'])
            if key=='lateral':data[name]['sideRaise']=angle(b['lowerarm_r']-b['upperarm_r'],[0,-1,0])
            if key in ('sit','stand'):data[name][key+'Knee']=angle(b['calf_l']-b['thigh_l'],b['foot_l']-b['calf_l'])
        print(name,{k:v for k,v in list(data[name].items())[43:]})
    (out/'dimensions.json').write_text(json.dumps(data,indent=2),'utf8')
