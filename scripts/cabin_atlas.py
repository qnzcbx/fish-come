"""由旧版确定性枝叶绘制程序导出透明图集，并为轻量档生成树皮贴图。"""

import base64
from pathlib import Path

from playwright.sync_api import sync_playwright

dest = Path("public/assets/vegetation")
with sync_playwright() as pw:
    b = pw.chromium.launch()
    p = b.new_page()
    p.route(
        "**/bake.html",
        lambda r: r.fulfill(body="<html></html>", content_type="text/html"),
    )
    p.goto("http://127.0.0.1:5293/bake.html")
    images = p.evaluate("""async()=>{
      const m=await import('/src/world/grove/material.ts')
      const image=async file=>{const im=new Image();im.src=m.base+file+'.jpg';await im.decode();return im}
      const leaf=await m.sprays(await image('Leaf001_1K-JPG_Color'),await image('Leaf001_1K-JPG_Opacity'))
      const output={'sprays.webp':leaf.image.toDataURL('image/webp',.96)}
      for(const name of ['Diffuse','Rough','nor_gl']){
        const c=document.createElement('canvas');c.width=512;c.height=1024
        const context=c.getContext('2d')
        context.imageSmoothingQuality='high'
        context.drawImage(await image('jolcham_oak_bark_01_'+name),0,0,c.width,c.height)
        output['bark-'+name+'.webp']=c.toDataURL('image/webp',.95)
      }
      return output
    }""")
    for file, data in images.items():
        assert data.startswith("data:image/webp")
        payload = base64.b64decode(data.split(",")[1])
        (dest / file).write_bytes(payload)
        print(file, len(payload))
    b.close()
