"""用与旧版相同的蒙皮顶点测量法复核两个人物。"""

from visual import *

with sync_playwright() as pw:
    b = browser(pw, "xe")
    p = page(b)
    p.route_web_socket("**/*", lambda ws: None)
    p.goto(url + "body-lab.html?clean")
    p.wait_for_function("!!window.studio")
    folder = out / "body-variants"
    for model in ["angler", "tall"]:
        data = p.evaluate(
            Path("scripts/figure/contact-check.js")
            .read_text("utf8")
            .replace('model: "angler"', f'model:"{model}"')
        )
        print(
            model,
            [
                (
                    d["pose"],
                    round(d.get("seat", 0), 2),
                    [round(v, 2) for v in d["sole"]],
                    round(min(d.get("thigh", {0: 0}).values()), 2),
                    round(min(d.get("handle", {0: 0}).values()), 2),
                )
                for d in data
            ],
            flush=True,
        )
        save(folder / (model + "-contact.json"), data)
        for pose, view in [
            (0, 0),
            (1, 43),
            (2, 33),
            (16, 18),
            (5, 2),
            (9, 14),
            (9, 16),
            (23, 8),
            (24, 8),
            (0, 35),
            (0, 1),
        ]:
            shot, stats = p.evaluate(
                """async ([pose,view])=>{
   const s=studio
   await s.show({pose,view,t:0})
   const {rest}=s.r,q=s.cam.position.clone(),length=(a,b)=>rest[a].distanceTo(rest[b])

   return [s.renderer.domElement.toDataURL("image/jpeg",.94),{eye:s.r.pos("Eye").toArray(),arm:length("UpperL","ForeL"),forearm:length("ForeL","HandL"),thigh:length("ThighL","ShinL"),shin:length("ShinL","FootL"),palm:length("HandL","D31L"),finger:length("D31L","D33L"),hand:s.state.limbs.R.hand.toArray(),wrist:s.r.pos("Roll3L").toArray(),target:s.state.limbs.R.hand.distanceTo(s.state.limbs.R.goal),shirt:s.meshes.find(m=>m.name==="Shirt").morphTargetInfluences}]
   }""",
                [pose, view],
            )
            (folder / f"{model}-{pose}-{view}.jpg").write_bytes(
                base64.b64decode(shot.split(",")[1])
            )
            save(folder / f"{model}-{pose}-{view}.json", stats)
        save(
            folder / (model + "-cycle.json"),
            p.evaluate(
                Path("scripts/figure/check-study.js")
                .read_text("utf8")
                .replace('model: "angler"', f'model:"{model}"')
                .replace('model: "base", pose: 0', f'model:"{model}", mode:1, pose:0')
            ),
        )
    assert not p.errors, p.errors
    b.close()
