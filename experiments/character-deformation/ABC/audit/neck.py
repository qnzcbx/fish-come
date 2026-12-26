"""对实际 skin_f 及整合三角面进行逐边检验。法线角为相邻朝外面法线的夹角。"""
import numpy as np
from mathutils.bvhtree import BVHTree
from shape import lengths,face_keys

def rings(v,f,chin):
    # 每毫米一层，逐三角面内插，在共享边编号上连环。除开肩顶和下颏。
    yall=v[:,1]
    lo,hi=yall[f].min(1),yall[f].max(1)
    rows=[]
    failed=[]
    for y in range(int(chin[1])-92, int(chin[1])-3):
        a=f[(lo<=y)&(hi>y)]
        b=a[:,[1,2,0]]
        m=(yall[a]>y)!=(yall[b]>y)
        u,w=a[m],b[m]
        k=np.minimum(u,w).astype('int64')*len(v)+np.maximum(u,w)
        pts=v[u]+(v[w]-v[u])*((y-yall[u])/(yall[w]-yall[u]))[:,None]
        point=dict(zip(k.tolist(),pts))
        adj={}
        for i,j in k.reshape(-1,2).tolist():
            adj.setdefault(i,[]).append(j)
            adj.setdefault(j,[]).append(i)
        candidates=[]
        closed=True
        while adj:
            start=next(iter(adj))
            j=start
            loop=[]
            while j in adj:
                loop.append(point[j])
                near=adj.pop(j)
                if start in near and len(loop)>2:
                    break
                j=next((q for q in near if q in adj),None)
            else:
                closed=False
            x=np.array(loop)
            if len(loop)>3 and x[:,0].min()<-15 and x[:,0].max()>15:
                candidates.append(x)
        if len(candidates)!=1 or not closed:
            failed.append(y)
        if not candidates:
            continue
        x=max(candidates,key=len)
        xmin,_,zmin=x.min(0)
        xmax,_,zmax=x.max(0)
        rows.append([y,xmax-xmin,zmax-zmin,lengths(x-np.roll(x,1,axis=0)).sum(),
                     xmin,xmax,zmin,zmax])
    s=np.array(rows)
    if len(s)<5:
        return dict(failed=failed,rows=rows)
    diff=np.diff(s[:,4:],axis=0)
    k,i=np.unravel_index(abs(diff).argmax(),diff.shape)
    kink=np.abs(np.diff(np.degrees(np.arctan(diff)),axis=0))
    a,b=np.unravel_index(kink.argmax(),kink.shape)
    labels=["right","left","rear","front"]
    return dict(failed=failed,rows=rows,min_circ_mm=float(s[:,3].min()),max_circ_mm=float(s[:,3].max()),
                step_mm=abs(diff[k,i]),step_y_mm=int(s[k,0]),step_axis=labels[i],
                kink_deg=kink[a,b],kink_y_mm=int(s[a+1,0]),kink_axis=labels[b],kinks_over_20=int((kink>20).sum()))

def bvh(v,f,neck):
    # 使用米制坐标创建 Blender BVH。相邻三角面共享顶点的边界接触不算自交。
    ids=np.where(neck)[0]
    tri=f[ids]
    if not len(tri):return dict(pairs=0,examples=[])
    vertices,local=np.unique(tri,return_inverse=True)
    tree=BVHTree.FromPolygons((v[vertices]*.001).tolist(),local.reshape(-1,3).tolist(),all_triangles=True)
    pairs=np.asarray(tree.overlap(tree),dtype=int).reshape(-1,2)
    pairs=pairs[pairs[:,0]<pairs[:,1]]
    pairs=ids[pairs[~(tri[pairs[:,0],:,None]==tri[pairs[:,1],None,:]).any((1,2))]]
    return dict(pairs=len(pairs),examples=[dict(face_ids=p,xyz_mm=v[f[p]].mean((0,1))) for p in pairs[:20]])

