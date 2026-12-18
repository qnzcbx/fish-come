"""从实际精修模型正交渲染实验室鱼种缩略图。"""

from fish_common import *

try:
    folder = Path("public/assets/fish/plates")
    folder.mkdir(exist_ok=True)
    print(js("lab.state"))
    pick("lod", 1)
    js("lab.manual(true)")
    for i, k in enumerate(ids):
        pick("strip", i)
        data = js("""()=>{
        const {r,camera}=lab
        r.setSize(360,196,false)
        camera.top=.314;camera.bottom=-.314;camera.left=-.58;camera.right=.58
        camera.zoom=1/lab.actors[0].fish.length;camera.updateProjectionMatrix()
        lab.draw()
        return r.domElement.toDataURL('image/webp',.94).split(',')[1]
        }""")
        if not errors:
            (out / (k + ".webp")).write_bytes(base64.b64decode(data))
    if not errors:
        for k in ids:
            (folder / (k + ".webp")).write_bytes((out / (k + ".webp")).read_bytes())
finally:
    done()
