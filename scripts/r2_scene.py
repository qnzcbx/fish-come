"""从钓具实验室驱动正式相机、手臂与室外场景，使用同一姿态和视角对照。"""

from rod_visual import page, browser, setup, sync_playwright, settle, shot, save
from pathlib import Path
import sys

out = Path("artifacts/05-A-R2")

views = {
    "window": 0,
    "left": [1.53, 1.47, 0.46, -0.12, 1.44, -2.1, 44],
    "root": [0.42, 0.51, -0.93, -0.18, 0.32, -2.16, 47],
    "fork": [0.98, 1.68, -0.81, 0.03, 1.62, -2.18, 47],
    "crown": [2.45, 3.46, -0.72, 0.15, 3.83, -2.48, 58],
    "leaf": [1.46, 2.32, -0.78, 1.38, 2.17, -2.16, 47],
    "bank": [2.52, 1.52, -2.18, 1.1, 1.47, 1.13, 69],
    "far": [2.34, 1.29, -1.98, 2.4, 1.63, -34, 33],
    "water": [1.74, 0.99, -2.68, -1.16, -0.27, -5.2, 50],
}
poses = [
    ("right", 9, 0, -1.19, -0.98),
    ("rightDown", 9, 0, -1.22, -1.15),
    ("leftArm", 5, 4.87, 0.81, -1.14),
    ("leftDown", 5, 1.43, 1.22, -1.15),
    ("raise", 6, 3.07, -1.17, -1.15),
    ("standing", 6, 13.7, -1.2, -1.08),
    ("lower", 8, 1.22, -1.18, -1.15),
    ("fold", 12, 4.7, 0.92, -1.14),
    ("walk", 2, 1.45, 0, -1.53),
    ("side", 5, 5.5, 0.33, -1.06),
]


def gallery(p, dest, port, ready=False):
    dest.mkdir(parents=True, exist_ok=True)
    p.set_viewport_size(dict(width=1280, height=720))
    if not ready:
        setup(p, port)
    p.evaluate("""()=>{
    if (!document.querySelector('#fold').hidden) document.querySelector('#fold').click();document.querySelector('#fold').hidden=true
    const after=c.lens.after
    c.lens.after=()=>{after();if(window.aim){cam.rotation.set(aim[1],aim[0],0,"YXZ");cam.updateMatrixWorld()} }
    window.pose=([n,s,y,x])=>{window.aim=null;lab.seek(n,s);if(n===6&&s>13){r.act(w.use.spot);for(let j=0;j<55;j++)r.tick(.08)}
      window.aim=[n===2?cam.rotation.y:y,x];cam.rotation.set(aim[1],aim[0],0,"YXZ");r.tick(.0167)}
    }""")
    for name, *vals in poses:
        p.evaluate("v=>pose(v)", vals)
        settle(p, 2)
        shot(p, dest, name)
        print(name, flush=True)
    p.evaluate(
        """()=>{window.aim=null; lab.seek(0,0);c.lens.after=()=>{if(window.target){cam.position.set(...target);cam.lookAt(...target.slice(3));cam.fov=target[6];cam.updateProjectionMatrix();cam.updateMatrixWorld()}};c.view(0);c.env.preview(10,'clear')}"""
    )
    for key, v in views.items():
        p.evaluate("v=>{window.target=v;a.exterior.invalidate()}", v)
        settle(p, 3)
        shot(p, dest, key)
        print(key, flush=True)
    save(
        dest / "summary.json",
        p.evaluate(
            """()=>{const tree=a.scene.getObjectByName('alder-948');return {metric:c.metrics(),origin:tree.position,wind:c.env.weather.vector,near:cam.near,tree:tree.children.map(v=>[v.geometry.attributes.position.count,v.geometry.index.count])}}"""
        ),
    )
    assert not p.errors, p.errors


def old(p):
    p.goto("http://127.0.0.1:5293/trees.html?sample", timeout=90000)
    p.wait_for_function("!!window.lab", timeout=90000)
    for v in ["fork", "leaf"]:
        for j in range(2):
            p.evaluate("([v,t])=>lab.show('hero',v,'side',t)", [v, 1.6 * j])
            shot(p, out, "lab-" + v + str(j))
    print("旧标本室", p.errors, flush=True)


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = browser(pw, "mx")
        if "baseline-lab" in sys.argv:
            p = page(b)
            old(p)
            p.close()
        p = page(b)
        gallery(p, out / sys.argv[1], int(sys.argv[2]))
        b.close()
