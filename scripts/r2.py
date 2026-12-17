"""在同机位检查 R1 和 R2 的画面、绘制通道与完成帧。"""
from pathlib import Path
import sys,os,json
from playwright.sync_api import sync_playwright
out=Path('artifacts/01-A-R2')
out.mkdir(parents=True,exist_ok=True)
stage=sys.argv[1] if len(sys.argv)>1 else 'after'
url=os.getenv('R2_URL','http://127.0.0.1:5293/')
def inject(route):
    res=route.fetch()
    src=res.text().replace('cabin: debug','cabin: debug, measure:{scene,r,cam,T,exterior}')
    # 固定快照时刻，帧率采样恢复实际时钟。
    src=src.replace('t * 1e-3','(window.freeze ?? t * 1e-3)').replace('t * 0.001','(window.freeze ?? t * 0.001)')
    src=src.replace('r.info.reset();','if(window.turning) exterior?.invalidate(); r.info.reset();')
    route.fulfill(response=res,body=src)
def settle():
    page.wait_for_function('n=>cabin.metrics().completed>=n+3',arg=page.evaluate('cabin.metrics().frames'),timeout=90000)
def sample():
    settle()
    return page.evaluate("""async()=>{const t=performance.now(),f=cabin.metrics().completed
    await new Promise(r=>setTimeout(r,4000))
    const seconds=(performance.now()-t)*.001
    return {...cabin.metrics(),seconds,meanFPS:(cabin.metrics().completed-f)/seconds}}""")
def reflection(name):
    # 保留相机和旧倒影，等风吹动后只刷新反射通道。两张图使用完全相同的动画时刻。
    from PIL import Image
    import numpy as np
    page.evaluate("window.freeze=4.4")
    settle()
    cached=out/f'{stage}-{name}-cached.png'
    fresh=out/f'{stage}-{name}-fresh.png'
    page.screenshot(path=cached)
    page.evaluate("measure.exterior.invalidate()")
    settle()
    page.screenshot(path=fresh)
    d=np.abs(np.array(Image.open(fresh),dtype=np.int16)-np.array(Image.open(cached),dtype=np.int16))
    log.setdefault('reflection',{})[name]=dict(mean=float(d.mean()),changed=float((d.max(axis=2)>8).mean()))

def shot(name,view=0,pose=None,night=False,t=1):
    page.evaluate("""({view,pose,night,t})=>{
     window.freeze=t;cabin.view(view,night)
     if(pose){
       const {cam,exterior}=measure
       cam.position.fromArray(pose)
       cam.lookAt(...pose.slice(3,6))
       cam.fov=pose[6];cam.updateProjectionMatrix()
       exterior.invalidate()
     }
    }""",dict(view=view,pose=pose,night=night,t=t))
    settle()
    page.screenshot(path=out/f'{stage}-{name}.png',timeout=90000)
    print(name,flush=True)
with sync_playwright() as pw:
    args=['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu' if 'mx' in sys.argv else '--force-low-power-gpu']
    b=pw.chromium.launch(args=args)
    page=b.new_page(viewport={'width':1440,'height':810})
    log=dict(browser=b.version,errors=[],warnings=[])
    def console(m):
        if m.type=='error':log['errors'].append(m.text);print(m.text[:800],flush=True)
        if m.type=='warning' and m.text not in log['warnings']:log['warnings'].append(m.text)
    page.on('console',console)
    page.on('pageerror',lambda e:(print(e,flush=True),log['errors'].append(str(e))))
    page.route('**/src/core.ts*',inject)
    profile=Path('scripts/r1.profile.js').read_text(encoding='utf-8').strip().removesuffix(';')
    try:
        page.goto(url,wait_until='networkidle',timeout=120000)
        page.wait_for_function('window.cabin?.metrics().completed>=4',timeout=120000)
        log['gpu']=page.evaluate("()=>{const g=measure.r.getContext();return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}")
        print(log['gpu'],flush=True)
        log['inventory']=page.evaluate("""()=>{
         const {scene}=measure, list=[]
         scene.traverse(o=>{
          if(!o.isMesh)return
          if(o.parent.name==='valley'&&o.isInstancedMesh&&!o.userData.budget)
            o.userData.budget=o.geometry.type==='CylinderGeometry'?'aquatic':'bank'
          if(o.material.color?.getHex()===0xffeec9&&o.parent.name==='banks')o.userData.budget='aquatic'
          if(o.parent.name==='wildflowers')o.userData.budget='vase'
          if(o.userData.budget||['shelf','banks','fern'].includes(o.parent.name))list.push([o.name,o.parent.name,o.userData.budget,o.geometry.type,(o.geometry.index?.count??o.geometry.attributes.position.count)/3,o.count??1])
         })
         return list
        }""")
        log['checks']=page.evaluate(Path('scripts/marsh-check.js').read_text(encoding='utf-8').strip().removesuffix(';'))
        print(log['checks'].get('neck'),flush=True)
        log['high']=sample()
        print(log['high'],flush=True)
        if 'fast' not in sys.argv:
            for label in ['steady','refresh']:
                log[label]=page.evaluate(profile,dict(refresh=label=='refresh'))
            # 单独强制反射缓存失效，不移动相机，测出该通道的边际成本。
            page.evaluate('window.turning=true')
            log['uncached']=sample()
            page.evaluate('window.turning=false')
        page.keyboard.press('p')
        log['low']=sample()
        print(log['low'],flush=True)
        if 'fast' not in sys.argv:
            log['light']=page.evaluate(profile,dict(refresh=False))
            shot('low')
            page.keyboard.press('p')
            shot('window')
            reflection('window')
            shot('vase',pose=[2.39,1.19,.735,2.807,1.075,.06,34])
            shot('fern',pose=[5.42,2.36,1.09,5.25,2.308,.25,40])
            shot('outside',4)
            bank=[2.4,.46,-5.3,.14,-.15,-2.2,40]
            shot('bank',pose=bank)
            reflection('bank')
            shot('breeze',pose=bank,t=3.7)
            shot('backlight',pose=[.55,.25,-.74,1.22,-.21,-3.09,42])
            shot('lilies',pose=[4.6,.59,-3.25,4.64,-.61,-5.95,43])
            shot('waterline',pose=[4.25,-.45,-4.25,4.62,-.57,-5.72,18])
            reflection('waterline')
            shot('drift',pose=[4.25,-.45,-4.25,4.62,-.57,-5.72,18],t=4.4)
            shot('night',night=True)
            shot('moon',pose=[4.6,.59,-3.25,4.64,-.61,-5.95,43],night=True)
    finally:
        (out/(stage+'.json')).write_text(json.dumps(log,indent=2))
        b.close()
    assert not log['errors'],log['errors']
    checks=log['checks']
    if checks['beds']:
        assert all(0<v['min'] and v['lowest']<.004 for v in checks['beds'])
        assert all(v['margin']>0 and v['minZ']>-.01 for v in checks['neck'])
        assert checks['fern'][0][2]>0
