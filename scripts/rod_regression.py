"""在 05.A 独立目录中复用旧版验收脚本。"""

from rod_check import *

out = Path("artifacts/05-A-R1")
import runpy

pond_check.C = out
if sys.argv[1] == "mount":
    runpy.run_path("scripts/pond_mount.py")
elif sys.argv[1] == "actions":
    del sys.argv[1:]
    runpy.run_path("scripts/pond_regression.py")
else:
    import pond_visual

    pond_visual.dest = out / "pond"
    pond_visual.dest.mkdir(exist_ok=True)
    with sync_playwright() as pw:
        b = browser(pw, "xe")
        for port in [5293, 5295]:
            pond_visual.lab(b, port)
        b.close()
