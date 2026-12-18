"""05.A 的同机位采样，基线服务来自修改前的独立生产构建。"""

from pond_check import *
import pond_check, cabin_bench

out = Path("artifacts/05-A")
pond_check.B = cabin_bench.out = out
views["rack"] = [1.45, 1.35, 2.52, 0.19, 1.08, 2.31, 68]
if __name__ == "__main__":
    stage = sys.argv[1]
    with sync_playwright() as pw:
        for card in ["mx", "xe"]:
            b = browser(pw, card)
            if card == "mx":
                capture(
                    b,
                    stage,
                    ["window", "rack", "bank"],
                    5296 if stage == "base" else 5295,
                )
            for q in ["high", "low"]:
                bench(b, card, q, stage, "initial", ["window", "rack", "bank"], 24)
            b.close()
