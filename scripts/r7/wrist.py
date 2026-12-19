from session import *

with sync_playwright() as pw:
    b = browser(pw, "xe")
    for model in sys.argv[1:] or ["balanced", "tall"]:
        p = start(b, model)
        dest = out / "wrist" / model
        data = {}
        for name, cmd in [
            ("desk", ""),
            ("bank", "F.stage(2.47,-1.95,true)"),
            ("standing", "F.stage(2.7,2.32)"),
            ("night", "c.view(0,true);c.env.update(.06)"),
        ]:
            p.evaluate(
                "()=>{W.cancel(true);"
                + cmd
                + ";cam.rotation.x=-.24;step(.05,5);W.toggle()}"
            )
            d = p.evaluate("""()=>{const rows=[],prev={},v=new T.Vector3;for(let i=0;i<19;i++){
    step();const b=A.band,q=b.getWorldQuaternion(new T.Quaternion())
    const normal=v.set(0,0,1).applyQuaternion(q)
    const at=b.localToWorld(new T.Vector3(0,0,.029)),dir=cam.position.clone().sub(at)
    const jump=Object.entries(a.bones).map(([n,o])=>{const err=prev[n]?.angleTo(o.quaternion)??0;prev[n]=o.quaternion.clone();return [n,Math.round(err*57.3)]}).sort((x,y)=>y[1]-x[1])[0]
    const rel=a.rig.delta.ForeL.clone().invert().multiply(a.state.limbs.L.q)
    rows.push({angle:Math.round(Math.atan2(rel.y,rel.w)*360/Math.PI),...status7(),jump,height:at.y,range:dir.length(),cos:normal.dot(dir.normalize())})
   }return rows}""")
            print(
                name,
                d[-1]["phase"],
                d[-1]["height"],
                d[-1]["range"],
                d[-1]["cos"],
                max([i["jump"] for i in d], key=lambda j: j[1]),
                flush=True,
            )
            data[name] = d
            for v in ["eye", "side"]:
                photo(p, dest / (name + "-" + v + ".jpg"), v)
        save(dest / "wrist.json", data)
        p.close()
    b.close()
