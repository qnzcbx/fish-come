"""提取 Handcraft 的手指朝向与腕部增量。不导入替换手网格或外部骨架。"""
import json
import sys
import hashlib
from urllib.request import urlopen
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation as R
from audit_f import Glb

rev="af2c578e6489afe88bf5dcc092a5da5cac11be68"
out=Path(__file__).resolve().parent/"views/f/handcraft"
out.mkdir(parents=True,exist_ok=True)
files={
"LICENSE":"1E6715C67BB5CCF2E0E5D28ED8F1D2877AB07D1FE1CE365F55A698C211521E11",
"NOTICE":"E98394F31244016764173C52FD27867D884E6A22E7D11BFA92F4970137937484",
"library/catalog.json":"FDE4720FFF9B3DD937F0702EBABB0C2E6115A7C4B0E2B136FAFAC6FF898CF24A",
"library/bindings.json":"76C1328FF6C065ACFF273EF82DFEFE9A0359480A149B9202245B2E43BF5BF24F",
"library/hands.glb":"DEF547A76B6E7D81EA7B1F3398CC8DDCEBCC2723F71B480D3B2833252CD6893A",
"blender/Handcraft.blend":"50E33B211B0F1EEAF767447DA9ED2F462B4465E1285EDA53334EA445A3ADDD7E",
"blender/Interactions.blend":"73B6AC485CF90C96D636565CDF6A6EFA609EF4A8F1D3782E0FBB32F35362CF48"}
for path,digest in files.items():
    if path.endswith(".blend") and "--preview" not in sys.argv:continue
    f=out/Path(path).name
    if not f.exists():
        with urlopen("https://raw.githubusercontent.com/kevintngo/handcraft/"+rev+"/"+path,timeout=90) as r:
            data=r.read()
        if hashlib.sha256(data).hexdigest().upper()!=digest:raise ValueError(path)
        f.write_bytes(data)
    if hashlib.sha256(f.read_bytes()).hexdigest().upper()!=digest:raise ValueError(str(f))

glb=Glb(out/"hands.glb")
nodes=glb.doc["nodes"]
node={n["name"]:n for n in nodes}
animations={a["name"]:a for a in glb.doc["animations"]}
catalog=json.loads((out/"catalog.json").read_text("utf8"))
masks=json.loads((out/"bindings.json").read_text("utf8"))["masks"]
assert catalog["rate"]==60
select="Rest Rail RollGrip Handle Card Pinch Tap Swipe Stylus Line AdvanceLine FollowLine".split()
digits=["thumb","index","middle","ring","pinky"]
def basis(x,y):
    x=x/np.linalg.norm(x)
    z=np.cross(x,y)
    z=z/np.linalg.norm(z)
    return R.from_matrix(np.stack([x,np.cross(z,x),z],axis=1))

def track(name,n):
    a=animations[name]
    for c in a["channels"]:
        s=a["samplers"][c["sampler"]]
        t=glb.read(s["input"])[:,0]
        q=glb.read(s["output"])
        assert c["target"]["path"]=="rotation" and len(q)==n and np.max(abs(t*60-np.arange(n)))<.001
        yield nodes[c["target"]["node"]]["name"],R.from_quat(q)

def pose(name,side,n):
    suffix="_"+side
    tracks=dict(track(name+suffix,n))
    assert set(tracks)==set(masks[side])
    wrist=dict(track(name+suffix+"_wrist",n))["hand"+suffix]
    starts=[np.array(node[d+"_01"+suffix]["translation"]) for d in digits]
    radial=starts[1]-starts[4]
    palm=basis((starts[2]+starts[3])*.5,radial)
    y=palm.apply([0,1,0])
    res=[(palm.inv()*wrist*palm).as_quat()]
    for d in digits:
        rest=anim=R.identity()
        for j in range(1,4):
            key=d+"_0"+str(j)+suffix
            rest=rest*R.from_quat(node[key].get("rotation",[0,0,0,1]))
            anim=anim*tracks[key]
            if j!=3:axes=basis(rest.apply([1,0,0]),y)
            res.append((palm.inv()*anim*rest.inv()*axes).as_quat())
    return np.stack(res,axis=1)
# 保存源时间戳，完整保留 60Hz。每个四元数四个有符号 16 位分量，运行时恢复单位长度。
blocks=[]
info={"revision":rev,"rate":60,"source":"kevintngo/handcraft","license":"MIT, Copyright (c) 2026 Kevin Ngo","takes":{}}
start=0
for a in catalog["takes"]:
    if a["id"] not in select:continue
    k,n=a["id"],a["frames"]
    for s in ["l","r"]:
        b=pose(k,s,n)
        assert np.isfinite(b).all()
        info["takes"][k+"_"+s]=[start,n]
        blocks.append(np.rint(b*32767).astype("<i2").tobytes())
        start+=n
assert len(blocks)==len(select)*2
header=json.dumps(info,separators=(",",":")).encode()
header+=b' '*(len(header)%2)
(out/"motions.bin").write_bytes(len(header).to_bytes(4,'little')+header+b''.join(blocks))
print(len(blocks),"左右手片段",start,"源帧",(out/"motions.bin").stat().st_size,"字节")
