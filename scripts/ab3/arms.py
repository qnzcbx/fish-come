"""复现反馈的 1.64 秒，比较卷袖、白模和把手记平移后的姿态。"""

import sys

sys.path.insert(0, "scripts/ab1")
from lab import *

sys.path.insert(0, "scripts/ab2")
from side import shot

dest = Path("artifacts/05-A-R7-AB-3") / sys.argv[1]
assert dest.name != "feedback", "保留反馈时的原始双臂实拍"
with sync_playwright() as pw:
    b = browser(pw, "xe")
    for role in ["balanced", "tall"] if "both" in sys.argv else ["balanced"]:
        for direction in ["next", "prev"] if "prev" in sys.argv else ["next"]:
            for cloth in ["cloth", "clay"] if "clay" in sys.argv else ["cloth"]:
                p = visit(b, direction, role, "&mode=" + cloth)
                p.set_viewport_size({"width": 1400, "height": 700})
                p.evaluate("daily.hide(true)")
                root = dest / role / direction / cloth
                for cm in [0, 3, 6] if "book" in sys.argv and cloth == "cloth" else [0]:
                    p.evaluate("cm=>daily.setup.binding.book.position.z=.5+cm/100", cm)
                    data = []
                    for i, t in enumerate([1.64, 1.18, 1.84, 2.05, 3.42, 0.88, 1.49]):
                        shoot(
                            p,
                            root / str(cm) / str(i),
                            t,
                            ["reading", "arm", "upperLeft", "paper"]
                            if i == 0
                            else ["reading"],
                        )
                        info = p.evaluate("""()=>{const {a,A}=daily;
        const out={};
        for(const side of ['L','R']){
         const at=n=>a.bones[n+side].getWorldPosition(A.group.position.clone());
         const s=at("Upper"),e=at("Fore"),w=at("Hand"),m=at("D31");
         const f=w.clone().sub(e);
         const top=v=>Math.atan2(v.x,-v.z)*180/Math.PI;
         out[side]=[...e.toArray().map(x=>x*1000),top(f),f.angleTo(m.sub(w))*180/Math.PI,a.rig.delta["Upper"+side].angleTo(a.rig.delta["Fore"+side])*180/Math.PI,...a.bones["Roll1"+side].quaternion.toArray().map(x=>x*100)].map(Math.round)
        }
        return out}""")
                        if i in [0, 1, 2]:
                            print(role, direction, cloth, cm, t, info, flush=True)
                        data.append(info)
                    save(root / str(cm) / "data.json", data)
                if sys.argv[1] == "arms":
                    p.evaluate("daily.go(1.64,'upperLeft')")
                    shot(p, root / "side", False)
                p.close()
    b.close()
