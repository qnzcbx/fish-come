"""F 本机实验。只写已忽略目录，不接触原有 E 验收。"""
from pathlib import Path
import sys
import json
import subprocess
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent
out = root / "views/f"
out.mkdir(parents=True, exist_ok=True)
site = "http://127.0.0.1:5184/experiments/character-deformation/"
high = "high" in sys.argv
task = sys.argv[1] if len(sys.argv)>1 else "hands"

def write(name, result):
    (out / (name + ".json")).write_text(json.dumps(result,ensure_ascii=False,indent=2), encoding="utf8")

def show(p, opt):
    p.evaluate("o=>window.studySet(o)",opt)
    p.wait_for_function("""o=>{
      const f=study.r.domElement.dataset.frame
      if(!f || document.querySelector('strong'))return false
      const actual=JSON.parse(f)
      return Object.keys(o).every(k=>JSON.stringify(actual[k])===JSON.stringify(o[k]))
    }""",arg=opt,timeout=45000)

def fullscreen(p,w=1440,h=675):
    p.add_style_tag(content="aside,footer{display:none}.stage,.panels{inset:0}main{flex-direction:row}.panels span{font-size:15px}")
    p.set_viewport_size({"width":w,"height":h})
    p.wait_for_function("study.r.domElement.width===innerWidth && study.r.domElement.height===innerHeight")
def bake(p):
    # 只记录已从 Blender 回导的 F 的动作，不写原生绑定数据、姿态表或体表。
    for h in [185,180]:
        obj=p.evaluate("""async height=>{
          const lab=window.study
          await lab.update({...lab.state,scheme:"F",mode:"cup",t:0,height,match:"surface",style:"uniform"})
          const frames=[]
          for(let i=0;i<=24;i++){
            lab.state.t=i/4
            lab.draw()
            frames.push(lab.imported.get("F").editPose())
            await new Promise(requestAnimationFrame)
          }
          return frames
        }""",h)
        (out / ("F%d-clip.json"%h)).write_text(json.dumps(obj,separators=(",",":")),encoding="utf8")
        print(h,len(obj),len(obj[0]),flush=True)

def opt(scheme="EHF",mode="cup",t=3,view="tea",focus="sip",style="uniform",**kw):
    a=dict(scheme=scheme,mode=mode,t=t,view=view,focus=focus,style=style,match="surface")
    return {**a,**kw}

def handcheck(p):
    fullscreen(p,1320,510)
    for mode,t in [("rodWatch",1.2),("cup",2.76),("next",1.64),("pot",1.1),("write",1.86),("seatSwipe",1.57)]:
        for v in ["handEye","finger","handSide","palm","dorsal"]:
            show(p,opt("F",mode,t,v,"Hand","cloth",layout="hands",side="L" if mode=="seatSwipe" else "R"))
            p.screenshot(path=out/("hand-"+mode+"-"+v+".jpg"),quality=94)
        print(mode,flush=True)

