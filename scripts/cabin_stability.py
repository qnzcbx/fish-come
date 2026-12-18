"""单页连续运行，先预热两处机位，再往返五十次。"""

import json
import time

from cabin_bench import browser, out, page, sync_playwright

with sync_playwright() as pw:
    b = browser(pw, "mx")
    p = page(b)
    p.goto("http://127.0.0.1:5295/?profile")
    p.wait_for_function("window.cabin?.metrics().full", timeout=120000)
    session = p.context.new_cdp_session(p)
    for view in [7, 0]:
        p.evaluate("i=>cabin.view(i)", view)
        p.wait_for_timeout(3000)
    t = time.monotonic()
    rows = []
    for i in range(61):
        if i:
            p.wait_for_timeout(max(0, 10000 * i - 1000 * (time.monotonic() - t)))
        if i in [0, 30, 60]:
            session.send("HeapProfiler.collectGarbage")
        row = p.evaluate("""()=>{const {r}=cabin.inspect(),g=r.getContext()
        return {...cabin.metrics(),heap:performance.memory.usedJSHeapSize,lost:g.isContextLost(),
        card:g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}}""")
        row.update(seconds=time.monotonic() - t, switches=min(i, 50), errors=p.errors)
        rows.append(row)
        (out / "stability.json").write_text(
            json.dumps(rows, ensure_ascii=False), encoding="utf8"
        )
        if i % 5 == 0:
            print(
                i,
                row["geometries"],
                row["textures"],
                row["programs"],
                row["heap"],
                flush=True,
            )
        assert not row["lost"] and not p.errors and "MX330" in row["card"]
        if i:
            assert row["completed"] > rows[i - 1]["completed"]
        if i < 50:
            p.evaluate("i=>cabin.view(i)", 7 if i % 2 == 0 else 0)
    (out / "soak-frames.json").write_text(
        json.dumps(p.evaluate("samples")), encoding="utf8"
    )
    b.close()
