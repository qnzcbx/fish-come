"""检查第一人称在不同俯仰角、偏航角和动作相位下剔除前后的实际像素。"""

from visual import out, save, url, page, sync_playwright, browser

with sync_playwright() as pw:
    b = browser(pw, "xe")
    p = page(b)
    p.route(
        "**/r6-culling.html",
        lambda r: r.fulfill(content_type="text/html", body="<html></html>"),
    )
    p.goto(url + "r6-culling.html")
    data = p.evaluate("""async()=>{
      const T=await import("/scripts/r6/three.js")
      const {balanced}=await import("/src/characters/angler/profile.ts")
      const {createInstance}=await import("/src/character-core/index.ts")
      const {firstPersonCulling}=await import("/src/character-core/frustum.ts")
      const {sampleAction}=await import("/src/characters/angler/actions.ts")
      const a=await createInstance(balanced), scene=new T.Scene(), r=new T.WebGLRenderer()
      r.setSize(640,360)
      scene.add(a.root,new T.HemisphereLight())
      a.setVisibility(true,true)
      a.root.position.set(2.47,-.61,-1.905)
      a.root.rotation.y=Math.PI
      const clip=firstPersonCulling(a.meshes), cam=new T.PerspectiveCamera(67,16/9,.009,20)
      const g=r.getContext(), rows=[]
      function frame(){
         r.render(scene,cam)
         const image=new Uint8Array(640*360*4)
         g.readPixels(0,0,640,360,g.RGBA,g.UNSIGNED_BYTE,image)
         return image
      }
      for(const pose of [0,1,2,5,7,9,16,23])for(const [yaw,pitch,t] of [[0,-.27,0],[0,-1.29,0],[.72,-1.05,1.2],[-.72,-1.05,3.7],[.32,-1.338,5.9]]){
         a.sample(sampleAction(pose,t),t)
         cam.position.copy(a.eye())
         cam.rotation.set(pitch,yaw,0,"YXZ")
         cam.updateMatrixWorld()
         clip()
         const x=frame(), before=r.info.render.calls
         clip(cam)
         const y=frame(), after=r.info.render.calls
         rows.push({pose,yaw,pitch,t,before,after,diff:x.reduce((n,v,i)=>n+(v!==y[i]),0)})
      }
      a.dispose();r.dispose()
      return rows
    }""")
    save(out / "frustum" / "pixels.json", data)
    print(len(data), sum(x["diff"] for x in data), p.errors)
    assert not p.errors and not any(x["diff"] for x in data)
    b.close()
