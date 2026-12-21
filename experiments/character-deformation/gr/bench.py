"""两个浏览器各自请求不同功耗的 ANGLE 设备，按实际名称区分，不能以参数代替设备名。"""
from test import url,out,sync_playwright,json
with sync_playwright() as pw:
 for mode in ['high-performance','low-power']:
    args=['--use-angle=d3d11','--enable-gpu','--force-'+mode+'-gpu']
    browser=pw.chromium.launch(args=args)
    pg=browser.new_page()
    pg.route_web_socket('**/*',lambda ws:None)
    pg.on('pageerror',lambda e:print(str(e)[:200]))
    pg.goto(url+'?qa&groom')
    pg.wait_for_function('()=>!!window.gr',timeout=65000)
    res=pg.evaluate("async()=> (await import('./profile.mjs')).bench(gr)")
    print(mode,res['name'],res['timer'],res['asset'],flush=True)
    (out/('perf-'+mode+'.json')).write_text(json.dumps(res,ensure_ascii=False,indent=1),'utf8')
    browser.close()