def capture(p):
    show(p,opt())
    p.get_by_role("button",name="28 边读边倒",exact=True).click()
    p.wait_for_function("study.state.layout==='28' && study.state.mode==='pot' && !document.querySelector('strong')")
    p.screenshot(path=out/"lab-28.jpg",quality=92)
    show(p,opt())
    p.screenshot(path=out/"lab.jpg",quality=92)
    p.get_by_role("button",name="下一帧",exact=True).click()
    p.wait_for_function("study.state.t>3.01")
    p.get_by_role("button",name="播放",exact=True).click()
    p.wait_for_function("study.state.t>3.4")
    p.get_by_role("button",name="暂停",exact=True).click()
    p.get_by_role("button",name="肩胛背侧",exact=True).click()
    p.wait_for_function("study.state.mode==='reach' && study.state.view==='back'")
    fullscreen(p,1440,660)
    def save(name,*args,**kw):
        show(p,opt(*args,**kw))
        p.screenshot(path=out/(name+".jpg"),quality=94)
        print(name,flush=True)
    save("tea")
    for h in [185,180]:
        save(f"reading-{h}","F","pot",3,"front","seat","cloth",layout="28",height=h)
    save("grasp-28","F","pot",1,"front","seat","cloth",layout="28")
    save("cup-front",view="front")
    save("shoulder","EHF","arc",1.66,"angle","Upper",match="joint")
    save("overhead","EHF","arc",3.13,"front","torso",zoom=.60,match="joint")
    save("scapula","EHF","reach",.4,"back","torso",zoom=1.25)
    save("axilla","EHF","rodWatch",1.2,"axilla","torso",match="joint")
    save("rod-back","EHF","rodWatch",1.2,"back","torso",side="L",zoom=1.15)
    save("seat","EHF","relax",1.2,"left","hips")
    save("extend","EHF","extend",2.9,"left","legs",side="L")
    save("lap","EHF","lap",2.15,"angle","hips")
    neutral=p.evaluate("()=>study.state.R")
    for a in (45,90,120,135,145):
        c={**neutral,"elbow":a,"roll":55}
        save("elbow-"+str(a),"EHF","joint",0,"right","Fore",R=c,match="joint",light="cross")
    save("export", "WPF", match="joint")
    save("export-arc","WPF","arc",3.13,"front","Upper",match="joint")
    save("export-elbow","WPF","joint",0,"right","Fore",R=c,match="joint",light="cross")
    save("grip-before","EF",view="left",match="contact")
    save("grip","EF",view="left")
    save("no-correction","EF",shape=False)
    save("tea-dressed","EF",style="cloth")
    for view in ["rodFront","rodLow","axilla"]:
        save("coat-"+view,"EF","rodWatch",1.2,view,"torso","cloth")
    for style in ["heat","wire","normals","bones","solid"]:
        save("check-"+style,"EF","rodWatch",1.2,"rodLow","Upper",style,side="L",bone="Upper")
    save("ik","EF","relax",2.1,"angle","seat",targets=True)
    save("sit","EF","settle",2.1,"left","seat","cloth")
    save("stand","EF","idle",.2,"front","seat","cloth")
    save("extend-dressed","EF","extend",2.9,"left","legs","cloth",side="L")
    save("stand-phone","EF","standPhone",1.007,"incident","torso")
    save("seat-watch","EF","seatWatch",1.2,"incident","torso",side="L")
    save("seat-phone","EF","seatPhone",1.2,"left","legs","cloth")
    save("page","EF","next",1.62,"angle","torso","cloth")
    save("pour","EF","pot",3,"front","torso","cloth")
    save("grip-rod","EF","rodWatch",1.2,"tea","Hand",side="R",zoom=.75)
    save("across","EF","across",2.4,"front","torso")
    for mode in ["unfold","fold","castLine","drawLine"]:
        save(mode,"EF",mode,1.66,"angle","seat","cloth")
    for title,mode,t in [("tea","cup",2.67),("pour","pot",3),("phone","seatTap",1.55),("watch","seatWatch",1.2),("page","next",1.64),("rod","rodWatch",1.2)]:
        save("eye-"+title,"F",mode,t,"eye","seat","cloth")
    for title,mode,t,view,focus in [("tea","cup",3,"tea","sip"),("axilla","rodWatch",1.2,"axilla","torso"),("shoe","relax",1.2,"left","seat"),("page","next",1.64,"eye","seat")]:
        save("180-"+title,"EF",mode,t,view,focus,"uniform" if title=="axilla" else "cloth",height=180)

def desk(p):
    fullscreen(p,720,405)
    report=[]
    for h in [185,180]:
        row=p.evaluate("async h=>(await import('./assess-f.mjs')).deskContinuity(h)",h)
        report.append(row)
        print(h,row["drift"],row["peak"],row["min"],flush=True)
        assert max(row["drift"].values()) < .001, row
        peak=row["peak"]
        assert max(peak["retarget"],peak["wrist"])<.001 and peak["lip"]<1.5, peak
        assert max(peak["wristStepTea"],peak["wristStepPage"],peak["wristStepReverse"],peak["wristStepLap"])<45, peak
        assert min(row["min"].values())>=0, row["min"]
        for side in ("l","r"):
            assert row["min"]["textMargin"+side]>0 and row["min"]["onTable"+side]>10
            assert peak["cornerGap"+side]<1.5
            assert peak["palmGap"+side]<1.5
        m=row["marks"]
        assert 23 < m["0"]["pitch"] < 29 and m["10.5"]["pitch"]<5 and abs(m["14"]["pitch"]-m["0"]["pitch"])<.2
        assert m["6"]["cupMl"]==m["0"]["cupMl"]+36==m["14"]["cupMl"]+36
        assert m["6"]["potMl"]==m["0"]["potMl"]-36==m["14"]["potMl"]
    write("desk",report)

def outfit(p):
    fullscreen(p,1380,680)
    # 与调整前的 3.071 秒正面特写同画幅、同焦点，E 一直在左列。
    show(p,opt("EF","readingTea",3.071,"front","torso","cloth",zoom=2.9))
    p.screenshot(path=out/"collar-after.jpg",quality=96)
    p.set_viewport_size({"width":1320,"height":548})
    show(p,opt("EF","readingTea",3.071,"front","collar","cloth"))
    p.screenshot(path=out/"collar.jpg",quality=96)
    p.set_viewport_size({"width":900,"height":540})
    p.add_style_tag(content=".panels span{font-size:18px;color:#f7f3e8;background:#223831cd;font-weight:500;padding:6px 12px}")
    def plate(name,cases):
        frames=[]
        for mode,t,v,focus,label,h in cases:
            show(p,opt("F",mode,t,v,focus,"cloth",side="L" if mode!="arc" else "R",height=h))
            p.locator(".panels span").evaluate("(e,label)=>e.textContent=label",f"F{h}　{label}")
            frames.append(p.screenshot(type="jpeg",quality=95))
        subprocess.run(["ffmpeg","-v","error","-y","-f","image2pipe","-framerate","1","-c:v","mjpeg","-i","-","-vf","scale=700:420,tile=2x3:margin=2:padding=4:color=white","-frames:v","1","-q:v","2",str(out/(name+".jpg"))],input=b"".join(frames),check=True)
    plate("collar-views",[("readingTea",3.071,"angle","collar","取壶",185),("readingTea",10.5,"front","collar","饮茶",185),
        ("idle",.2,"right","collar","右侧",185),("idle",.2,"back","collar","后领",180),
        ("readingTea",0,"front","collar","读书",180),("arc",3.13,"angle","collar","抬臂",180)])
    plate("watch-fit",[("seatWatch",1.2,"watchFace","Hand","看表 · 表盘",185),("seatWatch",1.2,"watchEdge","Hand","看表 · 表带",185),
        ("readingTea",4,"watchEdge","Hand","倒茶 · 腕侧",180),("seatWatch",1.2,"watchBack","Hand","看表 · 表扣",180),
        ("readingTea",0,"eye","torso","看书 · 眼位",185),("seatWatch",1.2,"eye","torso","看表 · 眼位",185)])
    plate("cloth-fit",[("idle",.2,"angle","torso","自然站立",185),("readingTea",10.5,"table","torso","抬杯",185),
        ("reach",.4,"angle","torso","前伸",180),("seatTap",1.57,"angle","torso","屈肘触屏",180),
        ("relax",1.2,"front","hips","坐姿搭膝",185),("arc",3.13,"front","torso","抬臂",185)])

