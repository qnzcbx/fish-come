"""直接按 07 原头复核颜色、材质之外的几何。所有运算按毫米进行。"""
import os
from pathlib import Path
import hashlib
import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
SOURCE = ROOT.parent / "K2" / "head"
CACHE = Path(os.environ.get("FISH_GNM_CACHE", ROOT.parents[2] / ".cache" / "gnm"))
with np.load(CACHE / "gnm_head.npz") as base:
    GROUPS = {k: bits.astype(bool) for k,bits in zip(base["vertex_group_names"],base["vertex_groups"])}
    TEMPLATE_F = base["triangles"]
SPARSE = np.loadtxt(CACHE / "src/gnm/shape/data/landmarks/head_sparse_68.txt")

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def lengths(x):
    return np.linalg.norm(x, axis=-1)

def fit(src,dst):
    # 只求正交旋转和平移，不拟合比例或镜像。
    a,b = src.mean(0),dst.mean(0)
    u,s,vt = np.linalg.svd((src-a).T @ (dst-b))
    u[:,-1] *= np.sign(np.linalg.det(u@vt))
    r = u@vt
    return r,b-a@r

def error(x):
    x=np.asarray(x)
    if not x.size:
        return dict(n=0,max_mm=None,rms_mm=None)
    return dict(n=len(x),max_mm=float(lengths(x).max()),rms_mm=float(np.sqrt((x*x).sum()/len(x))))

def dims(x, chin, top):
    # 颏区和颅顶取源网格上的同一对顶点。宽、深在原头坐标系内量测。
    skin = GROUPS["skin_exterior"] & (x[:,1]>=x[chin,1]-0.01)
    L = (x[SPARSE[:,::2].astype(int)] * SPARSE[:,1::2,None]).sum(1)
    return dict(head_height=x[top,1]-x[chin,1],ear_span=np.ptp(x[GROUPS["ears"],0]),
        head_depth=np.ptp(x[skin,2]),outer_canthus=lengths(L[36]-L[45]),
        inner_canthus=lengths(L[39]-L[42]),alar_width=lengths(L[31]-L[35]),
        mouth_width=lengths(L[48]-L[54]),nose_chin=lengths(L[30]-x[chin]))

def face_keys(f,n):
    # 把循环移位归一，保留翻面的差异。
    f = f.astype(np.int64)
    q = np.take_along_axis(f,(np.argmin(f,1)[:,None]+np.arange(3))%3,axis=1)
    return (q[:,0]*n+q[:,1])*n+q[:,2]

def inspect(q,key):
    source=SOURCE/(key[-1]+".npz")
    with np.load(source) as a:
        original=a["v"].astype(float)*1000
        original_f=a["f"]
    assert np.array_equal(original_f,TEMPLATE_F)
    world=q["v"].astype(float)*1000
    head=q["head"].astype(float)*1000
    mapping=q["mapping"].ravel().astype(int)
    protected=q["protected"].ravel().astype(bool)
    assert original.shape==head.shape and len(original)==len(mapping)==len(protected)
    assert np.isfinite(head).all() and mapping.min()>=-1 and mapping.max()<len(world)
    kept=mapping>=0
    idx=mapping[kept]
    r,t=fit(original,head)
    expected=original@r + t
    shift=np.median(head-original,axis=0)
    got=np.full_like(head,np.nan)
    got[kept]=world[idx]
    displacement=got-expected
    select=kept & protected
    assert select.any()
    top=int(original[:,1].argmax())
    chin=int(np.where(GROUPS["chin_region"],original[:,1],np.inf).argmin())
    skull=GROUPS["skin_exterior"] & (original[:,1]>=original[chin,1]-0.01)
    zones={k:GROUPS[k] for k in ["hockey_mask","ears","eyes","teeth","tongue"]}
    zones["above_chin"]=skull
    zones["sparse_68"]=np.isin(np.arange(len(original)),SPARSE[:,::2].astype(int))
    zones["protected"]=protected
    regions={k:dict(**error(displacement[m & kept]),omitted=int((m & ~kept).sum()),
                    over_tolerance=int((lengths(displacement[m & kept])>.001).sum())) for k,m in zones.items()}
    moved=kept & ~protected
    # 只对裁口之外的完整三角面要求逐面保留原顶点顺序。
    ff=mapping[original_f[protected[original_f].all(1)]]
    keys=face_keys(q["f"],len(world))
    found=np.isin(face_keys(ff,len(world)),keys)
    actual=(got-t) @ r.T
    d0=dims(original,chin,top)
    d1=dims(actual,chin,top)
    delta={k:d1[k]-d0[k] for k in d0}
    most=int(np.argmax(np.where(select,lengths(displacement),-1)))
    info=dict(source=source.name,sha256=digest(source),vertices=len(original),used=len(idx),
        trimmed=int((~kept).sum()),mapped_repeated=len(idx)-len(np.unique(idx)),
        original_faces_match=bool(np.array_equal(q["head_f"],original_f)),
        rotation=r,translation_mm=t,determinant=float(np.linalg.det(r)),
        shift_only_mm=shift,shift_only_residual=error(head-original-shift),
        missing_above_1628=int(((head[:,1]>=1628.001)&~protected).sum()),
        rigid=error(head-expected),protected_vs_head=error((got-head)[select]),
        protected_worst_id=most,groups=regions,blend=error(displacement[moved]),
        protected_faces=len(ff),missing_or_flipped=int((~found).sum()),
        top_id=top,chin_id=chin,source_mm=d0,product_mm=d1,difference_mm=delta,
        world_height_mm=got[top,1]-got[chin,1])
    return info,got[chin],got[top]
