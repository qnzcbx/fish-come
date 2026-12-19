"""对夹持段逐帧测量指腹最近点在纸面法向两侧的分布。"""

import sys

sys.path.insert(0, "scripts/r7")
from session import *

dest = Path("artifacts/05-A-R7-AB-4/pinch")
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--disable-gpu", "--disable-webgl"])
    p = b.new_page()
    p.route(
        "**/cpu-test",
        lambda r: r.fulfill(body="<title>指腹检查</title>", content_type="text/html"),
    )
    p.goto(url + "cpu-test")
    for role in ["balanced", "tall"]:
        for mode in ["next", "prev"]:
            data = p.evaluate(
                """async ([role,id])=>{
     const {rehearsal}=await import('/src/lab/figure/session.ts'),{Assets}=await import('/src/startup/resources.ts'),T=await import('/node_modules/.vite/deps/three.js')
     const {a,setup,sample,dispose,releaseTime}=await rehearsal(new T.Scene(),{compileAsync:async()=>{}},role,id,false,new Assets())
     const mesh=a.meshes.find(m=>m.name==="Arms"),idx=mesh.geometry.attributes.skinIndex,sets=[[],[]]
     for(let i=0;i<idx.count;i++){
       const name=mesh.skeleton.bones[idx.getX(i)].name
       if(/^D[12].R$/.test(name))sets[Number(name[1])-1].push(i)
     }
     const p=new T.Vector3(),results=[]
     for(let i=68;i<=126;i++){
       const t=i/60
       sample(t)
       const {normal,corner}=setup.paper.contact
       const pads=sets.map(indices=>{
         let dist=Infinity,side=0
         for(const j of indices){
           mesh.getVertexPosition(j,p).applyMatrix4(mesh.matrixWorld).sub(corner)
           if(p.length()<dist){dist=p.length();side=normal.dot(p)}
         }
         return [dist*1000,side*1000]
       })
       results.push({t,pads,hold:t>=1.35&&t<=releaseTime})
     }
     dispose()
     return results
   }""",
                [role, mode],
            )
            save(dest / role / (mode + ".json"), data)
            held = [r["pads"] for r in data if r["hold"]]
            print(
                role,
                mode,
                len(held),
                [max(r[i][0] for r in held) for i in [0, 1]],
                max(r[0][1] for r in held),
                min(r[1][1] for r in held),
                flush=True,
            )
            assert all(
                a[1] < -0.12 and b[1] > 0.12 and max(a[0], b[0]) < 2 for a, b in held
            )
    b.close()