def closeup(p):
    fullscreen(p,1080,640)
    p.add_style_tag(content=".panels span{font-size:19px;color:#f7f3e8;background:#223831cd;font-weight:500;padding:7px 15px}")
    # 逐点检查三种材质确实使用同一个着装姿态和同一份人体网格。
    rows=[]
    for h in (185,180):
        for mode,t in [("readLap",0),("readLap",1.18),("readLap",2.5),("readingTea",3.071),
                       ("readingTea",4),("readingTea",10.5),("readingTea",16.14),("prev",1.46),("across",2.5),("arc",1.66)]:
            show(p,opt("F",mode,t,"angle","torso","cloth",height=h))
            data=p.evaluate("""async () => {
              const lab=study, f=lab.imported.get("F"), model=f.model, orig=f.inspectFile().posed;
              const mesh=model.geometry, items=model.children.find(c=>c.isGroup).children;
              let max=0;
              for (const style of ["paint","paintGrid","cloth"]) {
                await lab.update({...lab.state,style});
                if (mesh !== model.geometry || !model.visible || items.some(m=>m.visible!==(style==="cloth"||m.name.startsWith("Shoe"))))
                  throw Error("模型或衣片切换异常");
                const p=f.inspectFile().posed;
                for (let i=0; i<p.length; i++) max=Math.max(max,Math.abs(p[i]-orig[i]));
              }
              return {vertices:orig.length/3,maxDiffMM:max*1000};
            }""")
            assert data["maxDiffMM"]<.001, (mode,t,data)
            rows.append(dict(height=h,mode=mode,t=t,**data))
    write("paint",rows)
    print("同帧蒙皮",len(rows),max(r["maxDiffMM"] for r in rows),flush=True)
    def tile(name,frames,grid="2x2",size="837:496"):
        subprocess.run(["ffmpeg","-v","error","-y","-f","image2pipe","-framerate","1","-c:v","mjpeg","-i","-","-vf",f"scale={size},tile={grid}:margin=2:padding=4:color=white","-frames:v","1","-q:v","2",str(out/(name+".jpg"))],input=b"".join(frames),check=True)
    def shot(v,t,label,style="paint",mode="readLap"):
        show(p,opt("F",mode,t,v,"torso",style,height=185))
        p.locator(".panels span").evaluate("(e,label)=>e.textContent=label",label)
        return p.screenshot(type="jpeg",quality=95)
    poses=[("deskTop",0,"俯视"),("deskSide",0,"侧面近读"),("eye",0,"阅读眼位"),("deskSide",2.5,"右手搭腿")]
    for style in ("paint","cloth"):
        tile("close-reading" if style=="paint" else "close-cloth",[shot(*row,style) for row in poses])
    tile("paint-fit",[shot(v,t,label,style,"readingTea") for v,t in [("table",3.071),("deskSide",10.5)]
        for style,label in [("paint","贴身彩绘"),("paintGrid","彩绘网格"),("cloth","成衣")]],"3x2","630:374")
    p.set_viewport_size({"width":960,"height":570})
    original=out/"reading-before.jpg"
    if original.exists():
        tile("reading-head",[original.read_bytes(),shot("deskSide",.5,"调整后","cloth","readingTea")],"2x1","780:464")
    p.set_viewport_size({"width":1152,"height":680})
    p.locator(".panels span").evaluate("e=>e.textContent='鱼来　/　近读与搭腿　·　F185'")
    movie(p)


