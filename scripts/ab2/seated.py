"""同机位记录历史姿态 05、09 与复用前伸后的上臂。"""

from side import *

name = sys.argv[1]
assert name != "seatedOld", "保留原始坐姿"
base = dest.parent / name
with sync_playwright() as pw:
    b = browser(pw, "xe")
    for role in ["balanced", "tall"]:
        p = page(b)
        p.route_web_socket("**/*", lambda ws: None)
        p.goto(
            url
            + "body-lab.html?clean&pose=5&model="
            + ("angler" if role == "balanced" else role)
        )
        p.wait_for_function("!!window.studio", timeout=40000)
        p.evaluate("studio.renderer.setAnimationLoop(null)")
        for id in [5, 9, 23]:
            d = base / role / str(id)
            p.evaluate("id=>studio.show({pose:id,view:0,t:0})", id)
            info = p.evaluate("""()=>{
    const {r,scene}=studio,rows=[];
    for(let i=0;i<=36;i++){
      studio.advance(i/6);
      const row={};
      for(const s of ['L','R']){
        for(const bone of ['Hand','Upper','Fore','D23','Clav'])row[bone+s]=r.pos(bone+s).toArray();
      }
      scene.traverse(m=>{if(m.isSkinnedMesh&&m.morphTargetDictionary&&['Shirt','Arms'].includes(m.name))row[m.name]=Object.fromEntries(Object.entries(m.morphTargetDictionary).map(([k,j])=>[k,m.morphTargetInfluences[j]]))})
      rows.push(row)
    }
    return rows}""")
            save(d / "joint.json", info)
            print(
                role,
                id,
                [
                    (k, [round(x * 1000) for x in info[0][k]])
                    for k in ["UpperR", "ForeR", "HandR"]
                ],
                info[0].get("Arms"),
                flush=True,
            )
            for mode in (0, 1):
                p.evaluate("mode=>studio.show({pose:" + str(id) + ",t:0,mode})", mode)
                shot(p, d / ("clay" if mode else "cloth"), True)
        assert not p.errors, p.errors
        p.close()
    b.close()
