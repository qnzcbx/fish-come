"""基于原生姿态进一步处理腋窝的软组织挤压，并逆映射为可编辑的相对形态键。"""
from pathlib import Path
import json
import numpy as np
out=Path(__file__).resolve().parents[1]/'views/g1'
def ramp(x,a,b):
    t=np.clip((x-a)/(b-a),0.,1.)
    return t*t*(3-2*t)
def refine():
    meta=json.loads((out/'G1.json').read_text())
    rest=np.fromfile(out/'G1.tmp','<f4').reshape(-1,3)
    q=np.fromfile(out/'G1.bin','<f4').reshape(-1,len(rest),3)
    ids=np.fromfile(out/'jointIds.tmp','<u2')
    offsets=np.fromfile(out/'offsets.tmp','<u4')
    weights=np.fromfile(out/'weights.tmp','<f4')
    from scipy.sparse import coo_matrix,diags
    f=np.fromfile(out/'faces.bin','<u4').reshape(-1,3)
    u=f.ravel();v=np.roll(f,-1,axis=1).ravel()
    link=coo_matrix((np.ones(len(u)),(u,v)),shape=(len(rest),len(rest))).tocsr()
    link=diags(1/np.asarray(link.sum(axis=1)).ravel())@link
    corrections=np.zeros_like(q)
    source=np.abs(rest[:,0])
    for i,(pose,item) in enumerate(meta['poses'].items()):
        if pose in ('bind','reach'):continue
        d=np.zeros_like(rest)
        mask=np.zeros(len(rest))
        p=q[i]
        for sign,key in ((1,'_l'),(-1,'_r')):
            if sign<0 and pose=='lateral':continue
            shoulder=np.array(item['j']['upperarm'+key])
            ax=sign*p[:,0]
            y=p[:,1]-shoulder[1]; z=p[:,2]-shoulder[2]
            # 重排前后襞之间压到同一横坐标的点，不拉长袖口，也不移动肩关节。
            weight=ramp(ax,.115,.145)*ramp(ax,.222,.183)*ramp(y,-.247,-.187)*ramp(y,-.052,-.106)*ramp(abs(z),.137,.067)
            w=weight*ramp(source,.109,.146)*ramp(source,.32,.243)
            bound=abs(shoulder[0])-.022-.006*(z/.10)**2+.007*np.tanh((source-.19)/.043)
            across=np.clip((source-.19)*.122,-.011,.013)
            goal=bound+across
            push=(goal-ax)
            front=np.clip(.5+(source-.19)/.046,0,1)
            diff=(1-front)*np.minimum(0,push)+front*np.maximum(0,push)
            d[:,0]+=sign*w*(.53*push+.47*diff)
            mask+=ramp(source,.121,.17)*ramp(source,.27,.215)*ramp(y,-.244,-.174)*ramp(y,-.034,-.093)*ramp(abs(z),.12,.064)*ramp(ax,.07,.11)
            d[:,1]+=.007*w*np.exp(-((source-.192)/.039)**2)
            d[:,2]+=np.clip(z*12,-1,1)*w*.0014
        d*=.84
        for _ in range(12):
            v=p+d
            d+=.58*mask[:,None]*(link@v-v)
        matrices=np.asarray(item['m']).reshape(-1,3,4)
        active=np.where(np.any(d!=0,axis=1))[0]
        applied=np.add.reduceat(matrices[ids,:,:3]*weights[:,None,None],offsets[:-1],axis=0)
        corrections[i,active]=np.linalg.solve(applied[active],d[active,:,None])[:,:,0]
        q[i]+=d
        print(pose,len(active),round(float(1000*np.linalg.norm(d,axis=1).max()),1))
    q.tofile(out/'G1.bin')
    corrections.tofile(out/'folds.tmp')
if __name__=='__main__':refine()
