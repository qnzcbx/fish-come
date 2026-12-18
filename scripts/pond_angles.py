"""不同方向观察同一尾主动觅食的鱼，不移除遮挡物，不改变个体位置。"""

from pond_check import *

folder = C / "angles"
folder.mkdir(exist_ok=True)
with sync_playwright() as pw:
    b = browser(pw, "xe")
    p = page(b)
    enter(p, "eco", port=5293)
    p.wait_for_function("c.pond()?.ready")
    p.evaluate("window.aqua=c.pond();window.wild=aqua.wild")
    move(p, [2, 29.5, -18.5, 2, -1, -18.51, 59])
    shot(p, folder, "over")
    for i, k in [(1, "depth"), (2, "habitat")]:
        p.evaluate("i=>{aqua.config.debug=i;aqua.config.preview=true}", i)
        settle(p)
        shot(p, folder, k)
    p.evaluate("aqua.config.debug=0;aqua.config.preview=false")
    move(p, "shoal")
    shot(p, folder, "shoal")
    p.wait_for_function("aqua.fish.ready")
    for kind in ["ginbuna", "dojou"]:
        p.evaluate("aqua.config.paused=false")
        p.wait_for_function(
            """k=>{
    const f=wild.fish.find(f=>{
     const p=f.body.pos,s=aqua.basin.sample(p.x,p.z)
     return f.kind===k&&s.grass<.7&&(k==='dojou'||(f.body.state.action==='feed'&&f.body.state.age>.6&&s.grass>.015&&p.y-s.bottom<.25))
    })
    if(!f)return false
    window.actor=f;aqua.config.paused=true
    return true
  }""",
            arg=kind,
            timeout=90000,
        )
        save(
            folder / (kind + ".json"),
            p.evaluate(
                "({state:actor.body.save(),area:aqua.basin.sample(actor.body.pos.x,actor.body.pos.z)})"
            ),
        )
        for i, theta in enumerate([0.17, 3.32, -0.55, 2.54]):
            p.evaluate(
                """theta=>{
    const b=actor.body,p=b.pos,y=b.state.yaw+theta,cam=a.cam,d=actor.L*1.47
    cam.position.set(p.x+Math.sin(y)*d,Math.min(-.657,p.y+.37*d),p.z+Math.cos(y)*d)
    cam.position.y=Math.min(-.648,Math.max(aqua.basin.floor(cam.position.x,cam.position.z)+.04,cam.position.y))
    cam.fov=51;cam.updateProjectionMatrix();cam.lookAt(p)
   }""",
                theta,
            )
            settle(p, 9 if not i else 3)
            shot(p, folder, kind + str(i))
            print(kind, i, flush=True)
    assert not p.errors, p.errors
    b.close()
