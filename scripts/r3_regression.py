"""沿用生活动作、资源重挂和鱼类测试，隔离本轮输出。"""

from pathlib import Path
import pond_check, runpy, sys

pond_check.C = Path("artifacts/05-A-R3")
if sys.argv[1] == "mount":
    runpy.run_path("scripts/pond_mount.py")
elif sys.argv[1] == "actions":
    del sys.argv[1:]
    runpy.run_path("scripts/pond_regression.py")
elif sys.argv[1] == "phone":
    with pond_check.sync_playwright() as pw:
        b = pond_check.browser(pw, "xe")
        p = pond_check.page(b)
        pond_check.enter(p, "eco", "low", 5295)
        p.keyboard.press("b")
        p.wait_for_function("c.watch.state().phase==='InspectPhone'", timeout=60000)
        # 暂停在真正触屏的那一帧，同时检查按键只派发一次。
        p.evaluate("""()=>{
          window.W=c.watch;window.M=W.inspect();window.tick=W.tick
          window.app=M.device.ui.app
          W.tick=(dt,night)=>{if(W.state().contact!==.5)tick(dt,night)}
          window.project=([x,y])=>{
            const v=M.device.screen.localToWorld(new a.T.Vector3((x/340-.5)*67,(.5-y/720)*142,0)).project(a.cam)
            return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2]
          }
        }""")
        results = []
        for name, x, y, expr in [
            ("thumb", 254, 481, "app.state.page==='shop'"),
            ("index", 170, 678, "app.state.page==='home'"),
        ]:
            version = p.evaluate("app.state.version")
            xy = p.evaluate("xy=>project(xy)", [x, y])
            p.mouse.click(*xy)
            p.wait_for_function("W.state().contact===.5", timeout=15000)
            assert p.evaluate(expr)
            state = p.evaluate(
                "({left:M.arm.root.visible,right:M.grip.held.visible,phase:W.state().phase,tap:W.state().tap,page:app.state.page})"
            )
            assert state["right"] and state["left"] == (name == "index"), state
            p.screenshot(path=pond_check.C / "actions" / f"{name}.jpg")
            results.append(state)
            p.evaluate("tick(.04,false)")
            p.wait_for_function("W.state().phase==='InspectPhone'")
            assert p.evaluate("app.state.version") == version + 1
        p.evaluate("W.tick=tick")
        p.keyboard.press("Escape")
        p.wait_for_function("W.state().phase==='Idle' && !M.body.root.parent")
        pond_check.save(pond_check.C / "actions" / "phone.json", results)
        assert not p.errors, p.errors
        b.close()
else:
    raise ValueError("请选择 actions、phone 或 mount")
