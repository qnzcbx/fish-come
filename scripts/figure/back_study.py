"""用同帧双视口检查衬衫过肩。取实际蒙皮后的背部横截面，单位为毫米。"""

import base64, sys
from verify import browser, sync_playwright, url, save, Path

d = Path("artifacts/05-A-study/back") / (sys.argv[1] if len(sys.argv) > 1 else "final")
d.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    b = browser(pw, "mx")
    p = b.new_page(viewport=dict(width=1536, height=1024))
    errors = []
    p.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(url + "body-lab.html?view=28&clean", wait_until="networkidle")
    p.wait_for_function("!!window.studio")
    logs = {}
    for i, t, name in [
        (0, 0, "rest"),
        (1, 0, "reach"),
        (2, 0, "raise"),
        (1, 1.5, "return"),
        (16, 0, "watch"),
    ]:
        for v in [28, 30, 31, 32]:
            data = p.evaluate(
                """async o=>{await studio.show(o);return studio.renderer.domElement.toDataURL('image/jpeg',.97)}""",
                dict(pose=i, t=t, view=v),
            )
            (d / f"{name}-{v}.jpg").write_bytes(base64.b64decode(data.split(",")[1]))
        logs[name] = p.evaluate("""()=>{
            const s=studio,q=s.cam.position.clone(),out={}
            for (const [group,re] of [['skin',/^(Biceps|Body|Neckline)$/],['shirt',/^Shirt$/]]){
            const table={}
            for(const h of [1370,1420,1470]){
                const row={}
                for(let x=0;x<=200;x+=20)row[x]=null
                table[h]=row
            }
            for(const m of s.meshes.filter(m=>re.test(m.name)))for(let i=0;i<m.geometry.attributes.position.count;i++){
                m.getVertexPosition(i,q).applyMatrix4(m.matrixWorld)
                const x=Math.abs(q.x*1000),y=q.y*1000,z=q.z*1000
                const j=Math.round(x/20)*20
                if(z>=0||j>200||Math.abs(x-j)>7)continue
                for(const h of [1370,1420,1470])if(Math.abs(y-h)<7)table[h][j]=Math.max(table[h][j]||0,Math.round(-z*10)/10)
            }
            out[group]=table
            }
            return out
        }""")
    save(d / "sections.json", logs)
    b.close()
    assert not errors, errors
