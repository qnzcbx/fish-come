"""同一套实验室的校准姿态和原生对照。"""

import json


def fixtures(p, base):
    # 保存反求 Blender 世界矩阵所需的临时采样。只来自自有角色。
    cache = base.parents[1] / ".cache"
    cache.mkdir(exist_ok=True)
    p.set_viewport_size(dict(width=732, height=475))
    for h in [185, 180]:
        for tag, patch in [
            ("rod", {}),
            ("leg", dict(mode="seatPhone", style="cloth")),
            ("motion", dict(motion=True)),
            ("pole", dict(mode="pole", t=1.5)),
            ("flex", dict(mode="joint", L=angles(145, 0), R=angles(135, 35))),
            ("arc", dict(mode="arc", t=3.15, side="L")),
            ("idle", dict(mode="idle", t=0)),
        ]:
            opt = dict(mode="rodWatch", motion=False, t=1.2, scheme="DE", height=h)
            opt.update(patch)
            result = p.evaluate(
                """async o=>{
              await study.update({...(await import("./pose.ts")).defaults,...o});
              return ['D','E'].map(id=>{
                const a=study.models.get(id),targets={};
                for(let m of a.meshes.filter(m=>['TrainingShorts','Body','Biceps','Arms','Legs','Shorts','Pants','PantsSeams'].includes(m.name)))
                  for(let [k,i] of Object.entries(m.morphTargetDictionary||{}))if(m.morphTargetInfluences[i])targets[k]=m.morphTargetInfluences[i]
                for(const k of ['Raise','Raise45','Raise120'])targets[k]=targets[k+"L"]??0;
                return {bone:Object.keys(a.rig.delta).map(k=>[k,...a.rig.pos(k).toArray(),...a.root.getWorldQuaternion(a.rig.delta[k].clone()).invert().multiply(a.bones[k].getWorldQuaternion(a.rig.delta[k].clone())).multiply(a.rig.rot[k].clone().invert()).toArray()]),targets}
              })
            }""",
                opt,
            )
            for version, obj in zip(["e", "new"], result):
                (cache / f"anatomy-{version}-{tag}-{h}.json").write_text(
                    json.dumps(obj), encoding="utf8"
                )


def angles(elbow=0, roll=0, turn=0, forward=0, spread=12):
    return dict(
        elbow=elbow, knee=0, open=spread, turn=turn, roll=roll, wrist=0, forward=forward
    )


