"""同页交替暂停水域更新，仅在窗前量出逻辑模拟开销。岸边段连续运行，保留全段原始帧时间。"""

from pond_check import *
from statistics import median
import time


def report(ts):
    frames = sorted(b - a for a, b in zip(ts, ts[1:]))
    return [
        len(frames),
        median(frames),
        frames[int(len(frames) * 0.95)],
        max(frames),
        1000 * len(frames) / (ts[-1] - ts[0]),
    ]


with sync_playwright() as pw:
    for card, q in [("mx", "high"), ("xe", "low")]:
        b = browser(pw, card)
        p = page(b)
        enter(p, "eco", q)
        p.wait_for_function("c.pond()?.ready")
        p.evaluate("window.aqua=c.pond();window.runPond=aqua.update")
        data = {"intervals": []}
        for enabled in [True, False, False, True] * 2:
            p.evaluate("enabled=>aqua.update=enabled?runPond:()=>{}", enabled)
            settle(p)
            frames = p.evaluate(measure, 20)
            data["intervals"].append([enabled, frames])
            print(card, "窗前", enabled, report([f[0] for f in frames]), flush=True)
        move(p, "bank")
        p.wait_for_function("aqua.fish.ready")
        start = p.evaluate("samples.frames.length")
        t = time.monotonic()
        while time.monotonic() - t < 40:
            p.wait_for_timeout(5000)
            snap = p.evaluate(
                "({time:performance.now(),...c.metrics(),...aqua.stats()})"
            )
            data.setdefault("snapshots", []).append(snap)
        ts = data["bank"] = p.evaluate("i=>samples.frames.slice(i)", start)
        data["summary"] = report(ts)
        print(card, "岸边", data["summary"], flush=True)
        data["errors"] = p.errors
        save(B / "sustained" / (card + "-" + q + ".json"), data)
        assert not p.errors, p.errors
        b.close()