def deskfilm(p):
    show(p,opt("F","readingTea",4,"table","torso","cloth"))
    p.screenshot(path=out/"lab-29.jpg",quality=92)
    fullscreen(p,1280,640)
    marks=[(.5,"读书"),(2,"取壶"),(4,"倒茶"),(10.5,"饮茶"),(12.5,"放杯"),(14,"再读")]
    p.add_style_tag(content=".panels span{font-size:21px;color:#f7f3e8;background:#223831cd;font-weight:500;padding:8px 16px}")
    # 同一时钟的俯视和眼位，核对两页及落手位置。
    frames=[]
    for view,t,name in [("deskTop",.5,"伏案读书"),("eye",.5,"阅读眼位"),("deskTop",4,"倒茶"),("deskTop",10.5,"饮茶")]:
        show(p,opt("F","readingTea",t,view,"torso","cloth"))
        p.locator(".panels span").evaluate("(e,label)=>e.textContent=label",name)
        frames.append(p.screenshot(type="jpeg",quality=95))
    subprocess.run(["ffmpeg","-v","error","-y","-f","image2pipe","-framerate","1","-c:v","mjpeg","-i","-","-vf","scale=832:416,tile=2x2:margin=2:padding=4:color=white","-frames:v","1","-q:v","2",str(out/"desk-rest.jpg")],input=b"".join(frames),check=True)
    frames=[]
    for i,(t,name) in enumerate(marks,1):
        show(p,opt("F","readingTea",t,"table","torso","cloth",zoom=1.035))
        p.locator(".panels span").evaluate("(e,label)=>e.textContent=label",f"{i:02}　{name}")
        frames.append(p.screenshot(type="jpeg",quality=95))
    subprocess.run(["ffmpeg","-v","error","-y","-f","image2pipe","-framerate","1","-c:v","mjpeg","-i","-","-vf","scale=900:450,tile=2x3:margin=2:padding=4:color=white","-frames:v","1","-q:v","2",str(out/"reading-six.jpg")],input=b"".join(frames),check=True)
    p.locator(".panels span").evaluate("e=>e.textContent='鱼来　/　读书与茶　·　F185'")
    movie(p)

def movie(p):
    fps=24 if task in ("deskfilm","closeup","transition") else 12
    if task=="movie":fullscreen(p,1152,576)
    # 用实验室时钟做定步长重放。直接流入编码器，不在磁盘堆积逐帧文件。
    def film(name,shots):
        cmd=["ffmpeg","-y","-v","error","-f","image2pipe","-framerate",str(fps),"-c:v","mjpeg","-i","-","-an","-vf","scale=in_range=full:out_range=tv,format=yuv420p","-c:v","libx264","-threads","2","-crf","18","-preset","veryfast","-movflags","+faststart",str(out/(name+".mp4"))]
        with subprocess.Popen(cmd,stdin=subprocess.PIPE) as enc:
            for s in shots:
                show(p,s)
                duration=p.evaluate("()=>study.run.duration")
                for i in range(round(duration*fps)):
                    p.evaluate("t=>{study.state.t=t;study.draw()}",i/fps)
                    enc.stdin.write(p.screenshot(type="jpeg",quality=92))
                print(name,s["mode"],flush=True)
            enc.stdin.close()
            if enc.wait():raise RuntimeError("视频编码失败")
    if task=="transition":
        fullscreen(p,1440,780)
        return film("standing-sitting",[opt("F","settle",0,"front","seat","cloth",layout="31")])
    if task=="closeup":
        return film("close-reading",[opt("F","readLap",0,"deskSide","torso","paint")])
    if task=="deskfilm":
        return film("reading-tea",[opt("F","readingTea",0,"table","torso","cloth",zoom=1.035)])
    film("reading",[opt("F","pot",0,"front","seat","cloth",layout="28")])
    film("hands",[opt("F",mode,0,v,"Hand","cloth",layout="hands") for mode,v in [("rodWatch","finger"),("cup","handEye"),("next","handSide")]])
    film("fine",[opt("F",mode,0,"handEye","Hand","cloth",side=side) for mode,side in [("write","R"),("seatSwipe","L")]])
    film("cup",[opt(t=0,focus="torso",zoom=1.25)])
    film("body",[opt("EHF","arc",0,"back","torso",zoom=.65,match="joint"),opt("EF","settle",0,"left","seat","cloth"),opt("EF","extend",0,"left","legs","cloth",side="L")])
    film("eye",[opt("F",mode,0,"eye","seat","cloth") for mode in ["next","cup","rodWatch"]])
    film("life",[opt("F",mode,0,"angle","seat","cloth") for mode in ["pot","seatPhone","unfold","castLine","drawLine"]])


def sweep(p):
    fullscreen(p,800,450)
    suite=[]
    for h in [185,180]:
        for style in ["clay","cloth"]:
            item=p.evaluate("async ([h,s])=>(await import('./assess-f.mjs')).sweep(h,s)", [h,style])
            suite.append(item)
            write("sweep",suite)
            print(h,style,item["count"],flush=True)

