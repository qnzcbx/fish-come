"""复拍用户圈注的两张侧视全身图，保持方形像素。"""

from verify import sync_playwright, browser, url, Path
import base64, sys

out = Path("artifacts/05-A-study/arms") / sys.argv[1]
out.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    b = browser(pw, "mx")
    p = b.new_page()
    p.goto(url + "body-lab.html?pose=1&view=2&clean", wait_until="networkidle")
    p.wait_for_function("!!window.studio")
    for m, w, h, x, y, ref in [
        ("base", 526, 912, 0.23, 0.937, "画红圈的部分"),
        ("angler", 478, 917, 0.259, 0.939, "画圈的部分"),
    ]:
        p.set_viewport_size(dict(width=w, height=h))
        p.wait_for_function("w=>studio.renderer.domElement.width===w", arg=w)
        data = p.evaluate(
            """async ([model,z,y])=>{
       const s=studio
       await s.show({model,view:2,pose:1,t:0,hidden:true})
       s.cam.position.set(-3.57,1.33,z);s.cam.lookAt(0,y,z); s.cam.updateProjectionMatrix()
       s.draw()
       return s.renderer.domElement.toDataURL('image/png')
    }""",
            [m, x, y],
        )
        (out / (m + "-full.png")).write_bytes(base64.b64decode(data.split(",")[1]))
    p.goto(url + "artifacts/05-A-study/compare.html#15", wait_until="networkidle")
    p.set_viewport_size(dict(width=2008, height=970))
    p.evaluate(
        """async folder=>{
   document.body.style='margin:0;padding:0;max-width:none;display:flex;text-align:center;font-size:18px;line-height:48px;'
   document.body.innerHTML=''
   for(const [name,src] of [['白模 · 用户标记','../../tasks/assets/画红圈的部分.png'],['白模 · 当前侧视',folder+'base-full.png'],['衬衣 · 用户标记','../../tasks/assets/画圈的部分.png'],['衬衣 · 当前侧视',folder+'angler-full.png']]){
     const el=document.createElement('section'),im=new Image()
     el.textContent=name;im.src=src;im.style='display:block;max-width:none'
     el.append(im);document.body.append(el);await im.decode()
   }
 }""",
        "arms/" + out.name + "/",
    )
    p.screenshot(path=str(out / "circles.jpg"), quality=98)
    p.set_viewport_size(dict(width=2008, height=425))
    p.evaluate("""()=>{for(const e of document.querySelectorAll('section')){
    let im=e.querySelector('img')
    e.style='width:502px;overflow:hidden'
    im.style='display:block;max-width:none;zoom:1.78;margin-top:-120px;margin-left:'+(im.naturalWidth===478?-30:-76)+'px;position:relative;z-index:-1'
    e.style.background='linear-gradient(#f3f2ee 48px,transparent 48px)'
 }}""")
    p.screenshot(path=str(out / "upper-arm.jpg"), quality=98)
    b.close()
