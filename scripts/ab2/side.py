"""同一正交尺度下核对历史前伸、看表、握机两侧的整条骨链。"""

import sys

sys.path.insert(0, "scripts/ab1")
from lab import *

dest = Path("artifacts/05-A-R7-AB-2/side")


def shot(p, path, legacy):
    path.mkdir(parents=True, exist_ok=True)
    data = p.evaluate(
        """async legacy=>{
 const T=await import('/node_modules/three/build/three.module.js');
 const lab=legacy?studio:daily,r=legacy?lab.renderer:lab.r;
 const center=legacy?lab.r.pos('UpperR'):lab.a.bones.UpperR.getWorldPosition(new T.Vector3());
 center.x=legacy?0:lab.A.group.position.x;
 center.y-=.17;center.z+=legacy?.205:-.205;
 const camera=new T.OrthographicCamera(-.55,.55,.48,-.48,.01,8);
 camera.layers.enable(2);
 r.setScissorTest(false);r.setSize(770,672,false);
 return [1,-1].map(sign=>{
 camera.position.copy(center);camera.position.x+=sign*(legacy? -2:2);camera.lookAt(center);
 r.render(lab.scene,camera);
 return r.domElement.toDataURL('image/jpeg',.95).split(',')[1]
 });
 }""",
        legacy,
    )
    for view, item in zip(["right", "left"], data):
        (path / (view + ".jpg")).write_bytes(base64.b64decode(item))


if __name__ == '__main__':
    with sync_playwright() as pw:
        b = browser(pw, "xe")
        for role in ["balanced"] if "fast" in sys.argv else ["balanced", "tall"]:
            p = page(b)
            p.goto(
                url
                + "body-lab.html?clean&pose=1&model="
                + ("angler" if role == "balanced" else role)
            )
            p.wait_for_function("!!window.studio", timeout=40000)
            p.evaluate(
                "studio.renderer.setAnimationLoop(null);studio.advance(0);studio.draw()"
            )
            shot(p, dest / role / "reach", True)
            p.close()
            for case in ["standWatch", "seatWatch", "standPhone", "seatPhone"]:
                p = visit(b, case, role)
                d = dest / role / case
                shoot(p, d, 1.1, ["eye", "quarter", "top"])
                p.evaluate("daily.go(1.1,'quarter')")
                shot(p, d, False)
                for i in range(28):
                    p.evaluate("i=>daily.go(i/10,'quarter')", i)
                    shot(p, d / str(i), False)
                print(role, case, p.errors, flush=True)
                assert not p.errors
                p.close()
        b.close()