def cold(p):
    # 每个方案使用单独无痕上下文，浏览器进程及文件系统缓存仍可能复用。
    browser=p.context.browser
    p.close()
    report=[]
    for scheme in ["E","F"]:
        tab=browser.new_page(viewport={"width":1234,"height":593},device_scale_factor=1)
        tab.route_web_socket("**/*",lambda ws:None)
        try:
            tab.goto(site+"?compare="+scheme+"&match=surface&shot=seat",wait_until="domcontentloaded",timeout=60000)
            tab.wait_for_function("window.study?.r.domElement.dataset.frame && !document.querySelector('strong')",timeout=60000)
            row=tab.evaluate("""()=>{const r=study.r,gl=r.getContext(),dbg=gl.getExtension("WEBGL_debug_renderer_info");
              const ready=performance.now()
              gl.readPixels(1,1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
              return {scheme:study.state.scheme,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,
              gpu:gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL),ready,complete:performance.now(),heap:performance.memory.usedJSHeapSize,
              files:performance.getEntriesByType("resource").filter(o=>o.name.includes(".glb")).map(o=>[o.name.split("/").at(-1),o.transferSize,o.duration])}}""")
            report.append(row)
            print(row,flush=True)
        finally:
            tab.close()
    write("cold-"+("mx" if high else "iris"),report)

def repeat(p):
    # 驱动动态调频时，保留每轮时钟和整卡显存观测，不强制修改笔记本电源计划。
    fullscreen(p,960,540)
    records=[]
    def clock():
        try:
            return subprocess.check_output(["nvidia-smi","--query-gpu=pstate,clocks.current.graphics,clocks.current.memory,temperature.gpu,memory.used","--format=csv,noheader,nounits"],text=True,timeout=4).strip()
        except (OSError,subprocess.SubprocessError):return None
    for w,h in [(960,540),(1920,1080)]:
        fullscreen(p,w,h)
        for a in ["EF","FE"]:
            for style in ["clay","cloth"]:
                before=clock()
                d=p.evaluate("async opts=>(await import('./assess-f.mjs')).speed(opts)",dict(style=style,variants=a,count=54))
                d.update(before=before,after=clock())
                records.append(d)
                print(w,style,a,before,d["after"],[d["runs"][k]["gpu"]["median"] if d["runs"][k]["gpu"] else None for k in "EF"],flush=True)
                write("repeat-"+("mx" if high else "iris"),records)

def performance(p):
    name="mx" if high else "iris"
    def memory():
        try:
            return int(subprocess.check_output(["nvidia-smi","--query-gpu=memory.used","--format=csv,noheader,nounits"],text=True,timeout=4).strip())
        except (OSError,ValueError,subprocess.SubprocessError):
            return None
    fullscreen(p,960,540)
    output={"startGPU":memory(),"cases":[]}
    def case(style,ids="EF",n=36,mode="relax",**flags):
        d=p.evaluate("async opts=>(await import('./assess-f.mjs')).speed(opts)",dict(style=style,variants=ids,count=n,mode=mode,flags=flags))
        d["mxBoardMiB"]=memory()
        output["cases"].append(d)
        print(d["size"],style,ids,mode,flags, {k:(v["gpu"] and v["gpu"]["median"],v["cpu"]["median"],v["triangles"]) for k,v in d["runs"].items()},flush=True)
        write("speed-"+name,output)
    case("clay","H",16)
    print(output["cases"][0]["gpu"],flush=True)
    case("clay","G",18)
    case("clay","W",18)
    case("clay","P",18)
    case("clay","EF")
    case("cloth","FE")
    for limit in ("4","8","12"):case("clay","F",24,influences=limit)
    case("clay","F",24,shape=False)
    case("clay","EF",64,"cup")
    fullscreen(p,1920,1080)
    case("clay","FE")
    case("cloth","EF")
    case("cloth","FE",64,"cup")

def fitperf(p):
    records=[]
    for w,h in [(960,540),(1920,1080)]:
        fullscreen(p,w,h)
        for order in ("EF","FE"):
            d=p.evaluate("async opts=>(await import('./assess-f.mjs')).speed(opts)",dict(mode="readingTea",style="cloth",variants=order,count=96,flags={"view":"table","focus":"torso"}))
            records.append(d)
            print(w,order,d["gpu"],{k:round(v["cpu"]["median"],2) for k,v in d["runs"].items()},flush=True)
    write("fitperf-"+("mx" if high else "iris"),records)

def handperf(p):
    fullscreen(p,960,540)
    data=[]
    for mode in ("cup","next"):
        for layer in ("original","refine"):
            d=p.evaluate("async opts=>(await import('./assess-f.mjs')).speed(opts)",dict(style="cloth",mode=mode,variants="EF",count=42,flags={"handLayer":layer}))
            data.append(d)
            print(d["gpu"],mode,layer,d["runs"]["F"]["cpu"]["median"],flush=True)
            write("handperf-"+("mx" if high else "iris"),data)

def hands(p):
    fullscreen(p,960,540)
    d=p.evaluate("async()=> (await import('./assess-f.mjs')).handMeasures()")
    write("hands",d)
    print(len(d),flush=True)

