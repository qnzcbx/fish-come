"""调用原手部与鱼类验收脚本，仅重定向本轮输出。"""

import cabin_bench
from pond_check import C, browser, sync_playwright

cabin_bench.out = C
import cabin_regression

with sync_playwright() as pw:
    b = browser(pw, "mx")
    cabin_regression.fish(b)
    cabin_regression.life(b)
    b.close()

# 原脚本默认写入 04-A，先把公共模块输出定位到当前阶段。
import sys
import runpy

sys.argv.extend(["prod", "mx"])
import fish_common

fish_common.out = C / "fish"
runpy.run_path("scripts/fish-verify.py")
