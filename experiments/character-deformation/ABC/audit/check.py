"""Blender 后台复核成品。默认检查四套，传 -- K0-A 等可以单独复测。"""
import bpy
import sys
import json
import numpy as np
from pathlib import Path
from mathutils.kdtree import KDTree

sys.path.insert(0,str(Path(__file__).resolve().parent))
from shape import HERE,ROOT,SOURCE,digest,inspect
from neck import meshcheck

assert bpy.app.background
ALL=[t+"-"+x for t in ("K0","K2") for x in "AC"]

def serial(x):
    if isinstance(x,np.ndarray):return x.tolist()
    if isinstance(x,np.generic):return x.item()
    raise TypeError(x)

def body(key,q):
    # 避开肩颈过渡，检验躯干四肢是否与对应的垂臂原件一致，不要求顶点顺序相同。
    file=SOURCE.parent/("k0/rest.npz" if key.startswith("K0") else "data/K2-rest.npz")
    with np.load(file) as old:
        x=old['v']
        if "native" in old:
            x=x[np.unique(old["native"],return_index=True)[1]]
    y=q['v'][np.unique(q['skin_f'])]
    x=x[x[:,1]<1.45]
    y=y[y[:,1]<1.45]
    def largest(a,b):
        tree=KDTree(len(b))
        for i,p in enumerate(b):tree.insert(p,i)
        tree.balance()
        d=np.fromiter((tree.find(p)[2] for p in a),dtype=float)*1000.
        return dict(n=len(a),max_mm=d.max(),rms_mm=np.sqrt((d*d).mean()),over_tolerance=int((d>.001).sum()))
    return dict(sha256=digest(file),source_to_product=largest(x,y),product_to_source=largest(y,x))

def check(key):
    assert key in ALL
    file=ROOT/"data"/(key+".npz")
    sha=digest(file)
    with np.load(file) as z:
        q={item:z[item] for item in ("v","f","skin_f","head","head_f","protected","mapping","transition","shorts","shorts_f")}
    assert q["f"].shape[1]==3 and q["f"].min()>=0 and q["f"].max()<len(q["v"])
    assert q["shorts_f"].min()>=0 and q["shorts_f"].max()<len(q["shorts"]) and np.isfinite(q["shorts"]).all()
    head,chin,top=inspect(q,key)
    mesh=meshcheck(q,chin,top)
    body_fit=body(key,q)
    neck=mesh["neck"]
    contours=neck["contours"]
    assert sha==digest(file),"成品在复核时发生改变"
    fail=[]
    review=[]
    if not mesh["connected"] or mesh["missing_from_product"] or neck["outside_main"]:
        fail.append("皮肤连通或面表")
    if mesh["components"]!=1 or mesh["boundary_total"] or mesh["overfull_total"] or mesh["inconsistent_total"] or mesh["signed_volume_mm3"]<=0:
        fail.append("整体皮肤拓扑或法向")
    if any(neck[k] for k in ("boundary","inconsistent","overfull","degenerate")):
        fail.append("颈部拓扑")
    if neck["bvh"]["pairs"]:fail.append("颈区交叠")
    if contours["failed"]:fail.append("颈部截环")
    if head["shift_only_residual"]["max_mm"]>.001 or head["rigid"]["max_mm"]>.001 or head["mapped_repeated"] or not head["original_faces_match"]:
        fail.append("头部映射")
    if head["missing_or_flipped"] or head["missing_above_1628"]:fail.append("保护区面或点变化")
    for group,r in head["groups"].items():
        if r["over_tolerance"] or r["omitted"]:
            (review if group=="above_chin" else fail).append("头部区域 "+group)
    if abs(mesh["height_mm"]-1850)>.05:review.append("身高偏差")
    if any(body_fit[k]["over_tolerance"] for k in ("source_to_product","product_to_source")):
        review.append("躯干四肢位置")
    if neck["angles"].get("over_45",0):review.append("颈部局部折角")
    if neck["transition"]["inward"]:review.append("过渡带朝内法向")
    if contours.get("kinks_over_20",0):review.append("轮廓转角")
    status=dict(id=key,blender=bpy.app.version_string,sha256=sha,mesh=mesh,head=head,body=body_fit,
                failures=fail,review=review)
    (HERE/(key+".json")).write_text(json.dumps(status,ensure_ascii=False,indent=2,allow_nan=False,default=serial),encoding="utf8")
    print(key,"height",round(mesh["height_mm"],4),"transition",neck["transition"],
          "pairs",neck["bvh"]["pairs"],"flags",fail,review,flush=True)
    return status

if __name__=="__main__":
    requested=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else ALL
    for key in requested:check(key)
