"""本机后台 Blender 接收 F 的当帧网格，返回相交三角对数和最深采样点。"""
import json
import sys
import base64
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np

def array(data,dtype="<f4"):
    return np.frombuffer(base64.b64decode(data),dtype).reshape(-1,3)

faces={}
pattern={}
arms=None
flank=None
for line in sys.stdin.buffer:
    if line.strip()==b"end":break
    meshes=json.loads(line)
    vertices={}
    report={}
    for name,item in meshes.items():
        vertices[name]=array(item["points"])
        if "rest" in item:pattern[name]=array(item["rest"])
        if "index" in item:faces[name]=array(item["index"],"<u4").tolist()
    if "rest" in meshes["Body"]:rest=array(meshes["Body"]["rest"])
    body=BVHTree.FromPolygons(vertices["Body"].tolist(),faces["Body"],all_triangles=True)
    # 双肘下垂时单独测胸墙和上臂内侧。排除腋褶连接环，避免把连续邻面误作自碰撞。
    if flank is None:
        f=np.asarray(faces["Body"])
        r=rest[f]*(1.85/rest[:,1].max())
        w=np.abs(r[:,:,0])
        band=(r[:,:,1].min(1)>1.18)&(r[:,:,1].max(1)<1.47)
        flank=[f[band & (w.max(1)<.181)].tolist(),f[band & (w.min(1)>.190)].tolist()]
    if not any(k.startswith("Table") for k in vertices):
        chest,upper=[BVHTree.FromPolygons(vertices["Body"].tolist(),ids,all_triangles=True) for ids in flank]
        if hits:=chest.overlap(upper):
            idx=[flank[1][b][0] for a,b in hits]
            pts=np.rint(rest[idx]*1000).astype(int)
            report["Arm-Trunk"]=[len(hits),0,pts.min(0).tolist(),pts.max(0).tolist()]
    # 桌面与衣料、表带、身体分别检查。两侧手臂交叉时另查左右臂之间的相交。
    tables={k:BVHTree.FromPolygons(v.tolist(),faces[k],all_triangles=True) for k,v in vertices.items() if k.startswith(("Table","Chair","Book","Pen"))}
    if tables:
        for k,table in tables.items():
            if hits:=table.overlap(body):report[k+"-Body"]=[len(hits)]
        if arms is None:
            arms=[[face for face in faces["Body"] if s*rest[face[0],0]>.26 and rest[face[0],1]>.85] for s in (1,-1)]
        left,right=[BVHTree.FromPolygons(vertices["Body"].tolist(),f,all_triangles=True) for f in arms]
        if hits:=left.overlap(right):report["Arms"]=[len(hits)]
        for key,v in vertices.items():
            if not key.startswith("Leaf"):continue
            leaf=BVHTree.FromPolygons(v.tolist(),faces[key],all_triangles=True)
            free=left if key.startswith("LeafLeft") else right
            if hits:=leaf.overlap(free):report[key]=[len(hits)]
    # 领座与衣身在领窝缝合，外翻领片应单独覆盖衣身。另检验两层之间的相交。
    shirt = BVHTree.FromPolygons(vertices["Shirt"].tolist(), faces["Shirt"], all_triangles=True)
    for name,points in vertices.items():
        if name=="Body" or name in tables or name.startswith("Leaf"):continue
        part=BVHTree.FromPolygons(points.tolist(),faces[name],all_triangles=True)
        if name=="ShirtCollar" and (cross:=part.overlap(shirt)):
            loc=np.rint(pattern[name][[faces[name][a][0] for a,b in cross]]*1000).astype(int)
            report["Collar-Shirt"]=[len(cross),0,loc.min(0).tolist(),loc.max(0).tolist()]
        for k,table in tables.items():
            if hits:=table.overlap(part):
                loc=np.rint(points[[faces[name][b][0] for _,b in hits]]*1000).astype(int)
                report[k+"-"+name]=[len(hits),0,loc.min(0).tolist(),loc.max(0).tolist()]
        if tables and name.startswith("Watch"):
            if hits:=part.overlap(right):report[name+"-Right"]=[len(hits)]
        hits=part.overlap(body)
        if not hits:continue
        inside=0
        for i in {i for a,b in hits for i in faces[name][a]}:
            p=Vector(points[i].tolist())
            h,n,t,d=body.find_nearest(p)
            if (p-h).dot(n)<0:inside=max(inside,d)
        # 只输出命中面所在部位的范围，方便区别腰口、肘部和手臂靠近躯干的情况。
        idx=[faces["Body"][b][0] for a,b in hits]
        xyz=np.round(rest[idx]*1000).astype(int)
        report[name]=[len(hits),round(inside*1000,2),xyz.min(0).tolist(),xyz.max(0).tolist()]
        if name in pattern:
            zone=np.array([pattern[name][faces[name][a][0]] for a,b in hits])
            report[name].extend([np.round(v*1000).astype(int).tolist() for v in [zone.min(0),zone.max(0)]])
            if name=="Shirt":
                actual=np.array([points[faces[name][a][0]] for a,b in hits])
                report[name].extend([np.round(v*1000).astype(int).tolist() for v in [actual.min(0),actual.max(0),actual.mean(0)]])
    print("FIT "+json.dumps(report,separators=(",",":")),flush=True)
