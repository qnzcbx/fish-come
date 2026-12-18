"""同机位重放旧版与新版，连续帧直接从渲染提交点读取。"""

from rod_visual import *
from base64 import b64decode

folder = Path("artifacts/05-A-R1")


def photos(p, dest, port, ready=False):
    label = dest.name
    if not ready:
        setup(p, port)
        p.evaluate("document.getElementById('fold').click()")
    p.evaluate("document.getElementById('fold').hidden=true")

    def snap(name, js):
        p.evaluate(js)
        settle(p, 3)
        shot(p, dest, name)
        print(name, flush=True)

    if "site" not in sys.argv and "hands" not in sys.argv:
        for n, s, v, key in [
            (0, 1.28, 0, "take"),
            (1, 1, 0, "carry"),
            (1, 1, 12, "palm"),
            (9, 0, 0, "wait"),
            (9, 0, 12, "wrap"),
            (9, 0, 13, "thumb"),
            (9, 0, 16, "arm"),
            (9, 0, 15, "cuff"),
            (5, 1.32, 0, "pull"),
            (5, 1.32, 18, "elbow"),
            (9, 0, 17, "seat"),
        ]:
            snap(key, f"lab.seek({n},{s});lab.select({v})")
    if "hands" in sys.argv:
        snap("pull", "lab.seek(5,1.32);lab.select(0)")
        snap("elbow", "lab.seek(5,1.32);lab.select(18)")
    if "site" not in sys.argv and label != "before":
        snap("guide", "lab.seek(5,12);lab.select(0)")
        for j, sec in enumerate([1.39, 5.78, 10.11]):
            snap(f"pin{j}", f"lab.seek(5,{sec});lab.select(19)")
            snap(f"back{j}", "lab.focus(2.84,.24,.88)")
        snap("sleeve", "lab.select(20)")
        snap("debug", "lab.select(19);document.getElementById('points').click()")
        snap(
            "lower",
            "document.getElementById('points').click();lab.select(0);lab.seek(8,1.36)",
        )
        snap(
            "stand",
            "lab.seek(6,13.7);r.act(w.use.spot);for(let i=0;i<54;i++)r.tick(.08)",
        )
    if "hands" in sys.argv:
        assert not p.errors
        return
    p.evaluate(
        """()=>{window.view=[1.22,1.12,-1.16,2.63,.04,-2.16];lab.seek(0,0);lab.select(0);const after=c.lens.after;c.lens.after=()=>{after();cam.position.set(...view.slice(0,3));cam.lookAt(...view.slice(3));cam.updateMatrixWorld()};c.env.preview(10,'clear');a.scene.traverse(o=>{if(o.isDirectionalLight)window.sun=o})}"""
    )
    snap("bank", "window.view=[1.22,1.12,-1.16,2.63,.04,-2.16]")
    snap("west", "window.view=[-.79,1.19,6.45,-1.35,.74,1.17]")
    snap("west2", "window.view=[-1.64,1.19,3.5,-2.01,-.25,2.6]")
    snap("off2", "sun.shadow.intensity=0")
    snap("off", "window.view=[-.79,1.19,6.45,-1.35,.74,1.17]")
    print(p.evaluate("sun.shadow.camera.projectionMatrix.toArray()"))
    assert not p.errors, p.errors


if __name__ == "__main__":
    label = sys.argv[1]
    dest = folder / label
    dest.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        b = browser(pw, "mx")
        p = page(b)
        port = int(sys.argv[2])
        photos(p, dest, port)
        b.close()
