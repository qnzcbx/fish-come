"""在本地 Vite 上运行浏览器验收。"""
import json,os,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path(os.getenv('B_OUT','artifacts/01-B'))
out.mkdir(parents=True,exist_ok=True)
url=os.getenv('B_URL','http://127.0.0.1:5293/')
pw=sync_playwright().start()
gpu='mx' if 'mx' in sys.argv else 'xe'
b=pw.chromium.launch(args=['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu' if gpu=='mx' else '--force-low-power-gpu','--disable-background-timer-throttling'])
p=b.new_page(viewport=dict(width=1440,height=810),has_touch=True)
errors=[]
warnings=[]
p.on('pageerror',lambda e:(errors.append(str(e)),print(str(e)[:400],flush=True)))
p.on('console',lambda m: (errors.append(m.text), print(m.text[:600],flush=True)) if m.type=='error' else warnings.append(m.text) if m.type=='warning' else None)
p.on('response',lambda r:errors.append(str(r.status)+' '+r.url) if r.status>=400 else None)
def go(link=url):
    p.goto(link,timeout=120000)
    p.wait_for_load_state('networkidle')
    p.wait_for_function('window.cabin?.metrics().completed>=4',timeout=120000)
    renderer=p.evaluate("()=>{const g=document.querySelector('canvas').getContext('webgl2');return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}")
    print(renderer,flush=True)
    return renderer
def settle():
    p.wait_for_function('f=>cabin.metrics().completed>f+3',arg=p.evaluate("cabin.metrics().frames"),timeout=90000)
def shot(name):
    settle()
    p.screenshot(path=out/(name+'.png'),timeout=90000)
    print(name,flush=True)
def pose(coords):
    p.evaluate("""a=>{const {cam,exterior}=cabin.inspect();cam.position.fromArray(a);cam.lookAt(...a.slice(3,6));cam.fov=a[6];cam.updateProjectionMatrix();exterior.invalidate()}""",coords)
def save(name,log):
    (out/(name+'.json')).write_text(json.dumps(dict(log,errors=errors,warnings=warnings),ensure_ascii=False,allow_nan=False,indent=2),encoding='utf8')
def finish():
    b.close()
    pw.stop()
    assert not errors,errors[:1]
