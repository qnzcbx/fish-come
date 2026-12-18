"""复用真实开发入口，只将挂载语句包入 StrictMode，保留对同一画布的手动重挂测试。"""

import json
import re

from pond_check import browser, C as out, page, sync_playwright


def strict(route):
    response = route.fetch()
    code = response.text()
    react = re.search(r'import (\w+) from "/node_modules/\.vite/deps/react\.js', code)[
        1
    ]
    cut = code.index("createRoot(document.getElementById")
    code = (
        code[:cut]
        + """
    const testRoot=createRoot(document.getElementById('root'))
    const React=REACT_MODULE
    window.testApp=on=>testRoot.render(on?React.createElement(React.StrictMode,null,React.createElement(App)):null)
    window.testApp(true)
    """.replace("REACT_MODULE", react)
    )
    route.fulfill(response=response, body=code)


with sync_playwright() as pw:
    b = browser(pw, "mx")
    p = page(b)
    p.route("**/src/main.tsx*", strict)
    p.add_init_script("""(()=>{
      const f=fetch
      window.activity={aborted:0,failures:0,dispose:[],warnings:[]}
      window.fetch=async(u,o)=>{
        o?.signal?.addEventListener('abort',()=>activity.aborted++,{once:true})
        if(String(u).endsWith('motsugo-2.bin')){
         if(window.holdMesh)return new Promise((_,fail)=>{
           activity.held=true
           o.signal.addEventListener('abort',()=>{activity.cancelled=true;fail(o.signal.reason)},{once:true})
         })
         if(window.failMesh){window.failMesh=false;activity.retry=true;return new Response('',{status:503})}
        }
        if(window.rejectNext&&String(u).includes('bark_01_Diffuse')){activity.failures++;return new Response('',{status:503})}
        return f(u,o)
      }
    })()""")
    warnings = []
    p.on(
        "console",
        lambda m: warnings.append(m.text[:250]) if m.type == "warning" else None,
    )
    p.on("pageerror", lambda e: print(e, flush=True))
    p.goto("http://127.0.0.1:5293/?profile")
    for _ in range(2):
        p.wait_for_function(
            "window.testApp && performance.getEntriesByName('cabin.mount').length>=2"
        )
        p.reload(wait_until="domcontentloaded")
    p.wait_for_function("window.cabin?.metrics().full", timeout=90000)
    assert p.evaluate(
        "activity.aborted>0 && performance.getEntriesByName('cabin.mount').length>=2"
    )
    p.evaluate("""()=>{window.saved=cabin.inspect().r;testApp(false)}""")
    p.wait_for_function("!window.cabin && !window.startup")
    p.evaluate("""()=>{activity.dispose.push({...saved.info.memory,programs:saved.info.programs.filter(p=>p.program).length})
        window.saved=null;window.rejectNext=true;testApp(true)}""")
    p.wait_for_selector("[role=alert] button")
    p.evaluate("window.rejectNext=false")
    expected = p.errors.copy()
    assert all("bark_01_Diffuse" in e and "503" in e for e in expected), expected
    p.errors.clear()
    p.locator("[role=alert] button").click()
    p.wait_for_function("window.cabin?.metrics().full", timeout=90000)
    p.evaluate("testApp(false)")
    p.wait_for_function("!window.cabin")
    p.evaluate("""async()=>{
      const {start}=await import('/src/core.ts')
      document.querySelector('#root').innerHTML='<canvas></canvas><aside hidden></aside><div class="tea-actions" hidden><button></button><button></button></div>'
      const el=tag=>document.createElement(tag)
      window.mountScene=()=>{window.t=performance.now();window.stopScene=start(document.querySelector('canvas'),document.querySelector('aside'),el('span'),el('button'),el('button'),el('button'),el('span'),e=>activity.warnings.push(e))}
      mountScene();stopScene();stopScene()
    }""")
    for mode in ["compile", "loading", "full", "quality", "abort", "retry"]:
        p.evaluate("mountScene()")
        if mode == "compile":
            p.wait_for_function(
                "window.startup?.report().spans.some(e=>e[0]==='lights')"
            )
        else:
            if mode == "quality":
                p.keyboard.press("p")
            p.wait_for_function("window.cabin?.metrics().completed>0", timeout=90000)
            if mode != "loading":
                p.wait_for_function("cabin.metrics().full")
        if mode in ["abort", "retry", "full"]:
            p.wait_for_function("cabin.pond()?.fish", timeout=60000)
            p.evaluate(
                """mode=>{
             window.holdMesh=mode==='abort';window.failMesh=mode==='retry'
             window.pond=cabin.pond();pond.fish.start()
             const {cam}=cabin.inspect()
             cabin.control.preset(1)
             cam.position.set(2,1,-2.5);cam.lookAt(2,-.68,-3.9)
            }""",
                mode,
            )
            if mode == "abort":
                p.wait_for_function("activity.held")
            else:
                p.wait_for_function("pond.fish.ready&&pond.stats().drawn>0")
                assert p.evaluate("pond.stats().failed.length===0")
                p.evaluate("activity.before=pond.stats()")
        data = p.evaluate(
            """mode=>{
          const r=window.cabin?.inspect().r,ms=performance.now()-t,stats=window.cabin?.metrics()
          const handles=r?.info.programs.map(p=>p.program),gl=r?.getContext()
          stopScene();stopScene()
          const result={mode,ms,stats,...r?.info.memory,internal:r?.info.programs.map(p=>p.type),programs:handles?.filter(p=>gl.isProgram(p)).length,clean:!window.cabin&&!window.startup&&!document.querySelector('[data-ready]')}
          if(window.pond){result.pool=pond.stats();window.pond=null}
          activity.dispose.push(result);return result
        }""",
            mode,
        )
        print(
            mode,
            round(data["ms"]),
            data.get("geometries"),
            data.get("textures"),
            data.get("programs"),
            flush=True,
        )
        assert data["clean"] and not data.get("pool", {}).get("items")
        assert not any(data.get(k) for k in ["geometries", "textures", "programs"]), (
            data
        )
    p.wait_for_timeout(500)
    info = p.evaluate("activity")
    info.update(expected=expected, errors=p.errors, warningsGL=warnings)
    (out / "remount.json").write_text(
        json.dumps(info, indent=2, ensure_ascii=False), encoding="utf8"
    )
    assert info["retry"] and info["cancelled"]
    assert not p.errors and not info["warnings"], info
    b.close()
