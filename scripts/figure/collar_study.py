"""五种头颈动作和五个局部镜头。以胸椎为参照，保持同一焦距。"""

import sys, base64
from verify import browser, sync_playwright, url, Path

d = Path("artifacts/05-A-study/collar") / sys.argv[1]
d.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    b = browser(pw, "mx")
    p = b.new_page(viewport=dict(width=900, height=652))
    p.goto(url + "body-lab.html?model=angler&clean", wait_until="networkidle")
    p.wait_for_function("!!window.studio")
    for name, pose, turn in [
        ("stand", 0, 0),
        ("bow", 16, 0),
        ("turn", 0, 55),
        ("raise", 2, 0),
        ("lean", 5, 0),
    ]:
        for i in range(5):
            data = p.evaluate(
                """async ([pose,turn,i])=>{const s=studio
            await s.show({pose,turn,t:0,view:0})
            const {cam,renderer,draw}=s,c=s.r.pos("Neck")
            c.y-=.021;c.z+=.032
            const d=c.clone().fromArray([[0,0,1],[-1,0,0],[0,0,-1],[-1,.26,1],[0,1,0]][i])
            cam.fov=12;cam.up.set(0,1,0);if(i===4)cam.up.set(1,0,0)
            cam.position.copy(c).add(d.setLength(.31/2/Math.tan(Math.PI/30)))
            cam.lookAt(c);cam.updateProjectionMatrix();draw()
            const data=renderer.domElement.toDataURL('image/jpeg',.97)
            cam.up.set(0,1,0);return data}""",
                [pose, turn, i],
            )
            (d / f"{name}-{i}.jpg").write_bytes(base64.b64decode(data.split(",")[1]))
    b.close()
