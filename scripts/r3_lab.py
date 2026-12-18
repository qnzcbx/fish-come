"""在独立上半身棚拍场景切换外景机位和实际钓竿动作。"""

from r2_wind import capture
from pond_check import browser, page, sync_playwright, save
from pathlib import Path
import sys

d = Path("artifacts/05-A-R3") / sys.argv[1]
d.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    b = browser(pw, "xe")
    p = page(b)
    p.set_viewport_size(dict(width=840, height=720))
    p.on(
        "console",
        lambda m: print(m.text[:400], flush=True) if m.type == "error" else None,
    )
    p.goto("http://127.0.0.1:5293/body-lab.html")
    p.wait_for_function("!!window.lab", timeout=30000)
    p.screenshot(path=d / "panel.jpg")
    # 合并裁片的同位异 UV 点，逐边检查左右袖窿是否确由两片布共享。
    mesh = p.evaluate("""()=>{
 const b=lab.body,g=b.mesh.geometry,ix=g.index.array,links=Array.from({length:g.attributes.position.count},(_,i)=>i)
 const find=i=>links[i]===i?i:links[i]=find(links[i])
 for(const [i,j] of b.seams)links[find(i)]=find(j)
 const edge=(i,j)=>[find(i),find(j)].sort().join('/'),counts=new Map()
 for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
 const e=edge(ix[i+j],ix[i+(j+1)%3]);counts.set(e,(counts.get(e)||0)+1)}
 return {vertices:links.length,faces:ix.length/3,seams:b.seams.length,
 edges:b.sides.map(s=>s.edge.slice(1).map((j,k)=>counts.get(edge(s.edge[k],j))))}
 }""")
    save(d / "structure.json", mesh)
    assert mesh["edges"] == [[2] * 32] * 2, mesh
    p.evaluate("document.querySelector('aside').hidden=true")

    def shot(key, **o):
        capture(
            d,
            key,
            p.evaluate(
                "o=>{lab.show(o);return lab.renderer.domElement.toDataURL('image/jpeg',.95)}",
                o,
            ),
        )
        print(key, flush=True)

    for i in [0, 8, 1, 2, 3, 4]:
        shot("v" + str(i), view=i)
    for i in [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]:
        shot("p" + str(i), view=8, pose=i, t=4.75 if i >= 8 else 0)
    for j in [1, 2, 3]:
        shot("m" + str(j), pose=0, view=8, mode=j, bones=j == 1)
    p.set_viewport_size(dict(width=960, height=480))
    for v in [5, 6, 7]:
        shot("eye" + str(v), pose=7 if v == 5 else 9, t=5, view=v, sun=1, mode=0)
    if "film" in sys.argv or "still" in sys.argv:
        p.set_viewport_size(dict(width=672, height=522))
        for key, pose, view, secs in (
            []
            if "still" in sys.argv
            else [("front", 8, 8, 14), ("lift", 2, 0, 4), ("twist", 4, 8, 4)]
        ):
            for v in [1, 0]:
                target = d / (key + str(v))
                target.mkdir(exist_ok=True)
                p.evaluate(
                    "o=>lab.show(o)",
                    dict(view=view, pose=pose, version=v, t=0, sun=0, mode=0),
                )
                for i in range(6 * secs):
                    capture(
                        target,
                        i,
                        p.evaluate(
                            "t=>{lab.seek(t);return lab.renderer.domElement.toDataURL('image/jpeg',.92)}",
                            i / 6,
                        ),
                    )
                print(key, v, flush=True)
        for name, o in [
            ("back", dict(view=1, pose=0, sun=0)),
            ("side", dict(view=2)),
            ("high", dict(view=4)),
            ("neutral", dict(view=0)),
            ("bend", dict(view=8, pose=8, t=3.52)),
            ("wait", dict(view=8, pose=9, t=4)),
        ]:
            for v in [1, 0]:
                shot(name + str(v), version=v, **o)
        p.evaluate("lab.show({pose:0,view:8,t:0})")
        p.evaluate("document.querySelector('aside').hidden=false")
        p.click("#next")
        assert abs(float(p.input_value("#seek")) - 1 / 60) < 0.001
        p.click("#prev")
        p.click("#play")
        p.wait_for_timeout(400)
        p.click("#play")
        assert float(p.input_value("#seek")) > 0
        p.select_option("#version", index=1)
        assert p.evaluate("!lab.body.root.visible")
        p.select_option("#version", index=0)
        before = p.evaluate("lab.cam.position.toArray()")
        p.mouse.move(410, 260)
        p.mouse.down()
        p.mouse.move(514, 247, steps=5)
        p.mouse.up()
        assert p.evaluate("lab.cam.position.toArray()") != before
    assert not p.errors, p.errors
    b.close()
