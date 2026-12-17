"""在本地 Vite 服务上运行，仅向当前测试页注入性能分析代码。"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys,os
out=Path('artifacts/01-A-R1')
out.mkdir(exist_ok=True,parents=True)
url=os.getenv('R1_URL','http://127.0.0.1:5293/')
stage=sys.argv[1] if len(sys.argv)>1 else 'after'
def inject(route):
    res=route.fetch()
    src=res.text().replace('cabin: debug','cabin: debug, measure:{scene,r,cam,T,exterior}')
    route.fulfill(response=res,body=src)
def settle(p):
    p.wait_for_function('f=>cabin.metrics().completed>f+2',arg=p.evaluate('cabin.metrics().frames'),timeout=90000)
def sample(p):
    settle(p)
    return p.evaluate("""async()=>{const t=performance.now(),first=cabin.metrics().completed
    await new Promise(resolve=>setTimeout(resolve,4000))
    const info=cabin.metrics(),seconds=(performance.now()-t)/1000
    return {...info,seconds,meanFPS:(info.completed-first)/seconds}}""")
with sync_playwright() as pw:
    args=['--enable-gpu','--use-angle=d3d11']
    if 'iris' in sys.argv:args+=['--force-low-power-gpu']
    if 'mx' in sys.argv:args+=['--force-high-performance-gpu']
    b=pw.chromium.launch(headless=True,args=args)
    p=b.new_page(viewport=dict(width=1440,height=810))
    log=dict(browser=b.version,errors=[],warnings=[])
    def console(m):
        if m.type=='error': log['errors'].append(m.text);print(m.text[:700],flush=True)
        if m.type=='warning' and m.text not in log['warnings']:log['warnings'].append(m.text)
    p.on('console',console)
    p.on('pageerror',lambda e:(log['errors'].append(str(e)),print(e,flush=True)))
    p.route('**/src/core.ts*',inject)
    p.add_init_script("""window.shaderLogs=[];const proto=WebGL2RenderingContext.prototype, getLog=proto.getProgramInfoLog
    proto.getProgramInfoLog=function(program){const msg=getLog.call(this,program)
    if(msg.trim())shaderLogs.push({msg,sources:this.getAttachedShaders(program).map(s=>this.getShaderSource(s))});return msg}""")
    try:
        p.goto(url,wait_until='networkidle',timeout=120000)
        p.wait_for_function('window.cabin?.metrics().completed>=3',timeout=120000)
        log['args']=args
        log['gpu']=p.evaluate("()=>{const g=measure.r.getContext();return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}")
        print(log['gpu'],flush=True)
        (out/(stage+'-shaders.json')).write_text(json.dumps(p.evaluate('shaderLogs'),indent=2))
        if 'fast' not in sys.argv:
            for name,i,n in [('window',0,False),('exterior',4,False),('night',0,True)]:
                p.evaluate('a=>cabin.view(...a)',[i,n])
                settle(p)
                p.screenshot(path=out/f'{stage}-{name}.png',timeout=90000)
            p.evaluate('cabin.view(0)')
            settle(p)
        log['high']=sample(p)
        print(log['high'],flush=True)
        if 'fast' not in sys.argv:
            for label in ['steady','refresh']:
                log[label]=p.evaluate(Path('scripts/r1.profile.js').read_text(encoding='utf-8').strip().removesuffix(';'),dict(refresh=label=='refresh'))
                print(label,log[label]['passes'],log[label]['timings'],flush=True)
        p.keyboard.press('p')
        log['low']=sample(p)
        print(log['low'],flush=True)
        if 'fast' not in sys.argv:
            log['trees']=p.evaluate(Path('scripts/grove-check.js').read_text(encoding='utf-8').strip().removesuffix(';'))
            print("overlaps",[o for o in log['trees'] if not o['clear']],flush=True)
            assert all(o['clear'] for o in log['trees'])
            p.keyboard.press('p')
            p.evaluate('''()=>{const {cam,exterior}=measure;cam.fov=13;cam.updateProjectionMatrix();cam.lookAt(1,2,-39);exterior.invalidate()}''')
            settle(p)
            p.screenshot(path=out/f'{stage}-woods.png',timeout=90000)
    finally:
        (out/(stage+'.json')).write_text(json.dumps(log,indent=2))
        b.close()
    assert not log['errors'],log['errors']
