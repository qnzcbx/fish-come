"""带内部阶段计时的单独诊断轮，和主对照分开。"""

import sys

from cabin_bench import browser, page, run, sync_playwright

name = sys.argv[1]
with sync_playwright() as pw:
    b = browser(pw, "xe")
    for i, q in enumerate(["high", "high", "low"]):
        p = page(b)
        run(
            p,
            int(sys.argv[2]),
            "profile/" + name + "/" + str(i),
            "xe",
            q,
            seconds=10 if i > 0 else 0,
            args="&profile",
        )
        p.close()
    b.close()
