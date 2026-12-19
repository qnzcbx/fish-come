"""正常时钟的生产预览与定步连续翻书各用一个独立页面。"""

import sys, math, statistics

sys.path.insert(0, "scripts/r7")
from session import *

out = Path(os.environ.get("R7_OUTPUT", "artifacts/05-A-R7-AB-1")) / "qa"


def check(p, role):
    def pose():
        return p.evaluate("[W.state().phase,L.p.paper.spread]")

    def click(sign):
        xy = p.evaluate(
            """sign=>{const pt=L.p.book.localToWorld(new T.Vector3(.187*sign,.03,.121)).project(cam);return [(1+pt.x)*640,(1-pt.y)*360,F.use.picker.pick(pt.x,pt.y)?.id]}""",
            sign,
        )
        print("拾取", xy, flush=True)
        assert xy[2] == ("next" if sign > 0 else "prev")
        p.mouse.click(*xy[:2])

    p.evaluate('L.begin("prev")')
    assert pose() == ["Idle", 0]
    p.evaluate('L.begin("next");until("Read");L.sip()')
    rows = [pose()]
    for sign, target in [(1, 2), (1, 2), (-1, 1), (-1, 0), (-1, 0)]:
        current = pose()
        hand = p.evaluate("a.bones.HandR.getWorldPosition(new T.Vector3()).toArray()")
        click(sign)
        if target == current[1]:
            assert pose() == current
            continue
        delta = p.evaluate(
            "p=>a.bones.HandR.getWorldPosition(new T.Vector3()).distanceTo(new T.Vector3(...p))",
            hand,
        )
        assert delta < 0.005, (delta, pose())
        assert pose()[0] == "Reach", pose()
        p.evaluate("until('Read');step()")
        assert pose() == ["Read", target]
        rows.append([*pose(), delta])
    p.keyboard.press("Escape")
    p.evaluate("step(.1,16)")
    assert pose() == ["Idle", 0]
    p.evaluate("L.begin('next');step(.1,6);W.cancel();step(.1,13)")
    assert pose() == ["Idle", 0]
    p.evaluate("L.begin('next');step(.1,17);W.cancel();step(.1,35)")
    assert pose() == ["Idle", 1], pose()
    p.evaluate("L.begin('prev');step(.1,17);dispatchEvent(new Event('blur'));step()")
    assert pose() == ["Idle", 1], pose()
    p.keyboard.press("b")
    p.evaluate("until('InspectPhone')")
    p.evaluate(
        "Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));step()"
    )
    assert pose() == ["Idle", 1]
    for _ in range(3):
        p.evaluate(
            "W.toggle('phone');step(.1,4);W.toggle();step(.1,18);W.cancel();step(.1,12)"
        )
        assert pose() == ["Idle", 1]
    assert not p.errors, p.errors
    save(out / (role + "-chain.json"), rows)
    print(role, rows, flush=True)


def timing(p, role):
    gpu = p.evaluate(
        """()=>{const g=r.getContext();return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}"""
    )
    assert "Iris" in gpu
    result = dict(gpu=gpu)
    p.evaluate(
        """()=>{window.bench=(n)=>new Promise(done=>{const rows=[];c.lens.restore=()=>{const m=c.metrics();rows.push([performance.now(),m.calls,m.triangles,m.completed,W.state().phase]);if(rows.length>n){c.lens.restore=undefined;done(rows)}}})}"""
    )
    p.evaluate("bench(15)")
    for name, key in [("watch", "t"), ("phone", "b"), ("page", "")]:
        if key:
            p.keyboard.press(key)
        else:
            p.evaluate("L.begin('next')")
        rows = p.evaluate("bench(32)")
        d = [b[0] - a[0] for a, b in zip(rows, rows[1:])]
        info = dict(
            fps=round(32000 / sum(d), 2),
            p95=round(sorted(d)[30], 2),
            frames=rows[-1][3] - rows[0][3],
            calls=round(statistics.mean(r[1] for r in rows[1:])),
        )
        print(role, name, info, flush=True)
        assert any(row[4] != "Idle" for row in rows)
        result[name] = {**info, "rows": rows}
        p.evaluate("W.cancel(true);c.view(0)")
        p.evaluate("bench(3)")
    assert not p.errors, p.errors
    save(
        out / (role + ("-repeat" if "repeat" in sys.argv else "") + "-fps.json"), result
    )


with sync_playwright() as pw:
    b = browser(pw, "xe")
    if "timing" in sys.argv:
        for role in ["balanced", "tall"]:
            p = start(b, role, "low", "http://127.0.0.1:5284/", False)
            p.evaluate("F.stage(2.47,-1.95,true)")
            p.wait_for_function("c.pond()?.fish?.ready", timeout=80000)
            p.evaluate("c.view(0)")
            timing(p, role)
            p.close()
            time.sleep(4)
    else:
        for role in sys.argv[1:] or ["balanced", "tall"]:
            p = start(b, role)
            check(p, role)
            p.close()
    b.close()
