"""使用本地已校验的落叶原件，合并颜色、透明度并缩小到一张图集。"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    page=browser.new_page()
    sources={f.stem:'data:image/jpeg;base64,'+base64.b64encode(f.read_bytes()).decode() for f in Path('.cache/vegetation/leaves').glob('ScatteredLeaves*.jpg')}
    atlas=page.evaluate("""async sources=>{
      const load=async (id,layer)=>{
        const im=new Image();im.src=sources['ScatteredLeaves'+id+'_1K-JPG_'+layer]
        await im.decode();return im;
      };
      const el=document.createElement('canvas');el.width=el.height=1024
      const ctx=el.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high'
      for(const [id,x,y] of [['003',0,0],['006',512,0],['009',0,512]]){
        const draw=im=>ctx.drawImage(im,x,y,512,512)
        draw(await load(id,'Color'))
        if(id!=='009'){
          const rgb=ctx.getImageData(x,y,512,512)
          draw(await load(id,'Opacity'))
          const a=ctx.getImageData(x,y,512,512).data
          for(let i=0;i<a.length;i+=4)rgb.data[i+3]=a[i]
          ctx.putImageData(rgb,x,y)
        }
      }
      return el.toDataURL('image/webp',.93)
    }""",sources)
    assert atlas.startswith('data:image/webp')
    Path('public/assets/vegetation/litter.webp').write_bytes(base64.b64decode(atlas.split(',')[1]))
    browser.close()
