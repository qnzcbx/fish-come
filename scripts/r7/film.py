"""按照游戏时钟定步采集。每次仅有一个活动页面，离线回放不需要 WebGL。"""

from session import *
import os

titles = "站立平视 站立低头 左右肩部 自然行走 跨门槛与台阶 岸边入座 双腿与搭膝 窗前坐姿 起身 查看腕表 取出手机 食指点按 拿杯 饮茶与放回 提壶倒茶 向后翻页 向前翻页 中断恢复 钓具交接 夜间看表 岸边看表 收起手机".split()


def record(b, role, mobile_only=False):
    if os.getenv("R7_MOVEMENT"):
        time.sleep(10)
    p = start(b, role, film=False)
    p.evaluate("F.stage(2.47,-1.95,true)")
    p.wait_for_function("c.pond()?.fish?.ready", timeout=80000)
    p.evaluate("c.view(0)")
    p.evaluate(Path("scripts/r7/stage.js").read_text("utf8"))
    p.evaluate("r.setPixelRatio(1);r.setSize(768,432,false)")
    base = out / "film" / role
    retake = os.getenv("R7_WRIST")
    movement = os.getenv("R7_MOVEMENT")
    meta = (
        json.loads((base / "frames.json").read_text("utf8"))
        if retake or movement or mobile_only
        else {}
    )

    def take(k, n, setup="", move="", skip=3):
        code = (
            "()=>{"
            + setup
            + ";return [F.seat,F.busy,F.focus()?.id,W.state().phase,R.state().phase]}"
        )
        print(role, k, p.evaluate(code), time.strftime("%H:%M:%S"), flush=True)
        key = str(k)
        if k == 19:
            p.wait_for_function("!!R.hands", timeout=10000)
        if k == 6:
            assert p.evaluate("F.busy")
        if k == 9:
            assert p.evaluate("F.busy")
        rows = []
        views = ["eye"]
        if role != "r3" and k != 19:
            views += ["side"]
            if 10 <= k <= 17 or k >= 20:
                views += ["close"]
        for i in range(n):
            row = p.evaluate(
                "i=>{"
                + move
                + f";step(.05,{skip});return {{...status7(),rod:R.state().phase,x:F.p.x,z:F.p.z}}}}",
                i,
            )
            json.dumps(row, allow_nan=False)
            rows.append(row)
            for v in views:
                photo(p, base / key / v / f"{i}.jpg", v)
        print(
            rows[-1]["phase"],
            rows[-1]["seat"],
            rows[-1]["rod"],
            round(rows[-1]["z"], 2),
            flush=True,
        )
        meta[key] = dict(name=titles[k - 1], views=views, rows=rows, ms=skip * 50)
        save(base / "frames.json", meta)

    stand = "F.stage(2.59,2.84);cam.rotation.set(-.15,0,0,'YXZ');step(.05,9)"
    desk = "c.view(0);step(.05,4);"

    def wrist():
        take(10, 12, desk + "W.toggle()", "if(i===7)W.cancel()")
        take(
            20,
            12,
            "c.view(0,true);c.env.update(.06);step(.05,4);W.toggle()",
            "if(i===7)W.cancel()",
        )
        take(
            21,
            12,
            desk
            + 'F.stage(2.47,-1.95,true);cam.rotation.set(-.24,0,0,"YXZ");step();W.toggle()',
            "if(i===7)W.cancel()",
        )

    def phone():
        take(11, 21, desk + 'W.toggle("phone")', skip=1)
        xy = p.evaluate(
            """()=>{const v=W.inspect().device.screen.localToWorld(new T.Vector3((251/340-.5)*67,(.5-482/720)*142,0)).project(cam);return [(1+v.x)*640,(1-v.y)*360]}"""
        )
        p.mouse.click(*xy)
        take(12, 13, skip=1)
        assert p.evaluate("W.inspect().device.ui.app.state.page") == "shop"
        take(22, 16, "W.toggle('phone')", skip=1)
        take(
            18,
            12,
            desk + 'W.toggle("phone")',
            "if(i===4)W.cancel();if(i===7)W.toggle();if(i===9)W.cancel()",
        )

    if mobile_only:
        phone()
        assert not p.errors, p.errors
        p.close()
        return
    if retake and not movement:
        wrist()
        assert not p.errors, p.errors
        p.close()
        return
    if not retake or movement:
        take(1, 1, stand)
        take(2, 5, "", "cam.rotation.x=-.35-i*.297")
        take(3, 9, "", "cam.rotation.y=1.42*Math.sin(i*Math.PI/4);cam.rotation.x=-1.28")
        take(
            4,
            10,
            stand + ";cam.rotation.x=-.86;ctl.axes(0,-1)",
            "if(i===6)ctl.axes(0,0)",
        )
        take(
            5,
            12,
            'c.view(0,false,true,true);F.stage(1.1,4.64);cam.rotation.set(-.83,Math.PI,0,"YXZ");step(.05,12);ctl.axes(0,-1)',
            "if(i===10)ctl.axes(0,0)",
        )
        take(
            6,
            12,
            "ctl.axes(0,0);F.stage(1.61,-1.81);const b=c.site.bench;cam.lookAt(b.x,b.y+b.height,b.z);cam.updateMatrixWorld();F.act()",
        )
        take(7, 5, "", "cam.rotation.x=-.34-i*.297")
        take(8, 6, desk, "cam.rotation.x=[-.24,-.32,-.4,-.45,-.51,-.64][i]")
        take(9, 15, desk + "cam.rotation.x=-.04;step();F.act()", skip=2)
        if not movement:
            wrist()
            take(13, 13, desk + 'L.begin("cup")')
            take(14, 21, "L.sip()", "if(i===12)W.cancel()", 4)
            take(15, 35, desk + 'L.begin("pot")', "", 4)
            take(16, 22, desk + 'L.begin("next")')
            take(17, 22, desk + 'L.begin("prev")')
    phone()
    rack = "F.stage(.90,2.4);cam.lookAt(.245,1.24,2.31);cam.updateMatrixWorld();F.act()"
    take(19, 25, desk + rack, "if(i===12){" + rack + "}", 4)
    assert not p.evaluate("!!R.hands")
    assert not p.errors, p.errors
    p.close()


with sync_playwright() as pw:
    b = browser(pw, "xe")
    for role in sys.argv[1:] or ["balanced", "tall", "r3"]:
        record(b, role, mobile_only=bool(os.getenv("R7_MOBILE")))
    # 改变取样间隔时重拍其他角色的手机片段，保证逐帧同步。
    if os.getenv("R7_MOVEMENT"):
        for role in ["tall", "r3"]:
            if role not in sys.argv[1:]:
                record(b, role, mobile_only=True)
    b.close()
