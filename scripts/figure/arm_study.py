"""15 号白模和 12 号成衣前伸实验。沿同一批三角边比较每层变形。"""

import sys, base64
import numpy as np
from verify import save, url, sync_playwright, browser, Path


def sections(p):
    data = p.evaluate("""()=>{
        const s=studio, pt=s.cam.position.clone(), points=[],bind=[],faces=[]
        for (const m of s.meshes.filter(m=>['Biceps','Arms'].includes(m.name))){
            const g=m.geometry,off=points.length
            for(let i=0;i<g.attributes.position.count;i++){
                bind.push(pt.fromBufferAttribute(g.attributes.position,i).toArray())
                points.push(m.getVertexPosition(i,pt).applyMatrix4(m.matrixWorld).toArray())
            }
            for(const i of g.index.array) faces.push(i+off)
        }
        const bones={}
        for(const n of ['Upper','Fore','Hand','D21','D23','D33','D53'])for(const side of ['R','L'])bones[n+side]=s.r.pos(n+side).toArray()
        function pack(view){
            const u=new Uint8Array(view.buffer)
            let bytes=''
            for(let i=0;i<u.length;i+=16384)bytes+=String.fromCharCode(...u.subarray(i,i+16384))
            return btoa(bytes)
        }
        return {points:pack(new Float32Array(points.flat())),bind:pack(new Float32Array(bind.flat())),faces:pack(new Uint32Array(faces)),bones,cost:s.state.cost}
    }""")
    q = np.frombuffer(base64.b64decode(data.pop("points")), "f").reshape(-1, 3) * 1000
    b = np.frombuffer(base64.b64decode(data.pop("bind")), "f").reshape(-1, 3) * 1000
    f = np.frombuffer(base64.b64decode(data.pop("faces")), "I").reshape(-1, 3)
    i, j = f.ravel(), np.roll(f, 1, axis=1).ravel()
    elbow, hand, shoulder = (
        np.array(data["bones"][k + "R"]) * 1000 for k in ("Fore", "Hand", "Upper")
    )

    def plane(v):
        v = v / np.linalg.norm(v)
        a = np.cross(v, [0, 0, 1] if abs(v[2]) < 0.65 else [0, 1, 0])
        a /= np.linalg.norm(a)
        return np.stack([a, np.cross(v, a)]).T

    data["mm"] = []
    for y in [
        1360,
        1320,
        1290,
        1260,
        1240,
        1220,
        1200,
        1185,
        1172,
        1155,
        1130,
        1110,
        1090,
        1070,
        1050,
        1030,
        1010,
        990,
        970,
        950,
        930,
        918,
        900,
        880,
        860,
    ]:
        w = (b[i, 0] < 0) & (b[i, 1] <= y) & (b[j, 1] > y)
        l, r = i[w], j[w]
        t = ((y - b[l, 1]) / (b[r, 1] - b[l, 1]))[:, None]
        a = q[l] + (q[r] - q[l]) * t
        if not len(a):
            continue
        u = a @ plane(elbow - shoulder if y > 1172 else hand - elbow)
        data["mm"].append(
            [
                y,
                *np.round(np.ptp(u, axis=0), 2).tolist(),
                *np.round((a.min(0) + a.max(0)) / 2, 2).tolist(),
            ]
        )
    return data


def shot(p, d, tag, **settings):
    img = p.evaluate(
        """async o=>{
        const s=studio
        const {noKeys,...cfg}=o
        await s.show({...cfg,keys:!noKeys})
        return s.renderer.domElement.toDataURL('image/jpeg',.98)
    }""",
        settings,
    )
    (d / (tag + ".jpg")).write_bytes(base64.b64decode(img.split(",")[1]))


def capture(p, d):
    for tag, pose, ik, correct, noKeys in [
        ("bind", 22, False, False, False),
        ("fk", 1, False, False, False),
        ("ik", 1, True, False, False),
        ("roll", 1, False, True, True),
        ("keys", 1, False, True, False),
        ("base", 1, True, True, False),
    ]:
        if d.name.startswith("v"):
            continue
        shot(
            p,
            d,
            tag,
            pose=pose,
            t=0,
            model="base",
            view=40,
            ik=ik,
            correct=correct,
            noKeys=noKeys,
        )
        save(d / (tag + ".json"), sections(p))
    for m in ["base", "angler"]:
        for v in [40, 41, 42, 43]:
            shot(p, d, m + ("" if v == 40 else str(v)), pose=1, t=0, model=m, view=v)
    shot(p, d, "standing", pose=0, t=0, model="angler", view=0)
    shot(p, d, "waist", pose=0, t=0, model="angler", view=40)
    for tag, pose, t in [
        ("rest", 0, 0),
        ("abduct", 2, 0),
        ("bend", 14, 0),
        ("check", 16, 0),
        ("mid", 1, 4.5),
    ]:
        shot(p, d, tag, pose=pose, t=t, model="base", view=40)


if __name__ == "__main__":
    d = Path("artifacts/05-A-study/arms") / sys.argv[1]
    d.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        b = browser(pw, "mx")
        p = b.new_page(viewport=dict(width=1672, height=941))
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        if d.name == "baseline":
            # 保持同一套机位和灯光，用已存档的上一轮动画和 GLB 再拍一遍。
            import subprocess, re

            source = d.parent / "before"
            p.route(
                "**/art/figure/angler.glb",
                lambda r: r.fulfill(path=source / "angler.glb"),
            )
            for key in ["motion", "digits", "props"]:
                js = subprocess.check_output(
                    [
                        "node",
                        "-e",
                        """const ts=require('typescript')
                    process.stdout.write(ts.transpile(require('fs').readFileSync(process.argv[1],'utf8'),{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}))""",
                        str(source / "figure" / (key + ".ts")),
                    ]
                ).decode()

                def serve(r, request, js=js):
                    cur = r.fetch().text()
                    # 使用开发服务已解析的依赖路径，保留旧版求解代码。
                    code = js
                    deps = re.findall(r'from "([^"]+)"', cur)

                    def path(m):
                        name = m.group(1).lstrip("./")
                        legacy = {
                            "rig": "/src/character-core/rig.ts",
                            "digits": "/src/character-core/digits.ts",
                            "contacts": "/src/characters/angler/contacts.ts",
                            "life/poses": "/src/life/poses.ts",
                            "walk/site": "/src/walk/site.ts",
                        }
                        if name in legacy:
                            return 'from "' + legacy[name] + '"'
                        found = next(
                            t
                            for t in deps
                            if ("/" + name + ".ts" in t or "/" + name + ".js" in t)
                        )
                        return 'from "' + found + '"'

                    r.fulfill(
                        body=re.sub(r'from "([^"]+)"', path, code),
                        content_type="application/javascript",
                    )

                path = {
                    "motion": "characters/angler/actions",
                    "digits": "character-core/digits",
                    "props": "characters/angler/props",
                }[key]
                p.route(re.compile("/src/" + path + r"\.ts(?:\?.*)?$"), serve)
        p.goto(
            url + "body-lab.html?model=base&view=40&pose=1&clean",
            wait_until="networkidle",
        )
        assert not errors, errors
        p.wait_for_function("!!window.studio")
        capture(p, d)
        b.close()
        assert not errors, errors
