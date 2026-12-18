"""浏览器专项验收。页面启动时注入延迟和失败，以真实就绪事件触发操作。"""

import json

from cabin_bench import browser, out, page, sync_playwright

root = out / "actions"
root.mkdir(exist_ok=True)
log = {}


def record(k, v):
    log[k] = v
    (root / "regression.json").write_text(
        json.dumps(log, ensure_ascii=False, indent=2), encoding="utf8"
    )
    print(k, str(v)[:95], flush=True)


def wait(s):
    try:
        p.wait_for_function(s, timeout=60000)
    except Exception:
        print(
            s,
            p.errors,
            p.evaluate(
                "[window.cabin?.watch.state(),window.cabin?.walk.state(),window.requests,document.body.innerText]"
            ),
        )
        raise


def snap(name):
    p.screenshot(path=root / (name + ".jpg"), quality=90)


def life(b):
    global p
    p = page(b)
    url = "http://127.0.0.1:5295/?profile&no-flash&test="
    p.add_init_script("""(()=>{
      const arg=new URLSearchParams(location.search).get('test'),f=fetch
      window.requests={arm:0,leaf:0,bark:0}
      window.fetch=async(u,opt)=>{
        if(String(u).endsWith('arm.bin')){
          if(++requests.arm<3&&arg==='retry')return new Response('',{status:503})
          await new Promise(ok=>setTimeout(ok,1800))
        }
        if(String(u).endsWith('bark-Diffuse.webp')&&arg==='storm'){
          requests.bark++
          return new Response('',{status:503})
        }
        if(String(u).endsWith('sprays.webp')&&arg==='phone'){
          requests.leaf++
          return new Response('',{status:503})
        }
        return f(u,opt)
      }
      const ob=new MutationObserver(()=>{
        if(!document.querySelector('canvas[data-ready]'))return
        ob.disconnect()
        const {command,walk,env,inspect}=cabin,cam=inspect().cam
        window.immediate=[performance.now(),!!cabin.watch.life,cabin.metrics().remaining]
        if(arg==='watch'||arg==='retry')command('KeyT')
        if(arg==='phone')command('KeyB')
        if(['cup','pot','next'].includes(arg))walk.use.run(walk.use.targets.find(t=>t.id===arg))
        if(arg==='stand')walk.act()
        if(arg==='storm'){env.preview(21,'heavy');command('KeyP')}
        if(['left','right','back'].includes(arg))cam.rotation.set(-.18,{left:1.55,right:-1.55,back:Math.PI}[arg],0,'YXZ')
        immediate.push(document.querySelector('.notice')?.textContent)
      })
      ob.observe(document,{subtree:true,attributes:true,attributeFilter:['data-ready']})
    })()""")
    for test, phase in {
        "watch": "InspectWatch",
        "phone": "InspectPhone",
        "cup": "Hold",
        "pot": "Pour",
        "next": "Turn",
        "retry": "InspectWatch",
    }.items():
        if test == "phone":
            net = p.context.new_cdp_session(p)
            net.send("Network.enable")
            net.send(
                "Network.emulateNetworkConditions",
                {
                    "offline": False,
                    "latency": 120,
                    "downloadThroughput": 2000000,
                    "uploadThroughput": 500000,
                },
            )
        p.goto(url + test)
        if test == "retry":
            wait("document.querySelector('.notice').textContent.includes('未能')")
            p.keyboard.press("t")
        wait("window.cabin?.watch.state().phase==='" + phase + "'")
        result = p.evaluate(
            '[immediate,requests,cabin.watch.state().phase,performance.getEntriesByType("resource").filter(e=>e.name.includes("Leaf001")).length]'
        )
        record(test, result)
        assert (
            not result[0][1]
            and result[0][3]
            and result[1]["arm"] == (3 if test == "retry" else 1)
        )
        if test == "phone":
            assert result[1]["leaf"] == 2 and result[3] == 2
            net.detach()
        if test == "next":
            wait("cabin.watch.state().phase==='Read'")
        snap(test)
        p.keyboard.press("Escape")
        wait("cabin.watch.state().phase==='Idle'")
    for test in ["right", "left", "back", "stand", "storm"]:
        p.goto(
            url + test
            if test != "storm"
            else "http://127.0.0.1:5293/environment-lab.html?q=low&no-flash&test=storm"
        )
        wait("window.immediate && cabin.metrics().completed>=4")
        if test == "storm":
            wait(
                "cabin.metrics().night && cabin.env.weather.rain>.6 && cabin.metrics().quality"
            )
            wait("""()=>{let valid=false
                cabin.inspect().scene.traverse(o=>{
                    if(o.material?.map?.name?.includes('bark_01_Diffuse')&&o.material.normalMap?.name?.includes('bark_01_nor_gl'))valid=o.material.map.image.width===1024})
                return valid&&requests.bark===2}""")
            snap(test)
            p.evaluate("cabin.command('KeyP');cabin.env.preview(10,'clear')")
            wait(
                "!cabin.metrics().quality && !cabin.metrics().night && cabin.metrics().full"
            )
            for w, h in [(640, 960), (1920, 800), (1280, 720)]:
                p.set_viewport_size({"width": w, "height": h})
                wait(f"Math.abs(cabin.inspect().cam.aspect-{w / h})<.001")
                snap("resize-" + str(w))
        elif test == "stand":
            wait("cabin.walk.state().posture==='standing'")
            walk()
        else:
            snap(test)
        record(test, p.evaluate("[immediate,cabin.camera(),cabin.metrics()]"))
    record("errors", p.errors)
    assert not p.errors
    p.close()


