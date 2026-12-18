"""生产版同机位对照。每组先空手、后持竿，最后回到空手复核。"""

from rod_check import *
import subprocess


def clocks():
    return subprocess.getoutput(
        "nvidia-smi --query-gpu=timestamp,clocks.gr,temperature.gpu,utilization.gpu --format=csv"
    )


def profile(b, card, q, port=5295, prefix=""):
    p = page(b)
    enter(p, "eco", q, port=port)
    p.wait_for_function("c.rod?.()&&c.pond()?.fish", timeout=90000)
    data = p.evaluate("""()=>{
 const g=a.r.getContext()
 window.r=c.rod();window.t=r.t;window.w=c.walk
 window.sit=()=>{w.stage(c.site.bench.x,c.site.bench.z-.045,true);a.cam.rotation.set(-.235,0,0,'YXZ')}
 window.go=s=>{for(let i=0;i<Math.round(s*20);i++)r.tick(.05)}
 window.equip=()=>{w.stage(.9,2.4);a.cam.lookAt(.245,1.24,2.31);w.act();go(2.6);sit();go(.7);w.act();go(14.8)}
 sit();c.env.preview(10,"clear")
 const buffers=new Set(),textures=new Set(),geos=new Set()
 for(const root of [r.model.root,r.model.rigging.air,a.scene.getObjectByName("bankBench"),a.scene.getObjectByName("rodSlot")]){
 root.traverse(o=>{
 if(!o.geometry)return
 geos.add(o.geometry)
 for(const v of [...Object.values(o.geometry.attributes),o.geometry.index])if(v)buffers.add(v.array.buffer)
 for(const v of Object.values(o.material))if(v?.isDataTexture)textures.add(v)
 })
 }
 return {card:g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),geometry:[...buffers].reduce((n,v)=>n+v.byteLength,0),textures:[...textures].reduce((n,v)=>n+v.image.data.length*4/3,0),geos:geos.size,tri:[...geos].reduce((n,v)=>n+(v.index?.count??v.attributes.position.count)/3,0)}
 }""")
    assert ("MX330" if card == "mx" else "Iris") in data["card"]
    p.wait_for_function("c.pond().fish.ready", timeout=60000)
    data["sets"] = {}
    probe = measure.replace("c.pond?.()?.stats()", "window.r.state()")
    for key, cmd in [
        ("empty", "sit()"),
        ("hold", "equip()"),
        ("waiting", "w.act();go(5)"),
        ("repeat", "r.reset();sit()"),
    ]:
        p.evaluate(cmd)
        settle(p, 8)
        rows = p.evaluate(probe, 42)
        data["sets"][key] = dict(
            frames=rows, device=clocks(), state=p.evaluate("r.state()")
        )
        print(card, q, key, len(rows), rows[-1][8]["phase"], flush=True)
        assert (
            len(rows) > 6
            and rows[-1][8]["phase"]
            == dict(empty="Idle", repeat="Idle", hold="HoldRod", waiting="Waiting")[key]
        )
    data["errors"] = p.errors
    save(
        Path("artifacts/05-A-R1/perf")
        / (prefix + str(port) + "-" + card + "-" + q + ".json"),
        data,
    )
    assert not p.errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        if sys.argv[1:] in (["pair"], ["final"]):
            b = browser(pw, "mx")
            for port in [5297, 5295] if sys.argv[1] == "pair" else [5295]:
                profile(b, "mx", "high", port, sys.argv[1] + "-")
            b.close()
            sys.exit(0)
        for port in [int(n) for n in sys.argv[1:]] or [5297, 5295]:
            for card in ["mx", "xe"]:
                b = browser(pw, card)
                profile(b, card, "high", port)
                b.close()