def fit(p):
    blender=Path("C:/Program Files/Blender Foundation/Blender 5.2/blender.exe")
    if not blender.exists():blender="blender"
    fullscreen(p,750,435)
    records=[]
    short="short" in sys.argv
    cases=[("readingTea", [0,1.4,1.75,2,2.5,3,3.071,4,5.75,6.4,7,8.2,8.5,9,9.6,10.5,11.7,12.5,13.1,14,15.58,15.68,15.81,16.14,16.4,16.55,16.62,16.68,17,18.47]),("prev",[.68,.84,1,1.08,1.18,1.3,1.42,1.54,1.66,1.95,2.1,2.42,2.62]),("readLap",[0,.8,1,1.1,1.125,1.16,1.24,1.33,1.54,1.76,1.9,2.04,2.15,2.5,3.14,3.88]),("seatWatch",[.25,.5,.8,1.2,1.7,2.2]),("seatSwipe",[1.57]),("rodWatch",[1.2]),("standWatch",[1.2]),("standPhone",[1.007]),("seatTap",[1.57]),("relax",[1.2]),("idle",[0,.2,.75,1.5,2.25,3,3.75,4.5,5.25,6]),("settle",[0,.48,.54,.56,.58,.6,.62,.64,.66,.7,.75,.95,1.1,1.2,1.25,1.3,1.34,1.36,1.38,1.4,1.42,1.44,1.46,1.5,1.6,2.35]),("extend",[2.9]),("reach",[.4]),("abduct",[1.1]),("across",[2.4]),("arc",[1.66,2.4,3.13])]
    if short: cases=[("readingTea",[0,1.5,4,8.5,10.5,15.68,16.14,16.62]),cases[1]]
    for h in ([185] if short else [185,180]):
        with subprocess.Popen([str(blender),"-b","--factory-startup","--disable-autoexec","--python-exit-code","1","-P",str(root/"fit_audit.py")],stdin=subprocess.PIPE,stdout=subprocess.PIPE) as proc:
            first=True
            for mode,times in cases:
                for t in times:
                    show(p,opt("F",mode,t,"angle","torso","cloth",height=h))
                    meshes=p.evaluate("async first=>(await import('./assess-f.mjs')).fittedSurfaces(first)",first)
                    first=False
                    proc.stdin.write(json.dumps(meshes,separators=(",",":")).encode()+b"\n")
                    proc.stdin.flush()
                    while True:
                        line=proc.stdout.readline()
                        if not line:raise RuntimeError("Blender 碰撞检查中止")
                        if line.startswith(b"FIT "):break
                        print(line.decode("utf8","replace")[:200],flush=True)
                    result=json.loads(line[4:])
                    records.append(dict(height=h,mode=mode,t=t,overlap=result))
                    print(h,mode,t,{name:row[:2] for name,row in result.items()},flush=True)
            proc.stdin.write(b"end\n")
            proc.stdin.close()
            if proc.wait():raise RuntimeError("检查失败")
    write("fit-short" if short else "fit",records)
    collisions=[(v["height"],v["mode"],v["t"],list(v["overlap"])) for v in records if v["overlap"]]
    if collisions:raise AssertionError(collisions)
    print("通过网格检查",len(records),flush=True)

