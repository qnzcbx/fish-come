"""无渲染的腕点与触屏轨迹测试。"""

from session import *

with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--disable-gpu", "--disable-webgl"])
    p = b.new_page()
    p.route(
        "**/cpu-test",
        lambda route: route.fulfill(
            body="<title>骨骼测试</title>", content_type="text/html"
        ),
    )
    p.goto(url + "cpu-test")
    for role in sys.argv[1:] or ["balanced", "tall"]:
        data = p.evaluate(
            "async id=>(await import('/scripts/r7/grid.js')).check(id)", role
        )
        save(out / "qa" / ("grid-" + role + ".json"), data)
        for k, v in data.items():
            assert max(v["error"]) < 1 and v["maxTouch"] < 1 and not v["spikes"], (
                role,
                k,
                v["spikes"][:3],
            )
            print(
                role,
                k,
                v["error"],
                round(v["maxTouch"], 3),
                len(v["spikes"]),
                v["spikes"][:6],
                v["screen"][::3],
            )
    b.close()
