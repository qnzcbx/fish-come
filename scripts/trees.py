"""通过 Vite 单独验收树木、风动与第三方候选资产。"""
from pathlib import Path
import json,os,sys
from playwright.sync_api import sync_playwright
out=Path("artifacts/01-A-R2/lab")
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu'])
 p=b.new_page(viewport=dict(width=1200,height=800))
 errors=[]
 p.on('console',lambda m:print(m.text[:1200],flush=True) if m.type in ['warning','error'] else None)
 p.on('pageerror',lambda e:(print(e,flush=True),errors.append(str(e))))
 p.goto(os.getenv('R1_URL','http://127.0.0.1:5293/')+'trees.html?capture')
 p.wait_for_function('!!window.lab',timeout=60000)
 p.add_style_tag(content='form{display:none!important}')
 stats={'renderer':p.evaluate("""()=>{const g=document.querySelector('canvas').getContext('webgl2');return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}""")}
 def shot(name,*args):
  stats[name]=p.evaluate("args=>lab.show(...args)",args)
  if 'quick' not in sys.argv:stats[name]['msPerFrame']=p.evaluate("lab.benchmark()")
  print(name,stats[name]['size'],stats[name]['tris'],flush=True)
  p.screenshot(path=out/(name+'.png'))
 for light in ['side','front','back']:shot(light,'hero','full',light)
 shot('fork','hero','fork')
 shot('leaf','hero','leaf','back')
 shot('wind','hero','leaf','back',1.3)
 shot('reflection','hero','shore')
 if 'quick' not in sys.argv:
  # 跟随标本室菜单验收，移出菜单的模型不再加载。
  for item in p.locator('#kind option').evaluate_all("options=>options.map(o=>o.value)"):
   if item not in ('hero','vase'):shot(item,item)
  shot('vase','vase','full','front')
  assert any(m['name']=='cut-flowers' for m in stats['vase']['meshes'])
  shot('lily-side','pink-water-lily','shore')
  (out/'assets.json').write_text(json.dumps(stats,indent=2))
 if 'bake' in sys.argv:
  import base64
  raw=p.evaluate("lab.bake()")
  assert raw.startswith("data:image/webp;")
  Path('public/assets/vegetation/woodland.webp').write_bytes(base64.b64decode(raw.split(',')[1]))
 b.close()
 assert not errors,errors
