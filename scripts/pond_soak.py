"""同一生产页面连续十分钟，切换机位和气候，覆盖两档阴影与水下资源。"""

import time
from pond_check import page, browser, sync_playwright, save, C, views

with sync_playwright() as pw:
    b = browser(pw, "mx")
    p = page(b)
    p.goto("http://127.0.0.1:5295/environment-lab.html?profile&no-flash")
    p.wait_for_function("window.cabin?.pond()?.fish", timeout=90000)
    p.evaluate("""()=>{window.c=cabin;window.a=c.inspect();window.aqua=c.pond()
 window.gotoBank=v=>{c.control.preset(1);a.cam.position.set(...v);a.cam.lookAt(...v.slice(3));a.cam.fov=v[6];a.cam.updateProjectionMatrix();a.exterior.invalidate()}
 }""")
    p.evaluate("gotoBank", views["shoal"])
    p.wait_for_function("aqua.fish.ready", timeout=60000)
    session = p.context.new_cdp_session(p)
    start = time.monotonic()
    rows = []

    def sample(i):
        if i % 20 == 0:
            session.send("HeapProfiler.collectGarbage")
        data = p.evaluate(
            """()=>{const g=a.r.getContext();return {...c.metrics(),...aqua.stats(),heap:performance.memory.usedJSHeapSize,lost:g.isContextLost(),card:g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),ids:aqua.wild.ids.size,clock:aqua.wild.time}}"""
        )
        data.update(seconds=time.monotonic() - start, errors=p.errors)
        rows.append(data)
        save(C / "soak.json", rows)
        assert not data["lost"] and not p.errors and data["ids"] == 56
        if i % 10 == 0:
            print(
                i,
                data["seconds"],
                data["textures"],
                data["programs"],
                data["drawn"],
                data["ids"],
                flush=True,
            )

    sample(0)
    for i in range(100):
        if i == 39:
            session.send("Page.setWebLifecycleState", {"state": "frozen"})
            time.sleep(1.4)
            session.send("Page.setWebLifecycleState", {"state": "active"})
        p.evaluate(
            """([i,v])=>{
      const f=aqua.wild.fish[15+(i%28)]
      if(i%2===0)c.view(0);else gotoBank(v)
      if(i%10===2)c.command('KeyP')
      if(i%4===0)c.env.preview([6,12,18.5,22][(i/4)%4],['heavy','clear','after','light','cloudy'][(i/4)%5])
      aqua.disturb(f.body.pos.x,f.body.pos.z,1.88,1.27)
      if(i%2===0)aqua.fish.hidden.add('motsugo');else aqua.fish.hidden.delete('motsugo')
    }""",
            [i, views["shoal" if i % 4 == 1 else "beds"]],
        )
        p.wait_for_timeout(max(0, (i + 1) * 6002 - 1000 * (time.monotonic() - start)))
        sample(i + 1)
    save(C / "soak-frames.json", p.evaluate("samples"))
    b.close()