def posture(p):
    fullscreen(p,1320,710)
    p.add_style_tag(content=".panels span{font-size:17px;color:#fffaf0;background:#223831d6;padding:7px 14px}")
    records=[]
    def save(name):
        p.screenshot(path=out/(name+".jpg"),quality=95)
    def sample(scheme,mode,t,style,h=185,layout="normal",focus="seat"):
        show(p,opt(scheme,mode,t,"left",focus,style,height=h,layout=layout))
        rows=p.evaluate("""()=>{
          const rows=[];
          for(const id of study.state.scheme){
            const rig=study.models.get(id).rig, f=id==="H"?study.native:study.imported.get(id);
            const at=n=>f?f.current[n].clone():rig.pos(n);
            const flex=["L","R"].map(s=>{
              const a=at("Thigh"+s),b=at("Shin"+s),c=at("Foot"+s);
              return +(a.sub(b).angleTo(b.sub(c))*180/Math.PI).toFixed(3);
            });
            const arm=["L","R"].map(s=>{
              const upper=at("Upper"+s),fore=at("Fore"+s),hand=at("Hand"+s);
              return {elbow:Math.round(fore.x*1000),wrist:Math.round(hand.x*1000),
                  flex:+(upper.sub(fore).angleTo(fore.sub(hand))*180/Math.PI).toFixed(2)};
            });
            const c=f?.contact(), trunk=at("UpperL").lerp(at("UpperR"),.5).sub(at("ThighL").lerp(at("ThighR"),.5));
            const mm=ps=>ps?.map(x=>+x.toFixed(3));
            rows.push({id,flex,arm,feet:mm(c?.feet),shoulderFromHip:mm(trunk.toArray().map(x=>x*1000)),
              soles:Number.isFinite(c?.sole)?c.sole:null,seat:Number.isFinite(c?.seat)?c.seat:null,
              buttocks:mm(c?.contactSides),count:c?.patches,cloth:Number.isFinite(c?.clothSeat)?c.clothSeat:null});
          }
          return rows;
        }""")
        records.append(dict(mode=mode,t=t,style=style,height=h,readings=rows))
        return rows
    for h in [185,180]:
        ids="EHF" if h==185 else "EF"
        for style in ["uniform","paint","cloth"]:
            scheme=ids if style=="uniform" else "F"
            for t in [0,.2,1.5,3]:
                for row in sample(scheme,"idle",t,style,h):
                    assert all(1<x<3.5 for x in row["flex"]), (h,row)
                    if row["id"] in ("H","F"):
                        for hand in row["arm"]:
                            assert abs(hand["elbow"])<250 and abs(hand["wrist"]-hand["elbow"])<22 and 8<hand["flex"]<24, row
                    if row["feet"]:
                        floor=row["feet"] if style=="uniform" else [row["soles"]]
                        assert max(map(abs,floor))<1, (h,row)
                if t==.2 and style=="uniform": save("standing-"+str(h))
            for mode,t in [("relax",1.2),("settle",2.35),("readingTea",0),("readingTea",4),("readingTea",10.5),("readLap",2.5),("next",1.64),("seatWatch",1.2)]:
                for row in sample(scheme,mode,t,style,h):
                    if not row["buttocks"]: continue
                    assert max(map(abs,row["buttocks"]))<1 and min(row["count"])>1, (mode,h,row)
                    if style=="cloth": assert abs(row["cloth"])<1, (mode,h,row)
        for style in ["paint","cloth"]:
            sample("F","idle",.2,style,h,"31","torso")
            save(f"arms-{style}-{h}")
        sample("F","readingTea",0,"paint",h,"32")
        save("seated-"+str(h))
    # 三视图的末列和单视图应当是同一副姿势，换机位不能累积动作修正。
    for h in [185,180]:
        for mode,t in [("idle",.2),("settle",.62),("settle",1.4),("settle",2.35),("settle",5.25)]:
            def snapshot(layout):
                show(p,opt("F",mode,t,"left","seat","cloth",height=h,layout=layout))
                return p.evaluate("()=>study.imported.get('F').editPose().flatMap(row=>row.slice(1))")
            a,b=snapshot("normal"),snapshot("31")
            assert len(a)==len(b)>0 and max(abs(x-y) for x,y in zip(a,b))<1e-5,(h,mode,t)
    write("posture",records)
    print("站坐检查",len(records),flush=True)
    def tile(name,frames,grid,w=660,h=420):
        subprocess.run(["ffmpeg","-v","error","-y","-f","image2pipe","-framerate","1","-c:v","mjpeg","-i","-","-vf",f"scale={w}:{h},tile={grid}:margin=2:padding=3:color=white","-frames:v","1","-q:v","2",str(out/(name+".jpg"))],input=b"".join(frames),check=True)
    def photo(view,label,style,mode="idle",t=.2,focus="seat",zoom=1):
        show(p,opt("F",mode,t,view,focus,style,height=185,layout="normal",zoom=zoom))
        p.locator(".panels span").evaluate("(e,l)=>e.textContent=l",label)
        return p.screenshot(type="jpeg",quality=95)
    p.set_viewport_size({"width":530,"height":780})
    tile("neutral-fit",[photo(v,l+" · "+title,style) for style,title in [("paint","贴身"),("cloth","成衣")] for v,l in [("front","正面"),("left","侧面"),("back","背面")]],"3x2",460,677)
    p.set_viewport_size({"width":820,"height":560})
    tile("seated-contact",[photo("left",label+" · "+title,style,mode,t,"hips",1.22) for mode,t,label in [("relax",1.2,"坐凳"),("readingTea",0,"坐读")] for style,title in [("paint","贴身"),("cloth","成衣")]],"2x2",738,504)
    p.set_viewport_size({"width":880,"height":630})
    tile("linen-motion",[photo("table",label+" · "+title,style,"readingTea",t,"torso") for style,title in [("paint","贴身"),("cloth","成衣")] for t,label in [(2,"取壶"),(4,"倒茶"),(10.5,"饮茶")]],"3x2",660,472)

def run(p):
    if task=="compare":
        fullscreen(p,1080,540)
        results=p.evaluate("async()=> (await import('./assess-f.mjs')).compare()")
        write("compare",results)
        print(results["rest"],flush=True)
        for k,v in list(results.items())[1:]:print(k,v["blender"],v["portable"],v["native"],flush=True)
    else:
        options={fn.__name__:fn for fn in [posture,bake,desk,deskfilm,closeup,outfit,fit,capture,handcheck,movie,sweep,fitperf,handperf,hands,performance,repeat]}
        options["transition"]=movie
        options[task](p)

