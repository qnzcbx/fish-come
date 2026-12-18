"""连续检查上肢，制作参考、原版、本轮的浏览器并排对照。"""

from verify import browser, sync_playwright, url, save, Path
import sys

root = Path("artifacts/05-A-study/arms")
with sync_playwright() as pw:
    b = browser(pw, "mx")
    p = b.new_page(viewport=dict(width=1671, height=980))
    errors = []
    p.on("pageerror", lambda err: errors.append(str(err)))
    p.goto(url + "artifacts/05-A-study/compare.html#15", wait_until="networkidle")
    for tag, ref, name, offset in [
        ("angler", "12-bilateral-reach", "前伸侧面", 557),
        ("base", "15-bilateral-reach-clay", "白模侧面", 557),
        ("standing", "01-character", "全身正面", 557),
        ("angler", "12-bilateral-reach", "前伸正面", 0),
    ]:
        files = [
            "../../tasks/assets/character/" + ref + ".png",
            "arms/baseline/" + tag + ".jpg",
            "arms/final/" + tag + ".jpg",
        ]
        p.evaluate(
            """async ({files,name,offset})=>{
          document.body.style='display:flex;margin:0; padding:0;max-width:none'
          document.body.innerHTML=''
          for(let i=0;i<3;i++){
            const frame=document.createElement('section'),im=new Image()
            frame.style='width:557px;height:980px;overflow:hidden;text-align:center;line-height:39px'
            frame.textContent=[files[0].split('/').pop().slice(0,2)+' 号参考图','修改前','本轮'][i]+'　·　'+name
            im.style='display:block;max-width:none;width:1672px;height:941px;margin-left:-'+(i===0 && name==='全身正面'?0:offset)+'px'
            im.src=files[i]
            frame.append(im)
            document.body.append(frame)
            await im.decode()
          }
        }""",
            dict(files=files, name=name, offset=offset),
        )
        p.screenshot(
            path=str(root / (tag + ("-front" if not offset else "-side") + ".jpg")),
            quality=98,
        )

    if "--shots" not in sys.argv:
        p.set_viewport_size(dict(width=680, height=383))
        p.goto(
            url + "body-lab.html?clean&model=base&view=40&pose=0",
            wait_until="networkidle",
        )
        p.wait_for_function("!!window.studio")
        motion = {}
        for tag, pose in [
            ("idle", 0),
            ("bend", 0),
            ("watch", 16),
            ("reach", 1),
            ("abduct", 2),
        ]:
            rec = p.evaluate(
                """async ([tag,pose])=>{
                const s=studio
                await s.show({pose,side:'R',bend:0,view:pose===2?33:40})
                const names=Object.keys(s.r.delta).filter(k=>/^(Clav|Scapula|Upper|Elbow|Fore|Roll|Hand|D)/.test(k))
                const prev={},pt=s.cam.position.clone(),pts=[],frames=[]
                const skin=s.meshes.filter(m=>['Arms','Biceps','Body'].includes(m.name))
                for(let i=0;i<=180;i++){
                    const t=(i/30+(pose===2?2:3))%6
                    if(tag==='bend')document.getElementById('bend').value=String(39*(1-Math.cos(i*Math.PI/90)))
                    s.advance(t);s.draw()
                    let max=0,d=0,k=0
                    for(const name of names){
                        const q=s.r.delta[name]
                        if(i)max=Math.max(max,prev[name].angleTo(q)*180/Math.PI)
                        prev[name]=q.clone()
                    }
                    for(const m of skin)for(let j=0;j<m.geometry.attributes.position.count;j+=19){
                        m.getVertexPosition(j,pt).applyMatrix4(m.matrixWorld)
                        if(i)d=Math.max(d,pts[k].distanceTo(pt)*1000)
                        pts[k++]=pt.clone()
                    }
                    frames.push([i,t,max,d,s.state.radial.R,s.state.radial.L])
                    if(i%10===0)await new Promise(r=>requestAnimationFrame(r))
                }
                return {columns:['frame','t','deg','mm','radialR','radialL'],frames}
            }""",
                [tag, pose],
            )
            motion[tag] = rec
            print(
                tag,
                len(rec["frames"]),
                max(r[2] for r in rec["frames"]),
                max(r[3] for r in rec["frames"]),
                flush=True,
            )
            assert all(0 <= row[2] < 14 and 0 <= row[3] < 85 for row in rec["frames"])
            save(root / "final" / "motion.json", motion)
    b.close()
    assert not errors, errors
