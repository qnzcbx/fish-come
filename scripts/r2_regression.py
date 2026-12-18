"""沿用生活动作、资源重挂和鱼类测试，隔离本轮输出。"""

from pathlib import Path
import pond_check, runpy, sys

pond_check.C = Path("artifacts/05-A-R2")
if sys.argv[1] == "mount":
    runpy.run_path("scripts/pond_mount.py")
elif sys.argv[1] == "actions":
    del sys.argv[1:]
    runpy.run_path("scripts/pond_regression.py")
else:
    raise ValueError("请选择 actions 或 mount")
