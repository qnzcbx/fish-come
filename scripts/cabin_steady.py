"""同一进程内正反序长采样，避免将不同时段的负载变化算作帧率变化。"""

import json

from cabin_bench import browser, out, page, run, sync_playwright

with sync_playwright() as pw:
    for card in ["mx", "xe"]:
        b = browser(pw, card)
        for q in ["high", "low"]:
            for i, port in enumerate([5295, 5296, 5296, 5295]):
                name = f"steady/{port}/{i}"
                p = page(b)
                run(p, port, name, card, q, seconds=10)
                p.close()
                data = json.loads(
                    (out / name / (card + "-" + q + ".json")).read_text(encoding="utf8")
                )
                frames = [f for f in data["frames"] if 3000 < f - data["gpu"] < 10000]
                print(
                    "末七秒",
                    round((len(frames) - 1) * 1000 / (frames[-1] - frames[0]), 1),
                    "全部完成",
                    dict(data["marks"]).get("cabin.all"),
                    flush=True,
                )
        b.close()
