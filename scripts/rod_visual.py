"""第一人称与独立观察机位来自同一正式场景。"""

from rod_check import *


def setup(p, port):
    p.on("pageerror", lambda e: print(str(e), flush=True))
    p.on(
        "console",
        lambda m: print(m.text[:700], flush=True) if m.type == "error" else None,
    )
    p.goto(f"http://127.0.0.1:{port}/rod-lab.html?profile&no-flash", timeout=90000)
    p.wait_for_function("!!window.rodLab", timeout=90000)
    p.evaluate(
        "window.c=cabin;window.a=c.inspect();window.r=c.rod();window.w=c.walk;window.t=r.t;window.lab=rodLab;window.cam=a.cam"
    )
    settle(p)


def gallery(p, dest):
    dest.mkdir(exist_ok=True)
    shot(p, dest, "lab")
    p.evaluate(
        "document.querySelector('#fold').click();document.querySelector('#fold').hidden=true"
    )

    def snap(name, code=""):
        p.evaluate("()=>{" + code + "}")
        settle(p, 2)
        shot(p, dest, name)
        print(name, flush=True)

    for i, n in enumerate(
        [
            "wait",
            "pole",
            "grip",
            "joint",
            "cord",
            "line",
            "float",
            "lead",
            "hook",
            "above",
            "left",
            "right",
            "palm",
            "back",
            "fingers",
            "cuff",
            "arm",
            "bench",
        ]
    ):
        snap(n, f"lab.select({i})")
    snap("air-float", "lab.select(6);lab.seek(7,1.6)")
    snap("air-lead", "lab.select(7)")
    snap("air-hook", "lab.select(8)")
    snap("rack", "lab.select(0);lab.seek(0,0)")
    snap("packed", "lab.select(1);lab.seek(1,.7)")
    snap("close", "lab.select(14);lab.seek(0,1.28)")
    snap("hand", "lab.select(0);lab.seek(0,1.28)")
    snap("assist", "lab.seek(5,1.25)")
    snap("rig", "lab.seek(5,4.62)")
    snap("hang", "lab.seek(7,1.6)")
    snap("look-down", "lab.seek(9,0);cam.rotation.x=-.68")
    snap("look-up", "cam.rotation.x=.13")
    snap("surface", "lab.select(6);lab.focus(.3,-.32,.62)")
    snap(
        "rod-debug",
        "lab.select(16);lab.seek(9,0);document.getElementById('points').click()",
    )
    snap("restore", "document.getElementById('points').click();lab.select(0)")
    snap(
        "standing",
        "lab.seek(6,6.3);r.act(w.use.spot);for(let i=0;i<100;i++)r.tick(.07)",
    )
    snap("dark", "lab.seek(9,0);c.env.preview(22,'clear')")
    snap("dusk", "c.env.preview(18.5,'clear')")
    snap("rain", "c.env.preview(10,'heavy')")
    snap(
        "pull",
        "c.env.preview(10,'clear');lab.mode.selectedIndex=2;lab.select(1);lab.seek(14,2.8)",
    )
    snap("blank", "lab.isolate(true);lab.seek(9,0);lab.select(1)")
    snap("wrap", "lab.select(2)")
    snap("storage", "lab.select(1);lab.seek(1,.3)")
    snap("wire", "lab.select(3);document.getElementById('wire').click()")
    assert not p.errors, p.errors


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = browser(pw, "xe")
        p = page(b)
        setup(p, int(sys.argv[1]) if len(sys.argv) > 1 else 5293)
        gallery(p, out / (sys.argv[2] if len(sys.argv) > 2 else "study"))
        b.close()