def walk():
    def move(x, z, a, y, c):
        p.evaluate(
            """v=>{let cam=cabin.inspect().cam
        Object.assign(cabin.walk.p,{x:v[0],z:v[1]});cam.position.set(v[0],1.65,v[1]);cam.lookAt(...v.slice(2))}""",
            [x, z, a, y, c],
        )
        p.wait_for_timeout(350)

    move(4.83, 4.04, 5.533, 0.858, 4.043)
    p.mouse.click(640, 360)
    wait("cabin.watch.state().phase==='Dial'")
    wait("cabin.watch.state().phase==='Idle' && cabin.watch.life.p.radio.data.on")
    record("radio", p.evaluate("cabin.watch.life.p.radio.data"))
    move(4.43, 0.58, 5.53, 1, 0.17)
    snap("shelf")
    move(3.45, 1.34, 5.1, 0.7, 1.3)
    snap("bed")

    def step(d):
        return p.evaluate(
            """d=>{const {walk,inspect}=cabin;inspect().cam.rotation.set(0,0,0,'YXZ')
        for(let i=0;i<42;i++)walk.tick(.05,0,d,false)
        walk.stop();return walk.state().z}""",
            d,
        )

    move(1.14, 3.42, 1.14, 1, 5)
    blocked = step(1)
    assert blocked < 5
    move(1.14, 3.42, 1.14, 1, 5)
    p.evaluate("cabin.walk.use.run(cabin.walk.use.targets.find(t=>t.kind==='door'))")
    wait("cabin.walk.use.values.door===1")
    outside = step(1)
    snap("outside")
    inside = step(-1)
    record("door", [blocked, outside, inside])
    assert outside > 5.5 and inside < 4.5
    p.evaluate("cabin.view(0)")
    snap("return")


def fish(b):
    global p
    p = page(b)
    p.goto("http://127.0.0.1:5295/fish-lab.html")
    wait("window.lab?.state.ready")
    for key, i in [("modes", 3), ("count", 5), ("mix", 1), ("lod", 0)]:
        p.evaluate(
            """([k,i])=>{let el=document.getElementById(k)
        if(el.tagName==='SELECT'){el.selectedIndex=i;el.dispatchEvent(new Event('change'))}
        else el.children[i].click()}""",
            [key, i],
        )
        wait("lab.state.ready")
    wait("lab.actors.length===200")
    p.wait_for_timeout(1300)
    snap("fish")
    record("fish", p.evaluate("[lab.actors.length,lab.pool.counts,lab.r.info.memory]"))
    record(
        "fish-dispose",
        p.evaluate("()=>{lab.dispose();return [lab.pool.counts,lab.r.info.memory]}"),
    )
    assert not p.errors, p.errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = browser(pw, "mx")
        fish(b)
        life(b)
        b.close()
