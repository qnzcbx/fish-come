"""双卡并按不同顺序运行同期基线，以独立浏览器上下文测试启动。"""

from pond_check import *
import cabin_bench

cabin_bench.out = B
views["crowd"] = [2, 5, -6, 2, -0.61, -6.1, 104]
with sync_playwright() as pw:
    for card in ["mx", "xe"]:
        b = browser(pw, card)
        for q in ["high", "low"]:

            def test(stage, mode, keys, n, extra=""):
                if not (B / mode / stage / (card + "-" + q + ".json")).exists():
                    bench(b, card, q, stage, mode, keys, n, extra)

            stages = ["base", "terrain", "B2", "water", "fish", "eco"]
            for stage in stages if q == "high" else reversed(stages):
                test(
                    stage,
                    "perf",
                    [
                        "window",
                        "back",
                        "bank",
                        "shoal",
                        "lilies",
                        "dusk",
                        "night",
                        "rain",
                    ],
                    24,
                )
            for stage in ["eco", "base"]:
                test(stage, "repeat", ["window", "bank", "shoal", "lilies"], 36)
            for n in [50, 100, 200]:
                test(
                    "eco",
                    "stress/" + str(n),
                    ["shoal", "crowd", "beds"],
                    24,
                    "&count=" + str(n),
                )
            if card == "mx" and q == "high":
                for stage in ["flat", "fullres", "water"]:
                    test(stage, "optics", ["shoal", "beds"], 30)
            for i in range(3):
                for port in [5295, 5296] if i == 1 else [5296, 5295]:
                    name = f"pair/{port}/{i}"
                    p = page(b)
                    for hot in [False, True]:
                        if not (
                            B
                            / name
                            / (card + "-" + q + ("-warm" if hot else "") + ".json")
                        ).exists():
                            cabin_bench.run(p, port, name, card, q, hot)
                    p.close()
        b.close()
