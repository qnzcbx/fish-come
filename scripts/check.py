"""Playwright verification against a running local Vite server."""
import argparse
import json
import os
import pathlib
import platform
from playwright.sync_api import sync_playwright

cli = argparse.ArgumentParser()
cli.add_argument('--url', default='http://127.0.0.1:5291/')
cli.add_argument('--mx', action='store_true',help='Windows 下请求高性能显卡')
cli.add_argument('--smoke', action='store_true', help='production startup and drag')
cli.add_argument('--white', action='store_true')
cli.add_argument('--layout', action='store_true')
cli.add_argument('--out',default='artifacts/01-B-R1/regression')
args = cli.parse_args()
out = pathlib.Path(args.out)
out.mkdir(parents=True, exist_ok=True)
report = dict(os=platform.platform(), errors=[], warnings=[], shots={}, tests=[])
shots = [
    ('01-window-day', 0, False, True, False),
    ('02-interior-overview', 1, False, True, False),
    ('03-desk-closeup', 2, False, True, False),
    ('04-props-detail', 3, False, True, False),
    ('05-window-night', 0, True, True, False),
    ('06-interior-night', 1, True, True, False),
    ('07-exterior-overview', 4, False, True, False),
    ('08-tackle-open', 6, False, True, True),
    ('09-entry-open', 5, False, True, True),
    ('10-window-night-off', 0, True, False, False),
    ('11-entrance', 7, False, True, False),
    ('12-aquarium', 8, False, True, False),
]
def settle(p):
    start = p.evaluate('cabin.metrics().frames')
    p.wait_for_function('s=>cabin.metrics().completed>=s+3', arg=start, timeout=90000)

def layout(p):
    names = ['chair','shelf','bed','sideboard','nightstand','rod rack','boots','lamp','journal','pen','tackle','frame','cup','saucer','pot','wildflowers','drawer']
    bounds = p.evaluate("ns=>Object.fromEntries(ns.map(n=>[n,cabin.bounds(n)]))", names)
    report['bounds'] = bounds
    print({k:[[round(c,4) for c in xyz] for xyz in v] for k,v in bounds.items()},flush=True)
    for k,y in [('chair',0),('bed',0),('lamp',.76),('tackle',.76),('journal',.76),('pot',.76),('saucer',.76),('cup',.769),('wildflowers',.87)]:
        assert abs(bounds[k][0][1]-y)<.002, k
    for k in ['shelf','sideboard','nightstand','rod rack','boots','chair','bed']:
        lo,hi=bounds[k]
        assert lo[0]>=-.0001 and hi[0]<=6.0001 and lo[2]>=0 and hi[2]<=5,(k,lo,hi)
    assert bounds['chair'][0][2]>.89
    assert bounds['bed'][0][0]-2.8>.9
    assert bounds['shelf'][1][2]<bounds['bed'][0][2]
    assert bounds['nightstand'][0][2]>bounds['bed'][1][2]
    assert bounds['sideboard'][0][2]>bounds['nightstand'][1][2]
    sweep=p.evaluate('cabin.sweep()')
    for step,(door,left,right,drawer,lid) in enumerate(sweep):
        assert door[0][0]>.35 and door[1][0]<1.55, (step,door)
        assert left[1][0]<1.005 and right[0][0]>2.795,(step,left,right)
        assert min(left[0][1],right[0][1])>.87 and max(left[1][1],right[1][1])<2.66
        assert drawer[0][1]>.45 and drawer[1][2]<1.4 and drawer[1][1]<.694
        assert lid[0][2]>bounds['frame'][1][2],(step,lid)
    report['tests'].append('Contact heights, furniture bounds, bed aisle and 37 sampled opening positions')
    report['openingEndpoints']=[sweep[0],sweep[-1]]