def links(p):
    checks = [
        ("shot=arms","31","idle",185),
        ("shot=settle&play","31","settle",185),
        ("shot=settle&cloth&height=180","31","settle",180),
        ("shot=arms&cloth&height=180","31","idle",180),
        ("shot=neutral","normal","idle",185),
        ("shot=sitting","32","readingTea",185),
        ("shot=sitting&cloth&height=180","normal","readingTea",180),
        ("shot=linen&play","normal","readingTea",185),
        ("shot=closeRead","normal","readLap",185),
        ("shot=closeRead&side&play","normal","readLap",185),
        ("shot=closeRead&eye&height=180","normal","readLap",180),
        ("shot=closeRead&lap&cloth","normal","readLap",185),
        ("shot=paint&grid","normal","readingTea",185),
        ("shot=collar","normal","readingTea",185),
        ("shot=collar&height=180","normal","readingTea",180),
        ("shot=fitWatch","normal","seatWatch",185),
        ("shot=readingTea&play","normal","readingTea",185),
        ("shot=readingTea&quad&height=180","28","readingTea",180),
        ("shot=readingTea&eye","normal","readingTea",185),
        ("shot=readingTea&over","normal","readingTea",185),
        ("shot=readPour&play", "28", "pot", 185),
        ("shot=readPour&height=180", "28", "pot", 180),
        ("compare=EHF&shot=tea&match=surface&play", "normal", "cup", 185),
        ("compare=EF&height=180&shot=extend&match=surface&cloth", "normal", "extend", 180),
        ("hands&shot=rodHand&cloth", "hands", "rodWatch", 185),
        ("hands&shot=pageHand&cloth", "hands", "next", 185),
        ("hands&shot=cupHand&cloth", "hands", "cup", 185),
    ]
    for query, layout, mode, height in checks:
        p.goto(site+"?"+query,wait_until="domcontentloaded",timeout=60000)
        p.wait_for_function("""() => window.study?.r.domElement.dataset.frame
            && !document.querySelector("strong")""",timeout=55000)
        info=p.evaluate("()=>JSON.parse(study.r.domElement.dataset.frame)")
        assert (info["layout"], info["mode"], info["height"]) == (layout,mode,height), info
        if "&play" in query:
            p.wait_for_function("t => Math.abs(study.state.t-t)>.1",arg=info["t"],timeout=12000)
            p.get_by_role("button",name="暂停",exact=True).click()
        if query=="shot=closeRead":
            assert info["view"]=="deskTop" and info["style"]=="paint"
            for label,v,t in [("侧面近读","deskSide",0),("阅读眼位","eye",0),("单手搭腿","deskSide",2.5),("伏案俯视","deskTop",0)]:
                p.get_by_role("button",name=label,exact=True).click()
                p.wait_for_function("([v,t])=>study.state.view===v&&study.state.t===t",arg=[v,t],timeout=10000)
            for label,style in [("彩绘网格","paintGrid"),("成衣","cloth"),("贴身彩绘","paint")]:
                p.get_by_role("button",name=label,exact=True).click()
                p.wait_for_function("s=>study.state.style===s&&study.state.view==='deskTop'&&study.state.t===0",arg=style,timeout=10000)
            p.screenshot(path=out/"lab-30.jpg",quality=92)
        if query=="shot=closeRead&lap&cloth":
            assert info["view"]=="deskSide" and info["t"]==2.5 and info["style"]=="cloth"
        if query=="shot=paint&grid":assert info["style"]=="paintGrid"
        if query.startswith("shot=collar"):
            assert info["view"]=="front" and info["scheme"]=="EF" and info["focus"]=="collar" and info["t"]==3.071
        if query=="shot=readingTea&over":assert info["view"]=="deskTop"
        if query=="shot=readingTea&play":
            for label,t in [("取壶",2),("饮茶",10.5),("再读",14),("翻页",16.14)]:
                p.get_by_role("button",name=label,exact=True).click()
                p.wait_for_function("t=>study.state.t===t",arg=t,timeout=10000)
            p.get_by_role("button",name="四视图",exact=True).first.click()
            p.wait_for_function("study.state.layout==='28' && study.state.t===16.14")
            p.get_by_role("button",name="伏案俯视",exact=True).first.click()
            p.wait_for_function("study.state.view==='deskTop' && study.state.layout==='normal' && study.state.t===16.14")
            p.get_by_role("button",name="同机位",exact=True).click()
            p.wait_for_function("study.state.view==='table' && study.state.layout==='normal'")
        if query=="shot=readPour&play":
            show(p,opt("F","pot",3,"front","seat","cloth",layout="28"))
            p.screenshot(path=out/"lab-28.jpg",quality=92)
        if query.startswith("compare=EHF"):
            show(p,opt())
            p.screenshot(path=out/"lab.jpg",quality=92)
        print("ok",query,flush=True)

def main():
    with sync_playwright() as pw:
        b=pw.chromium.launch(args=["--enable-gpu","--use-angle=d3d11",
            "--force-high-performance-gpu" if high else "--force-low-power-gpu",
            "--enable-precise-memory-info"])
        p=b.new_page(viewport={"width":1440,"height":813},device_scale_factor=1)
        p.route_web_socket("**/*",lambda ws: None)
        errors=[]
        p.on("pageerror",lambda e: errors.append(str(e)))
        p.on("console", lambda m: print(m.type,m.text[:1500],flush=True) if m.type in ("error","warning") else None)
        p.on("console", lambda m: errors.append(m.text[:500]) if m.type=="error" else None)
        try:
            if task=="cold":return cold(p)
            if task=="links":
                links(p)
                if errors:raise RuntimeError(errors[:3])
                return
            p.goto(site+("?compare=A" if task=="performance" else ""),wait_until="networkidle")
            p.wait_for_function('window.study?.run && !document.querySelector("strong")',timeout=50000)
            run(p)
            if errors: raise RuntimeError(errors[:3])
        finally:
            b.close()

if __name__ == "__main__": main()

