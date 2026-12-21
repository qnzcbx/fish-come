"""只读官方 GLB，统一使用 G1 观察页的焊接索引和毫米坐标。"""
import json,sys,zipfile
from pathlib import Path
import numpy as np
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from audit_f import Glb
src=root/'views/g1'
out=root/'views/gr'
out.mkdir(exist_ok=True)
b=Glb(src/'G1-185-Official.glb')
meta=json.loads((src/'G1.json').read_text('utf8'))
poses=np.fromfile(src/'G1.bin','<f4').reshape(10,-1,3)
p=poses[0].astype(float)*1000
faces=np.fromfile(src/'faces.bin','<u4').reshape(-1,3)
im=np.fromfile(src/'G1.uv.bin','<u2')
inv=np.unique(im,return_index=True)[1]
meshes=b.doc['meshes']
prims=[x['primitives'][0] for x in meshes]
def points(i):return b.read(prims[i]['attributes']['POSITION']).astype(float)*1000
basis=points(0)[inv]
if __name__=='__main__':
 print('head', [k for k in meta['names'] if 'Eye' in k][:9],meta['poses']['study']['j']['head'])
 for i,mesh in enumerate(meshes):
  t=prims[i];v=points(i)
  print(i,len(v),len(t.get('targets',[])),np.round(v.min(0),2),np.round(v.max(0),2),list(mesh))
  if i==0:
   print(mesh.get('extras',{}).get('targetNames'));print(t['targets'][0],b.doc['accessors'][t['targets'][0]['POSITION']].keys())
  if i in [1,2]:
   a=v-(v.min(0)+v.max(0))*.5
   print('R',np.percentile(np.linalg.norm(a,axis=1),[0,10,50,90,100]))
 print('xyz',p.min(0),p.max(0))
 for k in ['Fit','Groom']:
  with zipfile.ZipFile(src/('G1-185-'+k+'.humanoit')) as z:
   d=json.loads(z.read('project.json'));print(k,d['name'],d['look'].get('hair'),str(d['head'])[:354])
 print('最大修形',np.abs(p-basis).max())

names=meshes[0]['extras']['targetNames']
def delta(name,i=0):
 a=b.read(prims[i]['targets'][names.index(name)]['POSITION']).astype(float)*1000
 return a[inv] if i==0 else a
def both(field):return delta(field+'Left')+delta(field+'Right')
