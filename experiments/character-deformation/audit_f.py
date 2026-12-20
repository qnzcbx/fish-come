"""离线只读审计 GLB。结果仅含结构、计数与误差，不保存顶点、骨表或动作数据。"""
import json
import struct
import sys
from pathlib import Path
import numpy as np

HERE=Path(__file__).resolve().parent
OUT=HERE/"views/f"
class Glb:
    def __init__(self,path):
        self.path=Path(path)
        raw=self.path.read_bytes()
        magic,version,total,n,kind=struct.unpack_from("<4sIIII",raw)
        if magic!=b"glTF" or version!=2 or total!=len(raw) or kind!=0x4e4f534a:
            raise ValueError("非标准 GLB 2.0 文件")
        self.doc=json.loads(raw[20:20+n])
        self.bin=memoryview(raw)[28+n:]
        if len(self.doc["buffers"])!=1 or "uri" in self.doc["buffers"][0]:
            raise ValueError("只支持单一内嵌缓冲")
    def read(self,index):
        a=self.doc["accessors"][index]
        dtype=np.dtype({5126:"<f4",5125:"<u4",5123:"<u2",5121:"u1",5120:"i1",5122:"<i2"}[a["componentType"]])
        cols={"SCALAR":1,"VEC2":2,"VEC3":3,"VEC4":4,"MAT4":16}[a["type"]]
        def get(d,rows,c,t):
            v=self.doc["bufferViews"][d["bufferView"]]
            return np.ndarray((rows,c),t,self.bin,v.get("byteOffset",0)+d.get("byteOffset",0),
                (v.get("byteStride",t.itemsize*c),t.itemsize))
        result=get(a,a["count"],cols,dtype) if "bufferView" in a else np.zeros((a["count"],cols),dtype)
        if "sparse" in a:
            s=a["sparse"]
            ids=s["indices"]
            matches=get(ids,s["count"],1,np.dtype({5125:"<u4",5123:"<u2",5121:"u1"}[ids["componentType"]]))
            result=result.copy()
            result[matches[:,0]]=get(s["values"],s["count"],cols,dtype)
        if a.get("normalized"):
            result=np.maximum(-1,result.astype(float)/np.iinfo(dtype).max)
        return result
    def summary(self):
        d=self.doc
        meshes=d["meshes"]
        nodes=d["nodes"]
        skins=d.get("skins",[])
        groups=[]
        all_joints=set()
        active=set()
        masters={n["mesh"]:n for n in nodes if "mesh" in n}
        for idx,mesh in enumerate(meshes):
            node=masters[idx]
            for prim in mesh["primitives"]:
                a=prim["attributes"]
                xyz=self.read(a["POSITION"])
                n=len(xyz)
                tri=(self.read(prim["indices"])[:,0] if "indices" in prim else np.arange(n)).reshape(-1,3)
                # UV 岛和材质边界可能拆点，分别记录索引原状和按微米量化合点的结果。
                unique,remap=np.unique(np.rint(xyz.astype(float)*1e6).astype("i4"),axis=0,return_inverse=True)
                def edges(faces):
                    pairs=np.concatenate([faces[:,[0,1]],faces[:,[1,2]],faces[:,[2,0]]]).astype("i8")
                    pairs.sort(axis=1)
                    _,counts=np.unique(pairs[:,0]*n+pairs[:,1],return_counts=True)
                    return [int((counts==1).sum()),int((counts>2).sum())]
                keys=prim.get("targets",[])
                body={"name":node.get("name",mesh.get("name")),"vertices":n,"triangles":len(tri),
                    "duplicates_um":n-len(unique),"edges":edges(tri),"weldedEdges":edges(remap.reshape(-1)[tri]),
                    "attributes":list(a),"material":prim.get("material"),"morphs":len(keys),
                    "affected":[int(np.any(np.abs(self.read(k["POSITION"]))>1e-7,axis=1).sum()) if "POSITION" in k else 0 for k in keys],
                    "shapeNormals":sum("NORMAL" in k for k in keys),"shapeTangents":sum("TANGENT" in k for k in keys)}
                if "skin" in node:
                    skin=skins[node["skin"]]
                    ids=skin["joints"]
                    all_joints.update(ids)
                    sets=range(sum(k.startswith("JOINTS_") for k in a))
                    weights=np.hstack([self.read(a[f"WEIGHTS_{i}"]) for i in sets]).astype(float)
                    indices=np.hstack([self.read(a[f"JOINTS_{i}"]) for i in sets])
                    used=np.unique(indices[weights>0])
                    active.update(ids[j] for j in used)
                    drop=np.sort(weights,axis=1)[:,:-4].sum(axis=1)
                    freq=np.bincount((weights>0).sum(axis=1))
                    body.update(activeBones=len(used),influences={i:int(v) for i,v in enumerate(freq) if v},
                        maxWeightError=float(abs(weights.sum(axis=1)-1).max()),
                        over4=int((drop>1e-8).sum()),loss4mean=float(drop.mean()),loss4peak=float(drop.max()))
                groups.append(body)
        binds=[]
        for skin in skins:
            if "inverseBindMatrices" not in skin:continue
            matrices=self.read(skin["inverseBindMatrices"]).reshape(-1,4,4).transpose(0,2,1)
            binds.append(dict(count=len(matrices),nonFinite=int((~np.isfinite(matrices)).sum()),
              singular=int((abs(np.linalg.det(matrices))<1e-9).sum())))
        return {"bytes":self.path.stat().st_size,"generator":d["asset"].get("generator"),
            "vertices":sum(g["vertices"] for g in groups),"triangles":sum(g["triangles"] for g in groups),
            "joints":len(all_joints),"weightedBones":len(active),"inverseBind":binds,
            "materials":len(d.get("materials",[])),"images":len(d.get("images",[])),
            "animationChannels":[len(x["channels"]) for x in d.get("animations",[])],
            "extensions":d.get("extensionsUsed",[]),"groups":groups}

if __name__=="__main__":
    OUT.mkdir(exist_ok=True,parents=True)
    for arg in sys.argv[1:]:
        glb=Glb(arg)
        report=glb.summary()
        print(glb.path.name,{k:v for k,v in report.items() if k not in ["groups","inverseBind"]})
        (OUT/(glb.path.stem+"-audit.json")).write_text(json.dumps(report,ensure_ascii=False,indent=2),"utf8")

