"""用独立的临时 Chromium 标签页检查真实 visibilitychange 和音频恢复。"""
import json, os, subprocess, tempfile, time, urllib.request, websocket
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    exe=pw.chromium.executable_path
url=os.getenv('B_URL','http://127.0.0.1:5295/')+'environment-lab.html?q=low'
out=Path('artifacts/03-B/prod')
out.mkdir(parents=True,exist_ok=True)
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
    process=subprocess.Popen([exe,'--headless=new','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu','--user-data-dir='+profile,'about:blank'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,creationflags=subprocess.CREATE_NO_WINDOW)
    try:
        portfile=Path(profile,'DevToolsActivePort')
        for i in range(100):
            if portfile.exists():break
            time.sleep(.1)
        port=portfile.read_text().splitlines()[0]
        tabs=json.load(urllib.request.urlopen('http://127.0.0.1:'+port+'/json/list'))
        tab=next(t for t in tabs if t['type']=='page')
        sock=websocket.create_connection(tab['webSocketDebuggerUrl'],suppress_origin=True,timeout=120)
        def call(method,**args):
            sock.send(json.dumps(dict(id=1,method=method,params=args)))
            while True:
                data=json.loads(sock.recv())
                if data.get('id')==1:
                    assert 'error' not in data,data
                    return data['result']
        def js(expression):
            result=call("Runtime.evaluate",expression=expression,returnByValue=True)
            if 'exceptionDetails' in result:raise RuntimeError(str(result)[:400])
            return result['result'].get('value')
        def wait(expr):
            for i in range(240):
                if js(expr):return
                time.sleep(.5)
            raise TimeoutError(expr)
        def background():
            other=call('Target.createTarget',url='about:blank',background=False)['targetId']
            call('Target.activateTarget',targetId=other)
            time.sleep(1.5)
            return other
        other=background()
        print('后台预检',js("document.visibilityState"),flush=True)
        assert js('document.hidden')
        call('Target.closeTarget',targetId=other)
        call('Target.activateTarget',targetId=tab['id'])
        call('Page.navigate',url=url)
        time.sleep(1)
        wait("!!window.cabin?.watch.life && cabin.metrics().completed>4")
        call('Input.dispatchMouseEvent',type='mousePressed',x=480,y=100,button='left',clickCount=1)
        call('Input.dispatchMouseEvent',type='mouseReleased',x=480,y=100,button='left',clickCount=1)
        wait("cabin.watch.life.sound.stats().context==='running'")
        js("""window.events=[];document.addEventListener('visibilitychange',()=>events.push(document.visibilityState))""")
        state="""({events,ctx:cabin.watch.life.sound.stats().context,delta:Date.now()-cabin.env.clock.now(),visible:document.visibilityState,frames:cabin.metrics().completed})"""
        log={'before':js(state)}
        other=background()
        log['during']=js(state)
        call('Target.closeTarget',targetId=other)
        call('Target.activateTarget',targetId=tab['id'])
        wait("!document.hidden&&cabin.watch.life.sound.stats().context==='running'&&Date.now()-cabin.env.clock.now()<300")
        log['after']=js(state)
        print(log)
        (out/'background.json').write_text(json.dumps(log,indent=2),encoding='utf8')
        assert log['during']['ctx']=='suspended' and log['after']['events']==['hidden','visible']
    finally:
        try:
            call('Browser.close')
            process.wait(timeout=5)
        except Exception:
            process.terminate()
            process.wait(timeout=5)
