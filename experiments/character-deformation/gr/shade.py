"""Blender 后台。沿几何法线半球投射局部遮挡，眼睑、鼻翼和耳窝排除无穷远背面。"""
import bpy,json,math
from pathlib import Path
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector
assert bpy.app.background
root=Path(__file__).resolve().parents[1]
out=root/'views/gr'
src=root/'views/g1'
ix=np.fromfile(out/'index.bin','<u4')
v=np.fromfile(src/'G1.bin','<f4').reshape(10,-1,3)[0]
v[ix]+=np.fromfile(out/'moves.bin','<f4').reshape(-1,len(ix),3)[0]
f=np.fromfile(src/'faces.bin','<u4').reshape(-1,3)
tree=BVHTree.FromPolygons(v.tolist(),f.tolist(),all_triangles=True)
def unit(v):return v/np.maximum(1e-9,np.linalg.norm(v,axis=1,keepdims=True))
n=unit(np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]))
n=unit(np.stack([np.bincount(f.ravel(),np.repeat(c,3),minlength=len(v)) for c in n.T],1))
a=np.zeros(len(v))
N=42
t=(np.arange(N)+.5)/N
xx=np.sqrt(t)*np.cos(t*N*2.39996);yy=np.sqrt(t)*np.sin(t*N*2.39996);zz=np.sqrt(1-t)
directions=list(zip(xx.tolist(),yy.tolist(),zz.tolist()))
for i in ix:
    root0=Vector(v[i]);normal=Vector(n[i])
    if not normal.length:continue
    origin=root0+normal*.00014
    right=normal.orthogonal().normalized();up=normal.cross(right)
    acc=0.
    for x,y,z in directions:
        d=tree.ray_cast(origin,right*x+up*y+normal*z,.035)[3]
        if d is not None:acc+=(1-d/.035)**1.6
    a[i]=acc/N
u=f.ravel();b=np.roll(f,-1,axis=1).ravel()
for _ in range(2):a=.56*a+.44*np.bincount(u,weights=a[b])/np.maximum(1,np.bincount(u))
a.astype('<f4').tofile(out/'occlusion.bin')
print('头部遮挡',np.percentile(a[ix],[0,25,50,75,95,100]))
