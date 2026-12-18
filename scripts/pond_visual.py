"""真实引擎画面与连续观察，单独运行，禁止与性能采样并行。"""

from pond_check import *

dest = C / "final"
dest.mkdir(exist_ok=True)


def photos(b):
    p = page(b)
    enter(p, "eco")
    p.wait_for_function("window.cabin?.pond?.()?.ready")
    p.evaluate("window.aqua=c.pond();window.wild=aqua.wild")
    log = {}

    def take(k):
        shot(p, dest, k)
        log[k] = p.evaluate(
            """()=>({time:wild.time,weather:c.env.weather.rain,stats:aqua.stats(),cam:a.cam.position.toArray(),fish:wild.fish.map(f=>[f.id,f.body.state.action,...f.body.pos.toArray(),f.fear,f.body.state.speed,f.body.state.yaw])})"""
        )
        save(dest / "moments.json", log)
        print(k, flush=True)

    for k in views:
        move(p, k)
        if k == "bank":
            p.wait_for_function("aqua.fish.ready")
        take(k)
    for k, v, t, r in [
        ("dawn", "lilies", 5.8, "clear"),
        ("sun", "shoal", 12, "clear"),
        ("cloud", "shoal", 12, "overcast"),
        ("dusk", "bank", 18.3, "clear"),
        ("evening", "lilies", 18.3, "clear"),
        ("night", "window", 22, "clear"),
        ("dark", "bank", 22, "clear"),
        ("light", "lilies", 10, "light"),
    ]:
        move(p, v, t, r)
        take(k)
    move(p, "lilies")
    p.evaluate("c.env.weather.set('heavy',false,4.2)")
    for i in range(12):
        p.wait_for_timeout(390)
        take("rain" + str(i))
    p.wait_for_function("c.env.weather.rain>.68")
    move(p, "lilies", 10, "heavy")
    p.wait_for_timeout(2800)
    take("heavy")
    move(p, "lilies", 10, "after")
    p.wait_for_timeout(3000)
    take("after")
    move(p, "over")
    for i, k in enumerate(["depth", "habitat", "solid", "target"]):
        p.evaluate("i=>{aqua.config.preview=true;aqua.config.debug=i%4}", i + 1)
        if i >= 2:
            move(p, "deep")
        settle(p)
        take(k)
    p.evaluate("aqua.config.preview=false;aqua.config.debug=0")
    move(p, "shoal")
    for k in ("flat", "fullres", "native"):
        p.evaluate(
            "k=>{aqua.config.refraction=k!=='flat';aqua.config.scale=k==='fullres'?1:0}",
            k,
        )
        settle(p)
        take(k)
    for i in range(12):
        p.evaluate(
            "i=>{const cam=a.cam;cam.rotation.x=-.02-i*.108;cam.rotation.y=0;cam.rotation.z=0}",
            i,
        )
        settle(p, 1)
        take("tilt" + str(i))
    move(p, "beds")
    for i in range(9):
        p.wait_for_timeout(300)
        take("pad" + str(i))
    # 只移动相机，鱼保持原位和原方向。觅食镜头等待实际决策发生。
    p.evaluate("""()=>{
 window.pick=k=>wild.fish.filter(f=>f.kind===k&&(k!=='ginbuna'||(f.body.state.action==='feed'&&f.body.state.age>.55))).sort((a,b)=>k==='magoi'?a.body.pos.y-b.body.pos.y:k==='ginbuna'?aqua.basin.sample(b.body.pos.x,b.body.pos.z).grass-aqua.basin.sample(a.body.pos.x,a.body.pos.z).grass:b.L-a.L)[0]
 window.frameFish=(f,m,angle=.06)=>{
 const b=f.body,p=b.pos,y=b.state.yaw+angle
 let dist=m*f.L
 const cam=a.cam;cam.position.set(p.x+Math.sin(y)*dist,Math.min(-.657,p.y+dist*(f.kind==='dojou'?.49:.21)),p.z+Math.cos(y)*dist)
 cam.position.y=Math.min(-.646,Math.max(aqua.basin.floor(cam.position.x,cam.position.z)+.055,cam.position.y))
 cam.fov=51;cam.updateProjectionMatrix();cam.lookAt(p)
 }
 }""")
    for kind in ["ginbuna", "magoi", "motsugo", "dojou"]:
        p.wait_for_function("k=>!!pick(k)", arg=kind, timeout=45000)
        record = p.evaluate(
            """k=>{
   const f=window.actor=pick(k);aqua.config.paused=true;frameFish(f,1.46)
   return [f.id,f.body.state.action,aqua.basin.sample(f.body.pos.x,f.body.pos.z)]
  }""",
            kind,
        )
        log["actor-" + kind] = record
        settle(p, 12)
        take(kind)
        if kind == "magoi":
            p.evaluate("frameFish(actor,2.65,-.45);aqua.config.paused=false")
            for i in range(10):
                p.wait_for_timeout(180)
                take("carp" + str(i))
        p.evaluate("aqua.config.paused=false")
    p.evaluate("""()=>{
 const list=wild.fish.filter(f=>f.kind==='motsugo')
 const n=f=>wild.near(f.body.pos.x,f.body.pos.z,.5).length
 const f=list.sort((a,b)=>n(b)-n(a))[0],p=f.body.pos
 window.alarmPoint=p.clone()
 a.cam.position.set(p.x-.08,Math.min(-.652,p.y+.1),p.z+.92)
 a.cam.lookAt(p);a.cam.fov=64;a.cam.updateProjectionMatrix()
 }""")
    settle(p)
    take("group")
    for i in range(16):
        if i == 1:
            log["affected"] = p.evaluate(
                "aqua.disturb(alarmPoint.x,alarmPoint.z,1.55,1.4)"
            )
        p.wait_for_timeout(160 if i < 8 else 840)
        take("escape" + str(i))
    assert not p.errors, p.errors
    p.close()
    p = page(b)
    enter(p, "eco", "low")
    p.wait_for_function("c.pond()?.ready")
    p.evaluate("window.aqua=c.pond();window.wild=aqua.wild")
    for v in ["window", "shoal", "lilies", "beds"]:
        move(p, v)
        if v != "window":
            p.wait_for_function("aqua.fish.ready")
        take(v + "-low")
    assert not p.errors, p.errors
    p.close()


