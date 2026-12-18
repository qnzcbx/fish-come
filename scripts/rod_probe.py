from rod_check import *

out = Path("artifacts/05-A-R1")

folder = out / "probe"
folder.mkdir(exist_ok=True)


def start(p, port=5293):
    p.on(
        "console",
        lambda m: (
            print(m.text[:1100], flush=True) if m.type in ["warning", "error"] else None
        ),
    )
    p.on("pageerror", lambda m: print(m, flush=True))
    enter(p, "eco", port=port)
    p.wait_for_function("c.rod?.()&&c.pond?.()")
    p.evaluate("""()=>{
 c.env.preview(10,"clear")
 window.r=c.rod(); window.cam=a.cam; window.t=r.t;window.w=c.walk
 c.lens.before=()=>0
 window.go=s=>{for(let j=0;j<Math.round(s*60);j++){w.tick(1/60,0,0,false);r.tick(1/60)}}
 window.rack=()=>{w.stage(.92,2.41);cam.lookAt(.245,1.23,2.31)}
 window.bank=sit=>{w.stage(...(sit?[2.47,-1.95,true]:[1.61,-1.81,false]));cam.rotation.set(-.235,0,0,"YXZ")}
 window.command=()=>w.act()
 window.inspectRod=()=>{
 const h=r.hands?.right,A=h?.arm,v=h?.local.clone()
 return [r.state().phase,w.state().target,r.pivot.toArray(),A&&A.wrist.localToWorld(v).distanceTo(r.pivot),A?.report,h?.shoulder.toArray(),r.hands?.left.arm.report,t.float.toArray(),t.errors()]
 }
 }""")


def sample(p, name, js):
    print(name, p.evaluate("()=>{" + js + ";return inspectRod()}"), flush=True)
    settle(p, 2)
    shot(p, folder, name)


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = browser(pw, "mx")
        p = page(b)
        start(p)
        for n, j in [
            ("rack", "rack()"),
            ("reach", "command();go(.8)"),
            ("grip", "go(.49)"),
            ("take", "go(.44)"),
            ("carry", "go(.8)"),
            ("door", "w.stage(1.2,3.5);cam.lookAt(1.3,1.2,5);go(.7)"),
            ("bench", "bank(false);cam.lookAt(2.47,0,-1.9);go(.3)"),
            ("seat", "command();go(2)"),
            ("extend", "command();go(1.2)"),
            ("rig", "go(10.8)"),
            ("held", "go(2)"),
            ("dip", "command();go(1.3)"),
            ("wait", "go(6)"),
            ("down", "cam.rotation.x=-.63;go(.3)"),
            ("up", "cam.rotation.x=.16;go(.3)"),
        ]:
            sample(p, n, j)
        b.close()
