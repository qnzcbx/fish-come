"""在本地 Vite 页面中对实际 Three.js 网格拍摄，不依赖编辑器当前视角。"""
import base64,subprocess,sys,json
from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path(__file__).resolve().parents[1]/"views/g1"
url="http://127.0.0.1:5184/experiments/character-deformation/g1/"
def check(p,mode):
    def frame(w,h,**q):
        return base64.b64decode(p.evaluate("([q,w,h])=>window.lab.shot(q,w,h)",[q,w,h]))
    def snap(k,w,h,**q):
        (out/(k+".jpg")).write_bytes(frame(w,h,**q))
    def sheet(k,title,cols,w,h,cells):
        data=p.evaluate("q=>window.lab.sheet(q)",dict(title=title,cells=cells,cols=cols,w=w,h=h))
        (out/(k+'.jpg')).write_bytes(base64.b64decode(data))
    if mode=='ui':
        p.get_by_role('button',name='原生 / 精修').click()
        p.wait_for_function("()=>document.querySelector('#labels').textContent.includes('原生')")
        p.get_by_role('button',name='头部',exact=True).click()
        p.get_by_role('button',name='左侧',exact=True).click()
        p.wait_for_function('()=>window.lab.studio.models.Trial')
        p.wait_for_function("()=>document.querySelector('#status').textContent.includes('头部')")
        p.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))')
        p.screenshot(path=str(out/'ear-ui.jpg'),quality=89)
        for title in ['皮肤底色','白模','线框','骨架','短发','转台','转台','透视','复位','骨架','线框','基础肤色','短发','正交','全身','参考对照','正面']:
            p.get_by_role('button',name=title,exact=True).click()
        p.wait_for_function("()=>document.querySelector('#ref img').complete")
        p.screenshot(path=str(out/'studio.jpg'),quality=91)
        p.goto(url+'#hair')
        p.reload()
        p.wait_for_function("()=>!!window.lab&&document.querySelector('#capture img').naturalWidth>0",timeout=20000)
        assert p.locator('#capture').is_visible()
        for button,src in [('左侧','hair'),('右侧','right'),('背面','back'),('俯视','top'),('低头','read'),('标准','hair')]:
            p.get_by_role('button',name=button,exact=True).click()
            p.wait_for_function("src=>{const m=document.querySelector('#capture img');return m.complete&&m.naturalWidth>0&&m.src.endsWith('native-'+src+'.png')}",arg=src)
            if button=='左侧':
                p.screenshot(path=str(out/'hair-ui.jpg'),quality=92)
        p.get_by_role('button',name='34e 发型').click()
        p.set_viewport_size({'width':390,'height':844})
        p.get_by_role('button',name='G1',exact=True).click()
        p.get_by_role('button',name='自然站立').click()
        assert p.evaluate('document.body.scrollWidth <= window.innerWidth')
        p.screenshot(path=str(out/'small-ui.jpg'),quality=86)
    if mode=='fingers':
        def finger(label,center,angle,tilt,span,pose='bind'):
            return [label,dict(part='hand',center=center,pose=pose,angle=angle,tilt=tilt,span=span)]
        sheet('nails','第一人称细节    /    甲床、白边与指腹',3,523,562,[
          finger('左手 · 掌指关节至指尖',[.547,1.008,.237],94,14,.209),
          finger('食指与中指 · 甲缘',[.551,.976,.282],56,19,.086),
          finger('拇指 · 甲弧与甲沟',[.495,1.036,.276],-32,43,.074),
          finger('右手 · 甲床',[-.556,.978,.251],-65,17,.137),
          finger('屈指 · 坐姿',[.108,.62,.535],5,69,.169,'sit'),
          finger('末节侧面与指腹',[.552,.986,.278],-9,-6,.083)])
    if mode=='haircompare':
        cells=[]
        for i,(name,source,col,a,t) in enumerate([('正面','studio',0,0,0),('左侧','studio',2,90,0),('右侧','right',0,-90,0),('背面','back',0,180,0),('俯视','top',0,0,81),('斜前方','studio',1,38,0)]):
            cells += [('34e · '+name,dict(ref='hair',col=i)), ('Humanoit · 发丝',dict(ref=source,col=col)),
                ('G1 · 导线发片',dict(angle=a,part='head',center=[0,1.684,.002] if not t else [0,1.736,0],tilt=t,span=.441 if not t else .364))]
        sheet('hair-compare','G1    /    34e、Hair Studio 实拍与静态发片',3,438,438,cells)
        if (out/'native-read.png').exists():
            cells=[]
            for i,(name,a) in enumerate([('正面',0),('斜前方',38),('左侧',90)]):
                cells += [('Humanoit · '+name,dict(ref='reading',col=i)),
                    ('G1 · 导线发片',dict(angle=a,part='head',pose='read',center=[0,1.675,.041],span=.441))]
            sheet('hair-read','低头阅读    /    原生发丝与静态发片',2,491,491,cells)
    if mode=='apparel':
        cells=[]
        for label,a,pose,center,span in [('腰头与压线',0,'study',[0,.957,0],.455),('后腰',180,'study',[0,.934,0],.453),('坐姿侧面',-90,'sit',[0,.589,.094],.589),('坐姿正面',0,'sit',[0,.603,.19],.601)]:
            cells.append([label,dict(part='waist',angle=a,pose=pose,center=center,span=span)])
        sheet('shorts','贴身运动短裤    /    腰头、翻边和屈髋',2,590,535,cells)
    if mode=='plates':
        for i,a in enumerate([0,90,180,45]):
            cells=[('34  /  体型方向',dict(ref='body',col=i))]
            cells += [(label,dict(ids=[key],angle=a,span=1.988,center=[0,.926,0])) for key,label in [('F','F185  /  历史母版'),('G1','G1  /  原生再拟合与局部修形')]]
            sheet(['compare','compare-side','compare-back','compare-45'][i],'同尺度对照    /    '+['正面','侧面','背面','斜前方 45°'][i],3,392,887,cells)
        for k,label,pose,clay,hair in [('study','标准站立','study',False,True),('natural','自然站姿','stand',False,True),('clay','无纹理白模','study',True,False)]:
            sheet(k,label+'    /    等比例正交',4,448,952,[(n,dict(pose=pose,clay=clay,hair=hair,angle=a,span=2.016)) for a,n in [(0,'正面'),(90,'左侧面'),(180,'背面'),(-45,'右前方 45°')]])
        sheet('selection','体型筛选    /    原生参数 · 同机位',3,414,878,[(n,dict(ids=[k],clay=True,hair=False,span=2.012))for k,n in [('F','F185  /  历史 H185'),('Base','成年男性  /  中性基础初拟'),('Trial','G1  /  最终原生身形')]])
    if mode=='detail':
        def take(label,part='chest',angle=0,pose='study',**extra):
            return [label,dict(part=part,angle=angle,pose=pose,**extra)]
        sheet('torso','肩带与上肢    /    结构与软组织',3,573,546,[
          take('锁骨、胸骨上窝、胸大肌',center=[0,1.387,0],span=.638),take('肩胛、脊柱与背阔肌',angle=180,center=[0,1.382,0],span=.633),take('胸廓厚度','chest',90,center=[0,1.359,0],span=.641),
          take('右腋前后襞','chest',-16,'lateral',tilt=-20,center=[-.191,1.441,0],span=.439,clay=True),take('上臂与肘窝','arm',-32,clay=True,span=.492),take('肩峰与斜方肌','chest',-35,tilt=34,span=.526,center=[-.073,1.478,0])])
        sheet('legs','骨盆、膝与足    /    正交局部',3,496,580,[
          take('腰盆正面','waist',span=.555),take('髋与大腿外侧','waist',90,center=[0,.898,0],span=.617),
          take('大腿与膝','knee',clay=True),take('小腿与跟腱','calf',180,clay=True),take('脚背与趾列','foot',-18,tilt=42,center=[0,.075,.07],span=.558),take('内外踝、足弓与脚跟','foot',78,span=.534,clay=True)])
        sheet('hands','手部    /    掌弓、虎口和放松指形',3,480,558,[
          take('掌侧','hand',-76,'bind',tilt=-31,span=.302),take('手背','hand',119,'stand',span=.294),take('尺侧轮廓','hand',-147,'study',tilt=7),
          take('拇指根部与虎口','thumb',-32,'bind',tilt=-19,clay=True,span=.202),take('自然垂臂指形','hand',27,'stand',span=.291),take('对掌空间','hand',-54,'study',tilt=-18,clay=True,span=.29)])
        sheet('tests','基础形变    /    关节检查帧',3,568,633,[
          take('垂臂 · 放松手指','body',-12,'stand',span=1.32,center=[0,1.246,0]),
          take('双臂前伸','chest',-58,'reach',center=[0,1.469,.305],span=1.218),
          take('右臂侧举 90°','chest',-7,'lateral',span=1.49,center=[-.305,1.389,0]),
          take('屈肘 90°','arm',-70,'elbow',span=.854,center=[-.159,1.321,.138]),take('深屈肘','arm',-99,'deep',center=[-.198,1.314,.078],span=.669),take('坐姿 · 臀部与坐面','body',-90,'sit',span=1.56)])
        sheet('seated','坐姿    /    坐面、腰背和膝部接触',3,524,710,[take('正面','body',0,'sit',span=1.56),take('斜前方','body',-45,'sit',span=1.56),take('严格侧面','body',-90,'sit',span=1.56)])
    if mode=='portraits':
        def head(label,a=0,pose='study',tilt=0,**extra):return [label,dict(part='head',angle=a,pose=pose,tilt=tilt,span=.322,**extra)]
        for hair in (False,True):
            sheet('portrait-hair' if hair else 'portrait-bare',('临时短发' if hair else '无发头型')+'    /    头部五视图',5,408,509,[head(n,a,hair=hair)for a,n in [(90,'左侧'),(45,'左前 45°'),(0,'平视'),(-45,'右前 45°'),(-90,'右侧')]])
        sheet('portrait-compare','面部方向    /    34b 与两代母版',3,500,514,[('34b  /  造型方向',dict(ref='face')),head('F185  /  原始面部',ids=['F']),head('G1  /  眉眼与下颌')])
        sheet('temple','34b 与 G1    /    耳前、耳后与后颈',2,541,551,[
          ('34b · 左侧',dict(ref='face',col=1)),['G1 · 左侧',dict(part='head',center=[0,1.685,.006],span=.442,angle=90)],
          ('34b · 右侧',dict(ref='face',col=4)),['G1 · 右侧',dict(part='head',center=[0,1.685,.006],span=.442,angle=-90)]])
        targets=[]
        for i,(label,a,t) in enumerate([('正面',0,0),('左侧',90,0),('右侧',-90,0),('背面',180,0),('俯视',0,79),('斜前方',45,0)]):
            targets.extend([('34e · '+label,dict(ref='hair',col=i)),('发片 · '+label,dict(angle=a,part='head',center=[0,1.684,.002] if not t else [0,1.736,0],tilt=t,span=.441 if not t else .364))])
        sheet('hair-sheet','34e 与 G1    /    发型轮廓与发片',4,417,418,targets)
        sheet('pigment','耳廓与颈侧    /    同一视角切换光照',2,538,567,[head('工作光',84),head('皮肤底色',84,clay='flat')])
        sheet('portrait-test','头颈    /    仰俯、视线与表情',3,463,492,[head('略微俯视',18,tilt=14),head('略微仰视',-33,tilt=-12),head('后脑勺与发际线',157),head('低头阅读',56,'read'),head('平视'),head('轻微微笑',-19,'smile')])
        snap("bust",1056,1260,part="bust",angle=22,span=.797,center=[0,1.511,0],perspective=True)
    if mode=='spin':
        cmd=['ffmpeg','-v','error','-y','-f','image2pipe','-framerate','24','-c:v','mjpeg','-i','-','-an','-vf','scale=in_range=full:out_range=tv,format=yuv420p','-c:v','libx264','-threads','3','-preset','veryfast','-crf','16','-movflags','+faststart',str(out/'G1-360.mp4')]
        with subprocess.Popen(cmd,stdin=subprocess.PIPE) as enc:
            for i in range(216):
                enc.stdin.write(frame(856,1280,pose='study',angle=360*i/216,span=2.03))
            enc.stdin.close()
            assert enc.wait()==0
    if mode=='native':
        cells=[]
        for i,a in enumerate([0,90]):
            cells += [('34 · 正面' if i==0 else '34 · 侧面',dict(ref='body',col=i))]
            cells += [(label,dict(ids=[key],clay=True,hair=False,angle=a,span=1.988,center=[0,.926,0])) for key,label in [('Raw','初次原生导出'),('Trial','第二轮原生拟合')]]
        sheet('native','原生参数迭代    /    同机位白模 · 未叠加 Blender 修形',3,392,887,cells)
    if mode=="hair":
        # 同一份可拆短发供 Blender 与观察页使用。只传出本项目程序生成的几何。
        for key,attr in [("hair-p","attributes.position"),("hair-i","index"),("hair-c","attributes.color"),("hair-uv","attributes.uv")]:
            data=p.evaluate("""expr=>{
             const o=window.lab.studio.models.G1.style.children.find(x=>x.name.includes("短发"))
             const a=expr==="index"?new Uint32Array(o.geometry.index.array):o.geometry.attributes[expr.split(".")[1]].array
             const bytes=new Uint8Array(a.buffer)
             let s=""
             for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384))
             return btoa(s)
            }""",attr)
            (out/(key+".tmp")).write_bytes(base64.b64decode(data))
        atlas=p.evaluate('''()=>window.lab.studio.models.G1.style.children.find(x=>x.name.includes("短发")).material.map.image.toDataURL().split(',')[1]''')
        (out/'card-atlas.png').write_bytes(base64.b64decode(atlas))
if __name__=="__main__":
    with sync_playwright() as pw:
        b=pw.chromium.launch(args=["--enable-gpu","--use-angle=d3d11","--force-high-performance-gpu"])
        page=b.new_page(viewport={"width":1344,"height":848})
        page.on("pageerror",lambda e: print("ERROR",e))
        page.on("console",lambda m: print(m.type,m.text[:620]) if m.type=="error" else None)
        page.route_web_socket("**/*",lambda ws:None)
        page.goto(url)
        page.wait_for_function("()=>!!window.lab",timeout=15000)
        for i,mode in enumerate(sys.argv[1:] or ["ui"]):
            # 离线拍摄固定渲染尺寸和机位。重新载入后走真实交互绘制路径。
            if i and mode=='ui':
                page.reload()
                page.wait_for_function("()=>!!window.lab",timeout=15000)
            check(page,mode)
        b.close()