def native_checks(p, base, write):
    # 编辑器原始截图和包含 H 的对照图始终留在本机安装目录。
    from pathlib import Path
    import os

    out = (
        Path(os.environ.get("H185_HOME", Path(os.environ["LOCALAPPDATA"]) / "Humanoit"))
        / "research/views"
    )
    out.mkdir(parents=True, exist_ok=True)
    p.add_style_tag(
        content="aside,footer{display:none}.stage,.panels{inset:0}main{flex-direction:row}"
    )
    data = {}
    cases = [
        ("rodFront", "rodWatch", 1.2, "rodFront", "torso"),
        ("rodLow", "rodWatch", 1.2, "rodLow", "torso"),
        ("axilla", "rodWatch", 1.2, "axilla", "torso"),
        ("idle", "idle", 0.1, "front", "seat"),
        ("reach", "reach", 0, "left", "torso"),
        ("seatWatch", "seatWatch", 1.2, "angle", "torso"),
        ("standPhone", "standPhone", 1.007, "incident", "torso"),
        ("seatPhone", "seatPhone", 1.2, "left", "seat"),
        ("rod", "rod", 0.8, "angle", "torso"),
        ("page", "next", 1.64, "top", "seat"),
        ("page-back", "prev", 1.7, "left", "seat"),
        ("settle", "settle", 1.7, "left", "seat"),
        ("seated", "settle", 3, "angle", "seat"),
        ("getup", "settle", 4.8, "left", "seat"),
        ("extend", "extend", 2.55, "left", "legs"),
        ("knee", "extend", 0.43, "angle", "legs"),
        ("open", "arc", 2.8, "back", "Upper"),
        ("raised", "abduct", 5, "front", "torso"),
        ("pot", "pot", 2.35, "front", "torso"),
        ("cup", "cup", 2.89, "front", "torso"),
        ("up", "arc", 3.19, "angle", "torso"),
        ("pronate", "twist", 0.1, "angle", "Fore"),
        ("supinate", "twist", 3, "angle", "Fore"),
        ("eye", "seatWatch", 1.2, "eye", "torso"),
        ("tackle", "rodWatch", 1.2, "angle", "torso"),
        ("heat", "rodWatch", 1.2, "rodLow", "Upper"),
        ("bicep", "rodWatch", 1.2, "rodFront", "Upper"),
        ("tricep", "rodWatch", 1.2, "rodLow", "Upper"),
        ("Humerus", "rodWatch", 1.2, "rodLow", "Upper"),
        ("wire", "rodWatch", 1.2, "rodFront", "Upper"),
        ("bones", "rodWatch", 1.2, "rodLow", "Upper"),
        ("disabled", "rodWatch", 1.2, "rodLow", "torso"),
    ] + [
        (f"flex{n}", "joint", 0, "right", "Fore")
        for n in (0, 30, 45, 60, 90, 120, 135, 145)
    ]
    for name, mode, t, view, focus in cases:
        data[name] = {}
        p.set_viewport_size(dict(width=1752, height=608))
        for match in ["joint", "contact"]:
            opt = dict(
                scheme="DHE",
                mode=mode,
                view=view,
                t=t,
                focus=focus,
                side="R" if name.startswith("flex") else "L",
                height=185,
                style=name if name in ["heat", "wire", "bones"] else "uniform",
                bone="Upper",
                match=match,
                motion=False,
                shape=name != "disabled",
            )
            if name in ("bicep", "tricep", "Humerus"):
                opt.update(scheme="H", style="heat", bone=name)
                p.set_viewport_size(dict(width=745, height=658))
            if mode == "joint":
                opt["R"] = angles(int(name[4:]), 0, 0, 0, 18)
            p.evaluate("o=>studySet(o)", opt)
            p.wait_for_function(
                """o=>{const a=study;return a.native&&!document.querySelector('strong')&&Object.entries(o).every(([k,v])=>JSON.stringify(a.state[k])===JSON.stringify(v))}""",
                arg=opt,
                timeout=34000,
            )
            data[name][match] = p.evaluate(
                """test=>({mm:study.native.difference,deg:study.native.errors,...(test?{probe:study.native.probe()}: {})})""",
                name
                in (
                    "rodFront",
                    "idle",
                    "reach",
                    "seatPhone",
                    "flex90",
                    "flex145",
                    "open",
                )
                and match == "joint",
            )
            if match == "joint" or name in [
                "rodFront",
                "rodLow",
                "seatPhone",
                "page",
                "standPhone",
                "seatWatch",
                "rod",
                "eye",
                "extend",
            ]:
                p.screenshot(path=out / f"{name}-{match}.jpg", quality=93)
        print("H185", name, round(data[name]["contact"]["mm"]["HandL"], 2), flush=True)
    for scheme in ["DH", "HE", "H", "DE"]:
        p.evaluate("o=>study.update({...study.state,scheme:o})", scheme)
        assert p.evaluate("!!study.native") == ("H" in scheme)
    write("native", data)


