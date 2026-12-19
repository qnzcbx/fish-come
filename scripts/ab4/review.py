"""检查对照页离线与开发服务入口，逐个加载所有选项。"""

import sys

sys.path.insert(0, "scripts/r7")
from session import *

dest = Path("artifacts/05-A-R7-AB-4")
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--disable-gpu"])
    p = b.new_page(viewport={"width": 1366, "height": 910})
    # 同时写入其他验收数据时，避免开发服务的热更新打断图片解码。
    p.route_web_socket("**/*", lambda ws: None)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
    p.goto((dest / "compare.html").resolve().as_uri())
    p.wait_for_selector("figure img")
    p.screenshot(path=dest / "review.png")
    p.goto(url + dest.as_posix() + "/compare.html")
    p.wait_for_selector("figure img")
    count = p.evaluate("""async()=>{
   const seen=new Set()
   async function ready(){
    for(const img of document.querySelectorAll("main img")){
     await img.decode().catch(()=>{throw new Error(img.src)})
     seen.add(img.src)
    }
   }
   for(const model of ["balanced","tall"])for(const direction of ["next","prev"]){
     $("role").value=model;$("dir").value=direction;
     for(const name of Object.keys(tabs)){
      tab=name;render();await ready()
      for(const id of ["time","angle","key","mat","pose"])if(!$(id).hidden){
       for(const opt of $(id).options)if(!opt.disabled){$(id).value=opt.value;render();await ready()}
      }
      if(tab==="grid")for(const row of document.querySelectorAll("tbody tr")){row.click();await ready()}
      if(tab==="timeline")for(let i=0;i<=40;i++){step(1);await ready()}
     }
   }
   return seen.size
 }""")
    print(count, errors, flush=True)
    assert not errors
    save(dest / "review.json", {"images": count, "errors": errors})
    b.close()