def controls(p):
    p.keyboard.press('r')
    initial=p.evaluate('cabin.camera()')
    p.mouse.move(300,270)
    p.mouse.down()
    p.mouse.move(440,281,steps=5)
    p.mouse.up()
    assert p.evaluate('cabin.camera()')!=initial
    p.keyboard.press('r')
    assert p.evaluate('cabin.camera()')==initial
    cdp=p.context.new_cdp_session(p)
    for event,x in [('touchStart',211),('touchMove',266),('touchEnd',None)]:
        cdp.send('Input.dispatchTouchEvent',dict(type=event,touchPoints=[] if not x else [dict(x=x,y=155)]))
    assert p.evaluate('cabin.camera()')!=initial
    p.keyboard.press('r')
    p.keyboard.press('f')
    p.keyboard.down('w')
    settle(p)
    p.keyboard.up('w')
    assert p.evaluate('cabin.camera()')[2]<initial[2]
    p.keyboard.press('r')
    p.keyboard.press('h')
    assert p.locator('aside').first.is_visible()
    p.keyboard.press('h')
    assert not p.locator('aside').first.is_visible()
    for key,flag in [('o','open'),('n','night'),('l','on')]:
        last=p.evaluate('cabin.metrics()')[flag]
        p.keyboard.press(key)
        assert p.evaluate('cabin.metrics()')[flag]!=last
        p.keyboard.press(key)
    report['tests'].append('Drag, reset, CDP touch, free move, panel, open, night and light keys')

def record(p):
    layout(p)
    controls(p)
    for name,index,night,lamp,opened in shots:
        p.evaluate('a=>cabin.view(...a)',[index,night,lamp,opened])
        settle(p)
        info=p.evaluate('cabin.metrics()')
        assert info['night']==night and info['on']==lamp and info['open']==opened
        p.screenshot(path=out/(name+'.png'),timeout=90000)
        report['shots'][name]=info
        print(name,info['calls'],info['triangles'],flush=True)
    report['samples']=[]
    for quality in [True,False]:
        p.keyboard.press('r')
        if not quality:p.keyboard.press('p')
        settle(p)
        data=p.evaluate("""async()=>{
            const t=performance.now(), first=cabin.metrics().completed
            await new Promise(done=>setTimeout(done,4000))
            const info=cabin.metrics(), seconds=(performance.now()-t)/1000
            return {...info,seconds,meanFPS:(info.completed-first)/seconds}
        }""")
        assert data['quality']==quality
        report['samples'].append(data)
        print(data,flush=True)
    p.set_viewport_size(dict(width=390,height=844))
    settle(p)
    assert p.evaluate("cabin.metrics().width")==390
    report['tests'].append('Lightweight mode and 390x844 resize')

with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,args=['--enable-gpu','--use-angle=d3d11']+(['--force-high-performance-gpu'] if args.mx else []) if os.name=='nt' else [])
    try:
        report['browser']='Chromium '+browser.version
        p=browser.new_page(viewport=dict(width=1440,height=810),has_touch=True)
        def console(m):
            if m.type=='error':report['errors'].append(m.text)
            if m.type=='warning' and m.text not in report['warnings']:report['warnings'].append(m.text)
        p.on('console',console)
        p.on('pageerror',lambda e:report['errors'].append(str(e)))
        p.on('response',lambda res:report['errors'].append(res.url) if res.status>=400 else None)
        p.goto(args.url+('?white' if args.white else ''),wait_until='networkidle',timeout=90000)
        p.wait_for_selector('canvas[data-ready=true]',timeout=90000)
        report['renderer']=p.evaluate("""()=>{const g=document.querySelector('canvas').getContext('webgl2');return [g.getParameter(g.VERSION),g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)]}""")
        print(report['renderer'],flush=True)
        if args.smoke:
            p.mouse.move(90,60)
            p.mouse.down()
            p.mouse.move(240,180,steps=4)
            p.mouse.up()
            p.keyboard.press('r')
            p.wait_for_timeout(1200)
            p.screenshot(path=out/'production.png')
            assert p.evaluate("!window.cabin")
            p.mouse.move(287,284)
            p.wait_for_function("document.querySelector('button.action').textContent.includes('关闭台灯')")
            p.mouse.click(287,284)
            p.wait_for_function("document.querySelector('button.action').textContent.includes('打开台灯')")
            report['tests'].append('生产构建点击灯罩关灯，开发接口未挂载')
        elif args.white:
            for i in (0,1,5,4):
                p.evaluate('i=>cabin.view(i)',i)
                settle(p)
                p.screenshot(path=out/f'blockout-{i}.png')
        elif args.layout:
            layout(p)
        else:
            record(p)
        assert not report['errors'],report['errors']
        if not args.white and not args.layout:
            (out/('production.json' if args.smoke else 'metrics.json')).write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')
    finally:
        print('errors',report['errors'],'warnings',len(report['warnings']))
        browser.close()
