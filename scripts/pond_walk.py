"""使用正式按键和逐帧视角跟随走完双向路线，不改玩家位置或时间。"""

import os, base64

os.environ["B_OUT"] = "artifacts/04-C/walk"
os.environ["B_URL"] = "http://127.0.0.1:5293/?hour=10"
from b_common import p, go, shot, save, finish, out
from cabin_bench import init

p.add_init_script("(" + init + ")()")
p.add_init_script("""(()=>{
  const gl=WebGL2RenderingContext.prototype,fn=gl.fenceSync
  let x=1e4,z=1e4
  window.film=[]
  gl.fenceSync=function(...args){
   if(window.filming){
    const s=cabin.walk.state(),a=cabin.pond()?.stats()
    if(Math.hypot(s.x-x,s.z-z)>.75||a?.alarmed>window.fears){
     x=s.x;z=s.z;window.fears=a?.alarmed??0
     film.push([x,z,performance.now(),window.fears,this.canvas.toDataURL('image/jpeg',.87)])
    }
   }
   return fn.apply(this,args)
  }
})()""")
log = {"gpu": go(), "legs": []}


def state():
    return p.evaluate("cabin.walk.state()")


def aim(x, y, z):
    p.evaluate("a=>cabin.inspect().cam.lookAt(...a)", [x, y, z])


def wait(expr):
    p.wait_for_function("()=>" + expr, timeout=90000)


def step(name, route):
    start = p.evaluate("cabin.metrics()")
    print(name, flush=True)
    p.evaluate(
        """route=>{
        const {cam}=cabin.inspect()
        const track=window.track=[]
        window.ended=false
        let i=0,stuck=0,frame=-1
        function head(){
            const s=cabin.walk.state(),m=cabin.metrics()
            if(m.frames===frame){requestAnimationFrame(head);return}
            frame=m.frames
            track.push([performance.now(),s.x,s.z,s.ground,cam.position.y,s.speed,m.reflections])
            if(Math.hypot(s.x-route[i][0],s.z-route[i][1])<.115){i++;stuck=0}
            if(i===route.length||++stuck>450){
                dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}))
                window.ended=i===route.length?'ok':'stuck '+i
                return
            }
            cam.rotation.y=Math.atan2(s.x-route[i][0],s.z-route[i][1])
            cam.rotation.x=-.18
            requestAnimationFrame(head)
        }
        head()
    }""",
        route,
    )
    p.keyboard.down("w")
    try:
        wait("window.ended")
    finally:
        p.keyboard.up("w")
    wait("cabin.walk.state().speed===0")
    end = p.evaluate("cabin.metrics()")
    result = p.evaluate("ended")
    log["legs"].append(
        dict(
            name=name,
            route=route,
            start=start,
            end=end,
            track=p.evaluate("track"),
            result=result,
        )
    )
    save("route", log)
    print(result, state(), flush=True)
    assert result == "ok"


def act(target):
    assert state().get("target") == target, state()
    p.keyboard.press("e")
    wait("!cabin.walk.busy&&!cabin.walk.state().busy")


try:
    p.wait_for_timeout(4400)
    assert p.evaluate("document.querySelector('aside').hidden")
    shot("window")
    p.evaluate("window.filming=true")
    first = p.evaluate("cabin.camera()")
    act("chair")
    shot("standing")
    step("indoor", [[1.3, 3.1], [1.168, 3.6]])
    aim(1.32, 1.16, 5)
    act("door")
    assert state()["values"]["door"] == 1
    shot("door-open")
    step("down", [[1.18, 4.18], [1.18, 5.42], [1.14, 6.61]])
    aim(1.13, 0.15, 5.32)
    shot("steps-player")
    trail = p.evaluate("cabin.site.trail")
    step("west", trail[3:16] + [[2.02, -1.87]])
    aim(2, -0.59, -8)
    shot("fishing")
    p.evaluate("window.filming=false")
    aim(2, -0.61, -3.76)
    log["quiet"] = []
    for i in range(10):
        p.wait_for_timeout(900)
        log["quiet"].append(
            p.evaluate(
                "[cabin.pond().stats(),Math.max(...cabin.pond().wild.fish.map(f=>f.fear))]"
            )
        )
        shot("quiet" + str(i))
    log["film"] = []
    for i, frame in enumerate(p.evaluate("film")):
        (out / ("walk" + str(i) + ".jpg")).write_bytes(
            base64.b64decode(frame.pop().split(",")[1])
        )
        log["film"].append(frame)
    p.keyboard.press("n")
    shot("fishing-night")
    p.keyboard.press("n")
    step("east", trail[15:29] + [[1.16, 6.66]])
    aim(1.15, 0.95, 5.07)
    shot("return")
    step("up", [[1.16, 5.6], [1.175, 4.27], [1.18, 3.52]])
    aim(0.75, 1.18, 4.28)
    act("door")
    assert state()["values"]["door"] == 0
    step("desk", [[2.36, 2.35]])
    aim(1.9, 0.72, 1.39)
    act("chair")
    assert state()["posture"] == "seated"
    assert max(abs(x - y) for x, y in zip(first, p.evaluate("cabin.camera()"))) < 1e-6
    shot("reseated")
    for leg in log["legs"]:
        if leg["name"] in ["down", "up"]:
            for y in [-0.0015, -0.1425, -0.2835]:
                assert any(abs(a[3] - y) < 1e-6 for a in leg["track"])
    log["complete"] = True
finally:
    log["events"] = p.evaluate("cabin.walk.use.events")
    save("route", log)
    finish()
