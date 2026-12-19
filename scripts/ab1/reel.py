"""生活实验室多机位；不在定步采样中统计实时帧率。"""

from lab import *


def reel(b, role, mode):
    p = visit(b, mode, role)
    d = out / role / mode
    print(role, mode, flush=True)
    if mode.endswith("Watch"):
        views = ["watch", "quarter"]
        for i in range(23):
            shoot(p, d / str(i), i / 10 if i <= 13 else 1.71 + (i - 13) / 10, views)
        shoot(p, d, 1.03, ["front", "right", "top", "back", "arm", "eye", "watch"])
    elif mode.endswith("Tap"):
        for i in range(16):
            shoot(p, d / str(i), 1.25 + (i + 1) * 0.05, ["phone", "high"])
    elif mode.endswith("Phone"):
        for cm in [22, 28, 32]:
            p.evaluate("n=>daily.A.phone.setDistance(n/100)", cm)
            shoot(p, d / str(cm), 1.1, ["phone", "right", "eye", "quarter"])
        p.evaluate("daily.A.phone.setDistance(.28)")
        for i in range(20):
            shoot(
                p,
                d / ("move" + str(i)),
                i / 10 if i < 11 else 1.79 + (i - 10) * 0.1,
                ["phone", "quarter"],
            )
    else:
        for i in range(36):
            shoot(p, d / ("move" + str(i)), (i + 1) / 10, ["paper", "high"])
        for i, u in enumerate([0.72, 1.18, 1.37, 1.68, 1.84, 2.04, 2.43, 3.42]):
            shoot(p, d / str(i), u, ["eye", "paper", "right", "high"])
        # 来回拖动后同一帧的全骨架与夹点应一致。
        value = p.evaluate(
            """()=>{const read=()=>{daily.go(1.68);return Object.values(daily.a.bones).flatMap(b=>b.matrixWorld.elements).concat(daily.setup.paper.corner.toArray())};const a=read();daily.go(3.55);daily.go(.04);const b=read();return Math.max(...a.map((v,i)=>Math.abs(v-b[i])))}"""
        )
        print("时间轴最大复位误差", value)
        assert value < 1e-6
    assert not p.errors, p.errors
    p.close()


with sync_playwright() as pw:
    b = browser(pw, "xe")
    for role in ["balanced", "tall"]:
        for mode in sys.argv[1:] or [
            "seatWatch",
            "standWatch",
            "seatPhone",
            "standPhone",
            "seatTap",
            "standTap",
            "next",
            "prev",
        ]:
            reel(b, role, mode)
    run(b, "rodWatch", "balanced")
    b.close()