def native_motion(p, write):
    # 只保存同镜头的画布录制和误差标量。原生网格、姿势数据不落盘。
    from pathlib import Path
    import os, math, io, base64
    from PIL import Image, ImageDraw, ImageFont

    out = (
        Path(os.environ.get("H185_HOME", Path(os.environ["LOCALAPPDATA"]) / "Humanoit"))
        / "research/views"
    )
    out.mkdir(parents=True, exist_ok=True)
    p.add_style_tag(
        content="aside,footer,.panels{display:none}.stage{inset:0}main{flex-direction:row}"
    )
    p.set_viewport_size(dict(width=990, height=392))
    report = {}
    font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 14)
    for mode, view, focus, match in [
        ("rodWatch", "rodLow", "torso", "joint"),
        ("rodWatch", "rodFront", "torso", "contact"),
        ("sweep", "right", "Fore", "joint"),
        ("twist", "angle", "Fore", "joint"),
        ("arc", "angle", "torso", "joint"),
        ("reach", "left", "torso", "joint"),
        ("standPhone", "incident", "torso", "contact"),
        ("seatWatch", "angle", "torso", "contact"),
        ("next", "angle", "seat", "contact"),
        ("seatPhone", "left", "seat", "contact"),
        ("settle", "left", "seat", "joint"),
        ("extend", "left", "legs", "contact"),
    ]:
        key = mode + "-" + match
        p.evaluate(
            """async o=>study.update({...(await import("./pose.ts")).defaults,...o})""",
            dict(
                scheme="DHE",
                mode=mode,
                view=view,
                focus=focus,
                side="R",
                height=185,
                style="uniform",
                match=match,
                motion=False,
                t=0,
            ),
        )
        duration = p.evaluate("study.run.duration")
        count = math.ceil(duration * 12)
        frames = []
        peak = {}
        for i in range(count + 1):
            t = duration * i / count
            data = p.evaluate(
                """t=>{
              study.state.t=t;study.draw();
              const h=study.native;
              return {jpg:study.r.domElement.toDataURL("image/jpeg",.935).split(",")[1],
                 mm:h.difference,deg:h.errors}
            }""",
                t,
            )
            frame = Image.open(io.BytesIO(base64.b64decode(data["jpg"]))).convert("RGB")
            draw = ImageDraw.Draw(frame)
            label = "匹配方向" if match == "joint" else "匹配手脚"
            for col, n in enumerate(["D", "H 原生", "E"]):
                draw.text(
                    (9 + col * frame.width // 3, 6),
                    f"{n}  {label}  {t:.2f}s",
                    font=font,
                    fill="#21413c",
                    stroke_width=2,
                    stroke_fill="#faf9f4",
                )
            frames.append(frame)
            for unit in ("mm", "deg"):
                for n, v in data[unit].items():
                    assert math.isfinite(v)
                    k = n + "_" + unit
                    if k not in peak or peak[k][0] < v:
                        peak[k] = [round(v, 4), round(t, 4)]
        frames[0].save(
            out / (key + ".webp"),
            save_all=True,
            append_images=frames[1:],
            duration=83,
            loop=0,
            quality=82,
            method=2,
        )
        report[key] = dict(frames=len(frames), peak=peak)
        print(key, len(frames), peak["HandL_mm"], flush=True)
    write("native-motion", report)


def tailoring(p, shots, write):
    # 用索引连通分量分开侧缝和袋口。前后各拍一张，辨认衣摆遮挡和实际断裂。
    p.add_style_tag(
        content="aside,footer,.panels{display:none}.stage{inset:0}main{flex-direction:row}"
    )
    p.set_viewport_size(dict(width=1210, height=708))
    import base64

    data = {}
    for h in (185, 180):
        for label in ("D", "E"):
            opt = dict(
                mode="seatPhone",
                t=1.2,
                scheme=label,
                style="cloth",
                view="left",
                focus="legs",
                side="L",
                height=h,
                zoom=1.51,
            )
            record = p.evaluate(
                """async o=>{
              await study.update({...(await import("./pose.ts")).defaults,...o});
              const a=study.models.get(o.scheme),m=a.meshes.find(m=>m.name==='PantsSeams');
              const g=m.geometry,ix=g.index,colors=g.attributes.position.clone(),groups=Array.from({length:colors.count},()=>new Set());
              for(let i=0;i<ix.count;i+=3)for(let j=0;j<3;j++){
                const id=ix.getX(i+j),next=ix.getX(i+(j+1)%3);
                groups[id].add(next);groups[next].add(id)
              }
              const visited=new Set(),paths=[];
              for(let i=0;i<groups.length;i++){
                if(visited.has(i))continue;
                const row=new Set([i]);
                for(const v of row){
                  visited.add(v);
                  for(const u of groups[v])row.add(u);
                }
                paths.push(row);
              }
              paths.sort((a,b)=>b.size-a.size);
              paths.forEach((row,j)=>{for(const i of row)colors.setXYZ(i,...(j<2?[.002,.27,.9]:[1,.03,.006]))});
              const save=m.material,mat=save.clone();
              mat.color.setRGB(1,1,1);mat.map=null;mat.vertexColors=true;
              m.material=mat;
              g.setAttribute('color',colors);
              const hidden=a.meshes.filter(m=>m.visible && m.name.startsWith("Shirt"));
              function take(){
                study.r.render(study.scene,study.cam);
                return study.r.domElement.toDataURL("image/jpeg",.955).split(",")[1]
              }
              const dressed=take();
              hidden.forEach(m=>m.visible=false);
              const bare=take();
              hidden.forEach(m=>m.visible=true);
              m.material=save;mat.dispose();g.deleteAttribute("color");
              return {parts:paths.map(r=>r.size),bare,dressed}
            }""",
                opt,
            )
            key = label + str(h)
            print(key, record["parts"], flush=True)
            data[key] = record["parts"]
            for img in ("dressed", "bare"):
                (shots / f"stitch-{key}-{img}.jpg").write_bytes(
                    base64.b64decode(record[img])
                )
    write("tailoring", data)


def paired(p, write, high):
    # 将相邻 D/E 放在同一上下文交替渲染，削弱按顺序测试遇到的频率漂移。
    import subprocess, shutil

    def device():
        if not high or not shutil.which("nvidia-smi"):
            return None
        cmd = [
            "nvidia-smi",
            "--query-gpu=name,temperature.gpu,pstate,clocks.gr,memory.used,memory.total",
            "--format=csv,noheader,nounits",
        ]
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=8)
        if r.returncode:
            return None
        return dict(
            zip(
                ["device", "C", "powerState", "MHz", "usedMiB", "totalMiB"],
                r.stdout.strip().split(", "),
            )
        )

    p.add_style_tag(
        content="aside,footer,.panels{display:none}.stage{inset:0}main{flex-direction:row}"
    )
    p.set_viewport_size(dict(width=960, height=540))
    out = dict(before=device(), results={})
    for height, style in [(185, "cloth"), (185, "clay"), (180, "clay"), (180, "cloth")]:
        row = p.evaluate(
            """async ([height,style])=>{
           const lab=study, r=lab.r, gl=r.getContext();
           const ext=gl.getExtension("EXT_disjoint_timer_query_webgl2");
           if(!ext)throw Error("需要 GPU 计时扩展");
           const gpu=gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL);
           await lab.update({...(await import('./pose.ts')).defaults,mode:'relax',view:'left',focus:'seat',height,style,t:0,scheme:'DE'});
           const cam=lab.cam.clone();
           cam.left*=2;cam.right*=2;cam.updateProjectionMatrix();
           const frame=()=>new Promise(ok=>requestAnimationFrame(ok));
           const times={D:[],E:[]}, stats={};
           const pixel=new Uint8Array(4);
           for(const sequence of ["DEED","EDDE","DEED","EDDE","DEED","EDDE","DEED","EDDE","DEED","EDDE","DEED","EDDE"]){
             for(const id of sequence){
               await frame();
               for(const [n,a] of lab.models)a.root.visible=n===id;
               r.setViewport(0,0,960,540);r.setScissorTest(false);r.info.reset();
               const query=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,query);
               r.render(lab.scene,cam);
               gl.endQuery(ext.TIME_ELAPSED_EXT);
               gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
               while(!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))await frame();
               const disjoint=gl.getParameter(ext.GPU_DISJOINT_EXT);
               const time=gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6;
               gl.deleteQuery(query);
               times[id].push(disjoint?null:time);
               stats[id]={calls:r.info.render.calls,triangles:r.info.render.triangles};
             }
           }
           lab.draw();
           for(const id of ['D','E'])times[id]=times[id].slice(4).filter(t=>t!==null);
           return {gpu,stats,times}
        }""",
            [height, style],
        )
        for name, t in row["times"].items():
            assert len(t) >= 16
            q = sorted(t)
            row["stats"][name].update(
                median=q[len(t) // 2],
                p95=q[int(0.95 * len(t))],
                long16=sum(v > 16.67 for v in q),
            )
        assert row["stats"]["D"]["triangles"] == row["stats"]["E"]["triangles"]
        row["after"] = device()
        print(height, style, row["stats"], row["after"], flush=True)
        out["results"][str(height) + "-" + style] = row
    write("paired-high" if high else "paired", out)
