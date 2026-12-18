"""末实例销毁后检查 WebGL 对象和 Three.js 计数，先让渲染器独立完成一帧。"""

from visual import *

with sync_playwright() as pw:
    b = browser(pw, "xe")
    p = page(b)
    p.route(
        "**/r6-release.html",
        lambda r: r.fulfill(content_type="text/html", body="<html></html>"),
    )
    p.goto(url + "r6-release.html")
    data = p.evaluate("""async()=>{
 const T=await import("/scripts/r6/three.js")
 const {createInstance,cacheStats}=await import("/src/character-core/index.ts")
 const {balanced}=await import("/src/characters/angler/profile.ts")
 const r=new T.WebGLRenderer(),g=r.getContext(),scene=new T.Scene(),cam=new T.PerspectiveCamera(45,1,.01,10)
 const live={Texture:new Set(),Program:new Set(),Buffer:new Set()}
 for(let k in live)for(const op of ["create","delete"]){
  const f=g[op+k];g[op+k]=function(...args){let result=f.apply(this,args);if(op==="create")live[k].add(result);else live[k].delete(args[0]);return result}
 }
 const texSize=new WeakMap(),last=new Map()
 const bind=g.bindTexture
 g.bindTexture=function(k,t){last.set(k,t);return bind.call(this,k,t)}
 for(const key of ["texStorage2D","texStorage3D"]){
 const fn=g[key];g[key]=function(...args){const t=last.get(args[0]);if(t)texSize.set(t,args);return fn.apply(this,args)}
 }
 const stats=()=>({...r.info.memory,programs:r.info.programs.length,cache:cacheStats(),sizes:[...live.Texture].map(t=>texSize.get(t)),live:Object.fromEntries(Object.entries(live).map(([k,s])=>[k,s.size]))})
 cam.position.set(0,1,3);scene.add(new T.HemisphereLight())
 r.render(scene,cam)
 // 先画普通 PBR 立方体，隔离 Three 的全局光照查找纹理。
 const box=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial())
 scene.add(box);r.render(scene,cam);scene.remove(box);box.material.dispose();box.geometry.dispose()
 const baseline=stats(),cycles=[]
 for(let i=0;i<6;i++){
 const a=await createInstance(balanced)
 scene.add(a.root)
 a.setVisibility(true,true)
 a.setPose("reach")
 r.render(scene,cam)
 const loaded=stats()
 a.dispose()
 r.render(scene,cam)
 cycles.push({loaded,empty:stats()})
 }
 r.dispose()
 return {baseline,cycles,end:stats()}
}""")
    save(out / "lifecycle" / "release.json", data)
    print(data["baseline"], [c["empty"] for c in data["cycles"]], p.errors)
    assert not p.errors and all(c["empty"] == data["baseline"] for c in data["cycles"])
    b.close()