def meshcheck(q,chin,top):
    v=q["v"].astype(float)*1000
    f=q["skin_f"].astype(np.int64)
    assert np.isfinite(v).all() and f.shape[1]==3 and f.min()>=0 and f.max()<len(v)
    present=np.isin(face_keys(f,len(v)),face_keys(q["f"],len(v)))
    skin_ids=np.unique(f)
    low=v[skin_ids,1].min()
    high=v[skin_ids,1].max()
    mapped=np.zeros(len(v),bool)
    m=q["mapping"].ravel().astype(int)
    mapped[m[m>=0]]=True
    # 混接面含独立头索引和身体或新过渡带索引。
    count=mapped[f].sum(1)
    bridge=(count>0)&(count<3)
    p=v[f]
    center=p.mean(1)
    lo=chin[1]-120
    hi=chin[1]+2
    zone=(p[:,:,1].max(1)>lo)&(p[:,:,1].min(1)<hi)&(abs(center[:,0])<145)
    band=q["transition"][f].any(1)
    zone|=bridge | band
    # 检测实际混接带和颏下。包含与带边相交的完整三角形。
    cross=bvh(v,f,zone)
    normal=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
    doubled=lengths(normal)
    normal/=np.maximum(doubled[:,None],1e-15)
    triid=np.repeat(np.arange(len(f)),3)
    aa=f.ravel()
    bb=f[:,[1,2,0]].ravel()
    key=np.minimum(aa,bb)*len(v)+np.maximum(aa,bb)
    order=np.argsort(key)
    keys=key[order]
    ix=np.flatnonzero(np.r_[True,keys[1:]!=keys[:-1]])
    c=np.diff(np.r_[ix,len(keys)])
    ii=ix[c==2]
    l=order[ii]
    r=order[ii+1]
    a,b=triid[l],triid[r]
    angle=np.degrees(np.arccos(np.clip((normal[a]*normal[b]).sum(1),-1.,1.)))
    flip=aa[l]==aa[r]
    links=zone[a]|zone[b]
    seam=bridge[a]|bridge[b]
    belt=band[a]|band[b]
    def angles(mask):
        edge_angles=angle[mask]
        if not len(edge_angles):return dict(edges=0)
        h=np.flatnonzero(mask)
        x=h[np.argmax(edge_angles)]
        return dict(edges=len(edge_angles),p95_deg=np.percentile(edge_angles,95),max_deg=angle[x],
             over_30=int((edge_angles>30).sum()),over_45=int((edge_angles>45).sum()),
             over_70=int((edge_angles>70).sum()),max_edge_mm=lengths(v[aa[l[h]]]-v[bb[l[h]]]).max(),
             max_pair=[int(a[x]),int(b[x])],max_at_mm=(v[aa[l[x]]]+v[bb[l[x]]])/2)
    # 在完整共享边的三角面图上收缩连通分量，单点或单条裂边接触不能通过。
    parent=np.arange(len(f))
    while True:
        u,w=parent[a],parent[b]
        neq=u!=w
        if not neq.any():break
        np.minimum.at(parent,np.maximum(u[neq],w[neq]),np.minimum(u[neq],w[neq]))
        while not np.array_equal(parent,parent[parent]):
            parent=parent[parent]
    crown=parent[int(np.argmax(center[:,1]))]
    sole=parent[int(np.argmin(center[:,1]))]
    # 检查单条共享边附近是否有重复面、裂缝、翻面。
    boundary=(c==1)
    nonmanifold=(c>2)
    neck_edge=zone[triid[order[ix]]]
    border=order[ix[boundary&neck_edge]]
    # 正向体积核对法向统一朝外，独立按水平截环中心检查过渡带有无内翻。
    volume=np.einsum('ij,ij->',p[:,0],np.cross(p[:,1],p[:,2]))/6
    contour=rings(v,f,chin)
    rows=np.asarray(contour["rows"])
    out_dir=center[band].copy()
    out_dir[:,0]-=np.interp(out_dir[:,1],rows[:,0],(rows[:,4]+rows[:,5])*.5)
    out_dir[:,2]-=np.interp(out_dir[:,1],rows[:,0],(rows[:,6]+rows[:,7])*.5)
    out_dir[:,1]=0.
    dot=(out_dir*normal[band]).sum(1)/np.maximum(1.e-12,lengths(out_dir))
    transition=dict(vertices=int(q["transition"].sum()),triangles=int(band.sum()),
                    angles=angles(belt),min_outward_cosine=float(dot.min()),
                    inward=int((dot<=0).sum()),min_area_mm2=doubled[band].min()/2)
    return dict(height_mm=high-low,sole_y_mm=low,top_y_mm=high,head_crown_delta_mm=high-top[1],
        faces=len(f),skin_vertices=len(skin_ids),missing_from_product=int((~present).sum()),
        connected=bool(crown==sole),components=len(np.unique(parent)),signed_volume_mm3=volume,
        boundary_total=int(boundary.sum()),overfull_total=int(nonmanifold.sum()),inconsistent_total=int(flip.sum()),
        neck=dict(y_min_mm=lo,y_max_mm=hi,faces=int(zone.sum()),boundary=int((boundary&neck_edge).sum()),
            boundary_examples_mm=(v[aa[border[:5]]]+v[bb[border[:5]]])/2,
            overfull=int((nonmanifold&neck_edge).sum()),inconsistent=int((flip&links).sum()),
            degenerate=int(((doubled<1e-6)&zone).sum()),outside_main=int((zone & (parent!=crown)).sum()),
            bridge_faces=int(bridge.sum()),bridge_angles=angles(seam),angles=angles(links),
            transition=transition,bvh=cross,contours=contour))
