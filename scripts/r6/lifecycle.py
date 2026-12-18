"""双实例长测与共享缓存压力验证。测试页阻断开发热刷新，避免改文档触发重载。"""

from visual import *
import time

with sync_playwright() as pw:
    b = browser(pw, "xe")
    p = page(b)
    p.route_web_socket("**/*", lambda ws: None)
    p.goto(url + "character-preview.html")
    p.wait_for_function("!!window.preview")
    cdp = p.context.new_cdp_session(p)
    cdp.send("Page.setWebLifecycleState", {"state": "frozen"})
    time.sleep(1)
    cdp.send("Page.setWebLifecycleState", {"state": "active"})
    p.wait_for_timeout(500)
    stress = p.evaluate("""async()=>{
 const {scene,actors,cam,renderer:r,cacheStats,frame}=preview
 r.setAnimationLoop(null)
 const {createInstance}=await import("/src/character-core/index.ts")
 const [a,b]=actors
 const info=()=>({...r.info.memory,programs:r.info.programs.length,heap:performance.memory.usedJSHeapSize,frames:r.info.render.frame})
 const stats=[],start=info()
 const ctrl=new AbortController()
 const pending=createInstance({...a.profile,url:a.profile.url+'?abort'},ctrl.signal)
 ctrl.abort()
 const cancelled=await pending.then(()=>false,e=>e.name==="AbortError")
 if(!cancelled)throw Error("取消失败")
 const ctrl2=new AbortController(),joint={...a.profile,url:a.profile.url+"?concurrent"}
 const [one,two]=[createInstance(joint,ctrl2.signal),createInstance(joint)]
 ctrl2.abort()
 await one.catch(()=>{})
 const shared=await two;shared.dispose()
 const anchor=a.bones.HandR.quaternion.clone()
 const shape=JSON.stringify(a.meshes.map(m=>m.morphTargetInfluences))
 for(let i=0;i<54;i++){
 const actor=await createInstance(i%2?a.profile:b.profile)
 if(actor.bones.HandR===a.bones.HandR||actor.meshes[0].geometry!==(i%2?a:b).meshes[0].geometry)throw Error("克隆失效")
 scene.add(actor.root)
 actor.root.position.set(.25,0,-.5);actor.root.rotation.y=.3
 actor.setIKTarget("R",cam.position.clone().set(-.23,1.22,.31))
 actor.setHandPose("L","grasp")
 actor.setGaze(cam.position)
 actor.setOutfit(["training","clothed","clay"][i%3])
 actor.playAnimation("reach")
 actor.update(.5)
 if(actor.state.limbs.R.hand.distanceTo(actor.state.limbs.R.goal)>.0001)throw Error("接触偏移")
 actor.blendTo("abduct",.2);actor.update(.25)
 r.render(scene,cam)
 actor.dispose();actor.dispose()
 if(!anchor.equals(a.bones.HandR.quaternion)||shape!==JSON.stringify(a.meshes.map(m=>m.morphTargetInfluences)))throw Error("实例污染")
 if(i%6===5){r.render(scene,cam);stats.push(info())}
 }
 if(cacheStats().length!==2)throw Error("释放失败")
 const begin=performance.now()
 window.health=()=>({...info(),seconds:(performance.now()-begin)/1000,assets:cacheStats()})
 // 固定低帧率持续驱动，模拟程序从后台恢复和长帧。
 window.slow=setInterval(()=>frame(performance.now()),125)
 return {start,stats,cancelled,cache:cacheStats(),requests:performance.getEntriesByType('resource').filter(e=>e.name.includes('.glb')).map(e=>e.name)}
}""")
    path = out / "lifecycle" / ("quick.json" if "quick" in sys.argv else "run.json")
    stress["soak"] = []
    while True:
        state = p.evaluate("health()")
        stress["soak"].append(state)
        save(path, stress)
        if state["seconds"] >= (1 if "quick" in sys.argv else 600):
            break
        p.wait_for_timeout(1000 if "quick" in sys.argv else 15000)
    stress["end"] = p.evaluate(
        "async()=>{clearInterval(slow);preview.dispose();await Promise.resolve();return health()}"
    )
    assert not stress["end"]["assets"]
    p.reload()
    p.wait_for_function("!!window.preview")
    stress["remount"] = p.evaluate("preview.cacheStats()")
    stress["errors"] = p.errors
    save(path, stress)
    print(stress["end"], p.errors, flush=True)
    assert not p.errors
    b.close()