def lab(b, port):
    p = page(b)
    p.goto(f"http://127.0.0.1:{port}/pond-lab.html")
    p.wait_for_function("window.cabin?.pond()?.fish.ready", timeout=90000)
    p.evaluate("window.c=cabin;window.aqua=c.pond();window.wild=aqua.wild")
    settle(p)
    shot(p, dest, "lab" + str(port))
    p.select_option("#actor", index=12)
    p.click("#follow")
    p.click("#path")
    p.click("#take")
    p.click("#pause")
    p.wait_for_function("aqua.config.paused")
    clock = p.evaluate("wild.time")
    p.click("#step")
    p.wait_for_function("!aqua.config.step")
    assert abs(p.evaluate("wild.time") - clock - 1 / 30) < 1.0e-6
    settle(p, 5)
    shot(p, dest, "follow" + str(port))
    assert p.evaluate(
        "wild.fish[12].controlled && !!aqua.fish.anchors(wild.fish[12].id)"
    )
    p.click("#take")
    p.click("#pause")
    p.click("#shock")
    p.click("#impact")
    p.click("#stim")
    p.select_option("#view", index=5)
    p.select_option("#debug", index=2)
    p.click("#quality")
    p.click("#fold")
    settle(p)
    assert p.evaluate(
        "!wild.fish[12].controlled&&!c.metrics().quality&&aqua.config.debug===2&&document.querySelector('#weather').hidden"
    )
    assert not p.errors, p.errors
    p.close()
    print("通过", port, flush=True)


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = browser(pw, "mx")
        if "lab" not in sys.argv:
            photos(b)
        if "photos" not in sys.argv:
            for port in [5293, 5295]:
                lab(b, port)
        b.close()
