"""镜头距离、垂直视野、灯光、画幅完全固定，便于前后对齐。"""

from verify import browser, sync_playwright, url, Path, save
import base64, sys

d = Path("artifacts/05-A-study/shoulder") / (
    sys.argv[1] if len(sys.argv) > 1 else "final"
)
d.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    b = browser(pw, "mx")
    page = b.new_page(viewport=dict(width=1672, height=941))
    page.goto(url + "body-lab.html?model=base&view=29&clean", wait_until="networkidle")
    page.wait_for_function("!!window.studio")

    def capture(file, **opts):
        data = page.evaluate(
            """async o=>{await studio.show(o);return studio.renderer.domElement.toDataURL('image/jpeg',.97)}""",
            opts,
        )
        (d / (str(file) + ".jpg")).write_bytes(base64.b64decode(data.split(",")[1]))

    for i in [0, 2, 14, 16, 1]:
        capture(i, pose=i, t=0, view=29)
        if i == 0:
            save(
                d / "proportions.json",
                page.evaluate("""()=>{
        const s=studio, mm=v=>v.toArray().map(x=>+(x*1000).toFixed(2))
        const points=Object.fromEntries(['Eye','Head','Neck','ClavL','UpperL','ForeL','HandL','Hips','ShinL','FootL'].map(n=>[n,mm(s.r.pos(n))]))
        const q=s.cam.position.clone(),edge=Array(6).fill(0)
        const heights=[1500,1460,1420,1380,1340,1300]
        let highest=0,tip=0
        for(const m of s.meshes.filter(m=>/^(Crown|Body|Biceps|Neckline)/.test(m.name)))for(let i=0;i<m.geometry.attributes.position.count;i++){
            m.getVertexPosition(i,q).applyMatrix4(m.matrixWorld)
            const [x,y,z]=mm(q)
            highest=Math.max(highest,y)
            if(Math.abs(x-172)<5)tip=Math.max(tip,y)
            heights.forEach((h,j)=>{if(Math.abs(h-y)<6)edge[j]=Math.max(edge[j],x)})
        }
        return {points,highest,tip,heights,edge}
        }"""),
            )
    capture("mid", pose=2, t=3.25870813)
    capture("light", pose=0, t=0, light=4)
    page.set_viewport_size(dict(width=660, height=940))
    page.wait_for_function("studio.renderer.domElement.width===660")
    capture("full", pose=0, view=0, light=0)
    capture("training", mode=2)
    capture("three", view=8, mode=0)
    b.close()
