"""从本地 Vite 加载实物，固定相机拍摄，保留异常与图形设备名称。"""
from pathlib import Path
import json,sys,base64,subprocess
from playwright.sync_api import sync_playwright
out=Path(__file__).resolve().parents[1]/'views/gr'
url='http://127.0.0.1:5184/experiments/character-deformation/gr/'
def test(page,modes):
    def snap(name,o={},w=520,h=520,ids=['G1','GR']):
        a=page.evaluate('q=>gr.shot(...q)',[o,w,h,ids])
        (out/(name+'.jpg')).write_bytes(base64.b64decode(a))
    def sheet(name,title,cols,w,h,cells):
        a=page.evaluate('opt=>gr.sheet(opt)',dict(cols=cols,w=w,h=h,title=title,cells=cells))
        (out/(name+'.jpg')).write_bytes(base64.b64decode(a))
    views=['正面','左前 45°','左侧','右前 45°','右侧','背面']
    def pair(o,label=''):
        return [('G1  ·  '+label,'G1',o),('G1.1  ·  '+label,'GR',o)]
    for mode,hair,ref in [('bare',False,'40b'),('look',True,'40a')]:
        if mode not in modes:continue
        cells=[]
        for i,v in enumerate(views):
            o=dict(view=v,hair=hair,span=.408,center=[0,1.702,.0165])
            cells+=[(ref+'  ·  '+v,ref,[i])]+pair(o,v)
        sheet(mode,ref+'    /    '+('短发与五官' if hair else '无发骨相')+'      ·      参考为近似机位',3,456,456,cells)
    if 'bare' in modes:
        cells=[]
        for name,cell,o in [
          ('眼周',[0,.357,.5,.419],dict(part='眼睛',span=.146)),('鼻唇',[0,.31,.5,.559],dict(part='鼻唇',span=.127)),
          ('左侧面',[2,.46,.338,.528],dict(view='左侧',span=.188,center=[0,1.69,.082])),
          ('右侧面',[4,.46,.662,.528],dict(view='右侧',span=.188,center=[0,1.69,.082])),
          ('耳廓',[2,.247,.564,.474],dict(view='左侧',span=.102,part='耳朵'))]:
            cells+=[('40b  ·  '+name,'40b',cell)]+pair(o,name)
        sheet('structure','额鼻转折、上下唇、颏部与耳根     /     等比局部',3,410,410,cells)
        cells=[]
        for v in ['轻俯视','轻仰视','半身']:
            cells+=[('40b · 正面参考','40b',[0])]+pair(dict(part='半身' if v=='半身' else '头部',view='正面' if v=='半身' else v),v)
        sheet('angle','俯仰与颈根    /    40b 无同角度参考',3,399,399,cells)
    if 'rim' in modes:
        sheet('rim','下眼睑     /     同一机位与光照',2,426,212,[
            ('调整前    ·    虹膜外侧有折点','rim',['lid-prior-t0']),
            ('调整后    ·    顺接外眼角','rim',['t0'])])
        cells=[]
        for light in ('参考柔光','结构光'):
            for v in ('正面','左前 45°'):
                cells.append((light+'   ·   '+v,'GR',dict(view=v,part='眼睛',span=.033,center=[.03345,1.734,.091],light=light)))
        sheet('rim-angles','下睑缘与眼下起伏     /     材质、白模',2,628,363,cells)
    if 'movie' in modes:
        # 帧序列只经管道传递，避免额外保留数百张图片。
        dst=out/'bare-motion.mp4'
        cmd=['ffmpeg','-loglevel','error','-y','-f','image2pipe','-framerate','24','-vcodec','mjpeg','-i','-','-pix_fmt','yuv420p','-c:v','libx264','-threads','3','-crf','16','-movflags','+faststart',str(dst)]
        proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
        try:
            for i in range(360):
                buf=page.evaluate('''i=>gr.shot({input:gr.sample(i/24),span:.339,center:[0,1.707,.015]},864,864,['GR'])''',i)
                proc.stdin.write(base64.b64decode(buf))
        finally:
            proc.stdin.close()
            if proc.wait():raise RuntimeError('视频写入失败')
    if 'eyes' in modes:
        sheet('portrait','无发    /    正面平视     ·     近似机位',3,510,510,[
           ('40b   ·   造型参考','40b',[0,.798,.5,.459]),
           ('G1.1   ·   Three.js','GR',dict(span=.323,center=[0,1.717,.0165])),
           ('G1.1   ·   Blender Cycles','cycles',['bare'])])
        sheet('faces','无发    /    参考柔光',2,540,540,[
           ('40b   ·   造型参考','40b',[0,.798,.5,.459]),
           ('G1.1   ·   本轮调整','GR',dict(span=.323,center=[0,1.717,.0165]))])
        cells=[]
        labels=['自然平视','半闭眼','闭眼','低头阅读','从书上抬眼','看远处','浅笑','专注浮漂','放松休息']
        for i,label in enumerate(labels):
            cells += [('40c  ·  '+label,'40c',[i,.778,.5,.425]),('无发  ·  '+label,'GR',dict(preset=i,span=.306,center=[0,1.722,.0165]))]
        sheet('expression','40c    /    无发表情测试     ·     参考含发型',6,305,305,cells)
        close=dict(part='眼睛',center=[0,1.737,.09],span=.051)
        sheet('comparison','无发    /    眉眼与静息视线',1,930,320,[
           ('40b    ·    局部参考','40b',[0,.368,.5,.409]),
           ('上次审阅    ·    原灯光','prior',[0]),
           ('本轮调整    ·    参考柔光','GR',close)])
        sheet('eye-lids','睑缘与角膜    /    表情联动',2,660,285,[(labels[j],'GR',dict(close,span=.069,preset=j,center=[.044 if j==5 else 0,[1.737,1.735,1.735,1.701,1.722,1.737][j],.09])) for j in (0,1,2,3,4,5)])
        sheet('review','40b    /    平视、眉眼与侧面',2,575,575,
            sum(([('40b    ·    '+views[i],'40b',[i,.754,.5,.425]),('G1.1    ·    '+views[i],'GR',dict(view=views[i],span=.308,center=[0,1.732,.016]))] for i in (0,1,2)),[]))
        cells=[]
        for light in ['参考柔光','结构光','左侧光','右侧光']:
            cells += [(light+'    ·    '+v,'GR',dict(light=light,view=v,span=.305,center=[0,1.721,.016])) for v in ('正面','左前 45°','左侧')]
        sheet('lighting','独立光照    /    无发结构复查',3,401,401,cells)
    if 'hair' in modes:
        for i,v in enumerate(['正面','左侧','右侧','背面','正上方','左前 45°']):
            snap('hair'+str(i),dict(view=v,hair=True,span=.344),495,495,['GR'])
        url=page.evaluate("()=>gr.bodies.GR.group.userData.atlas.image.toDataURL().split(',')[1]")
        (out/'fibers.png').write_bytes(base64.b64decode(url))
    if 'check' in modes:
        prefix='t'
        for i in (0,1,2,4,3):
            snap(prefix+str(i),dict(preset=i,part='眼睛',span=.054,center=[0,1.737 if i!=3 else 1.705,.09]),1090,390,['GR'])
        snap(prefix+'portrait',dict(span=.308,center=[0,1.721,.008]),745,745,['GR'])
        snap(prefix+'semi',dict(view='左前 45°',span=.28,center=[0,1.726,.015]),680,680,['GR'])
    if 'r1' in modes:
        snap('r1',{'span':.31},533,533)
        snap('r1side',{'view':'左侧','span':.311},501,501)
        snap('r1b',{'preset':2,'part':'眼睛'},470,291)
        snap('r1eyes',{'part':'眼睛'},540,362)
        snap('r1smile',{'preset':6,'view':'左前 45°','span':.31},468,490)
if __name__=='__main__':
    modes=sys.argv[1:] or ['r1']
    with sync_playwright() as pw:
        args=['--enable-gpu','--use-angle=d3d11','--force-low-power-gpu' if 'low' in modes else '--force-high-performance-gpu']
        b=pw.chromium.launch(args=args)
        pg=b.new_page(viewport={'width':1440,'height':920})
        errors=[]
        def err(x):
            print(str(x)[:900],flush=True);errors.append(str(x))
        pg.on('pageerror',err)
        pg.on('console',lambda m:err(m.text) if m.type=='error' else print(m.text[:181]) if m.type=='warning' else None)
        pg.route_web_socket("**/*",lambda ws:None)
        pg.goto(url+('?qa&groom' if 'hair' in modes or 'look' in modes else '?qa'),wait_until='domcontentloaded')
        pg.wait_for_function('()=>!!window.gr',timeout=20000)
        print(pg.evaluate('()=>{const gl=gr.render.getContext(),ext=gl.getExtension("WEBGL_debug_renderer_info");return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):"未知"}'))
        test(pg,modes)
        b.close()
        if errors:raise RuntimeError('浏览器异常')
