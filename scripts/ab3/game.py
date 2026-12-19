"""实景回归。用正式动作驱动角色，逐帧核对椅背锚点、根节点与行走碰撞。"""

import sys

sys.path.insert(0, "scripts/r7")
from session import *

dest = Path("artifacts/05-A-R7-AB-3/game")
with sync_playwright() as pw:
    b = browser(pw, "xe")
    for role in sys.argv[1:] or ["balanced", "tall"]:
        p = start(b, role)
        d = dest / role
        p.evaluate("""()=>{r.setPixelRatio(1);r.setSize(960,540,false);c.view(0);step(.05,4);
  window.chairFrame=()=>{
    let z=scene.getObjectByName('chair').getWorldPosition(new T.Vector3()).z;
    let box=F.use.parts.find(o=>o.id==="chair");
    let data=[z,A.group.position.z,F.p.z,F.use.chair.anchor[2],box.b,box.d];
    if(Math.max(...data.map((v,j)=>Math.abs(v-z-[0,.076,-.036,.216,-.235,.235][j])))>1e-5)throw Error("坐姿错位 "+data);
    return [...data,W.state().phase]
  };
  window.drawer=()=>{F.use.run(F.use.targets.find(t=>t.id==="drawer")); step(.05,13)};
  }""")

        def shot(key):
            for view in ["eye", "side"]:
                photo(p, d / key / (view + ".jpg"), view)

        def check():
            print(p.evaluate("chairFrame()"), flush=True)

        check()
        shot("start")
        p.evaluate("cam.rotation.x=-1.21;step()")
        shot("down")
        p.evaluate("drawer()")
        assert p.evaluate("F.use.values.drawer===1")
        shot("open")
        p.evaluate("L.begin('next')")
        assert not p.evaluate("L.active()")
        p.evaluate("drawer();c.view(0);step(.05,4)")
        assert p.evaluate("!F.use.values.drawer")
        for mode in ["next", "prev"]:
            p.evaluate("mode=>L.begin(mode)", mode)
            frames = []
            for i in range(65):
                frames.extend(
                    p.evaluate(
                        "()=>Array.from({length:6},()=>{step(1/60);return chairFrame()})"
                    )
                )
                if i in [3, 7, 11, 13, 15, 17, 18, 20, 23, 35, 50, 63]:
                    shot(mode + "/" + str(i))
            save(d / (mode + ".json"), frames)
            print(role, mode, frames[96], frames[-1], flush=True)
            assert (
                frames[-1][-1] == "Idle"
                and abs(frames[-1][0] - 1.454) < 1e-5
                and abs(frames[96][0] - 1.294) < 1e-5
            )
            assert max(abs(x[0] - y[0]) for x, y in zip(frames, frames[1:])) < 0.007
        for action in ["watch", "phone"]:
            p.evaluate(
                "x=>{W.toggle(x);until(x==='watch'?'InspectWatch':'InspectPhone')}",
                action,
            )
            shot(action)
            p.evaluate("W.cancel();until('Idle');step()")
            check()
        for action in ["cup", "pot"]:
            p.evaluate("x=>{L.begin(x);step(.05,29)}", action)
            shot(action)
            print(action, p.evaluate("W.state().phase"))
            assert p.evaluate("L.active()")
            p.evaluate("W.cancel();until('Idle');step()")
            check()
        p.evaluate("c.view(0);step();cam.rotation.x=-.04;F.act();step(.05,10)")
        shot("rise")
        p.evaluate("step(.05,20)")
        print("离座", p.evaluate("F.state()"), flush=True)
        assert not p.evaluate("F.seated")
        p.evaluate(
            "cam.lookAt(new T.Vector3(...F.use.chair.anchor));cam.updateMatrixWorld();step(.05,3);cam.lookAt(new T.Vector3(...F.use.chair.anchor));cam.updateMatrixWorld()"
        )
        print(p.evaluate("F.focus()?.id"))
        p.evaluate("F.act();step(.05,18)")
        shot("sit")
        p.evaluate("step(.05,55)")
        assert p.evaluate("F.seated")
        check()
        assert not p.errors, p.errors
        p.close()
    b.close()
