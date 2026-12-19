"""在正式场景操作控制器，采样已蒙皮的前臂与桌沿和裤面间距。"""

import sys

sys.path.insert(0, "scripts/r7")
from session import *

dest = Path("artifacts/05-A-R7-AB-2/game")
measure = """()=>{
const V=T.Vector3,v=new V(),attrs=m=>m.geometry.attributes;
const skin=(m,i)=>m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);
const leg=a.meshes.find(m=>m.name==="Pants");
const map=new Map();
for(let i=0;i<attrs(leg).position.count;i++){
 skin(leg,i);
 if(v.x>A.group.position.x||v.z>A.group.position.z-.11)continue;
 const key=Math.round(v.x*100)*100000+Math.round(v.z*100);
 map.set(key,Math.max(map.get(key)??-10,v.y));
}
let knee=1,desk=1;
for(const m of a.meshes.filter(m=>m.name==="Arms"||m.name==="Shirt")){
 const idx=attrs(m).skinIndex;
 for(let i=0;i<idx.count;i++){
  const k=m.skeleton.bones[idx.getX(i)].name;
  if(!k.endsWith("L")||!/^Fore|Roll|Hand|D|Palm|Elbow/.test(k))continue;
  skin(m,i);
  if(F.seat==="DeskSeat"&&v.z<=.89)desk=Math.min(desk,v.y-.76);
  const key=Math.round(v.x*100)*100000+Math.round(v.z*100);
  if(map.has(key))knee=Math.min(knee,v.y-map.get(key));
 }
}
const at=k=>a.bones[k].getWorldPosition(new V());
const S=at("UpperL"),E=at("ForeL"),H=at("HandL");
const dir=H.clone().sub(E);
const mm=v=>v===1?null:Math.round(v*1e4)/10;
return {phase:W.state().phase,knee:mm(knee),desk:mm(desk),forward:mm(S.z-H.z),angle:Math.round(Math.atan2(dir.x,-dir.z)*573)/10,
right:at("HandR").toArray(),range:mm(cam.position.distanceTo(A.band.localToWorld(new V(0,0,.029))))}
}"""
with sync_playwright() as pw:
    b = browser(pw, "xe")
    for role in ["balanced", "tall"]:
        p = start(b, role)
        p.evaluate("r.setPixelRatio(1);r.setSize(832,468,false)")
        for scene, init in [
            ("house", "c.view(0)"),
            (
                "bank",
                "c.view(0);F.stage(2.47,-1.95,true);cam.rotation.set(-.24,0,0,'YXZ')",
            ),
            ("stand", "c.view(0);F.stage(2.59,2.84);cam.rotation.set(-.18,0,0,'YXZ')"),
            ("night", "c.view(0,true);c.env.update(.06)"),
        ]:
            p.evaluate(init + ";step(.05,6)")
            rows = []
            for i in range(28):
                if i in [1, 18]:
                    p.keyboard.press("t")
                if i:
                    p.evaluate("step(1/60,6)")
                rows.append(p.evaluate(measure))
                if scene in ["house", "bank"] or i == 10:
                    for angle in ["eye", "side"]:
                        photo(p, dest / role / scene / angle / f"{i}.jpg", angle)
            save(dest / role / (scene + ".json"), rows)
            print(role, scene, rows[10], rows[-1]["phase"], flush=True)
            assert rows[10]["phase"] == "InspectWatch" and rows[-1]["phase"] == "Idle"
        for name, init in [
            ("seatPhone", "c.view(0)"),
            (
                "standPhone",
                "c.view(0);F.stage(2.59,2.84);cam.rotation.set(-.18,0,0,'YXZ')",
            ),
        ]:
            p.evaluate(init + ";step(.05,6)")
            for i in range(28):
                if i in [1, 19]:
                    p.keyboard.press("b")
                if i:
                    p.evaluate("step(1/60,6)")
                if i == 10:
                    assert p.evaluate("W.state().phase") == "InspectPhone"
                for angle in ["eye", "side"]:
                    photo(p, dest / role / name / angle / f"{i}.jpg", angle)
            assert p.evaluate("W.state().phase") == "Idle"
        assert not p.errors, p.errors
        p.close()
    b.close()
