"""带发结构、光照与姿势。对照图各格由 WebGL 或独立的 Cycles 工程直接输出。"""
import base64,subprocess
from test import out
def groom(pg,sheet,snap):
    cells=[]
    for i,(label,angle) in enumerate(zip(['正面','左侧','背面','头顶','右后方','前上方'],[(0,0),(90,0),(180,0),(0,66),(-137,6),(0,21)])):
        opts=dict(span=.39,hair=True,angles=angle,center=[0,1.708,.015])
        cells+=[('40d    ·    '+label,'40d',[i]),('Head-B    ·    '+label,'GR',opts),('独立发型    ·    '+label,'GR',dict(opts,style='发型单独'))]
    sheet('hair-structure','短发结构    /    参考机位近似',3,428,428,cells)
    def pair(o):return [('G1','G1',o),('Head-B','GR',o)]
    cells=[]
    for light in ['参考柔光','结构光','左侧光','右侧光','窗边日光','室内暖灯','户外阴天','傍晚逆光']:
        o=dict(hair=True,span=.345,center=[0,1.728,.014],light=light)
        cells+=[(light+'   ·   '+name,id,v) for name,id,v in pair(o)]
    sheet('light-hair','同机位光照    /    每组左 G1、右 Head-B',4,393,393,cells)
    cells=[]
    for label,o in [
        ('额发',dict(center=[0,1.780,.088],span=.218)),('耳上',dict(view='左侧',center=[.055,1.763,.01],span=.24)),
        ('发顶',dict(view='正上方',center=[0,1.751,0],span=.256)),('后枕',dict(view='背面',span=.245,center=[0,1.755,-.05]))]:
        o['hair']=True
        cells+=[(name+'    ·    '+label,k,v) for name,k,v in pair(o)]
        cells.append(('Head-B    ·    引导线','GR',dict(o,style='头皮与发束')))
    sheet('hair-macro','发根、主发流与轮廓    /    导线只属于本次独立发型',3,471,426,cells)
    cells=[]
    for label,part in [('头颈','半身'),('自然垂臂','全身'),('侧面比例','全身')]:
        o=dict(hair=True,part=part,view='左侧' if label=='侧面比例' else '正面')
        cells+=[(name+'    ·    '+label,k,v) for name,k,v in pair(o)]
    sheet('body-scale','头颈与身体比例    /    相同站姿和机位',3,412,660,cells[0::2]+cells[1::2])
    cells=[]
    for body,label in zip(['bind','study','stand','reach','lateral','elbow','deep','sit','read','smile'],['绑定','站姿','垂臂','前伸','侧举','屈肘','深屈','坐下','低头','微笑']):
        cells.append((label,'GR',dict(body=body,hair=True,view='左前 45°' if body in ['reach','elbow','deep','read','sit'] else '正面',part='半身',span=1.10)))
    for label,inp in [('仰视',[-18,12,0,-8,0,0,0,0,0,0,.4]),('左转',[3,-30,1,2,-6,0,0,0,0,0,.3])]:
        cells.append((label,'GR',dict(input=inp,hair=True,span=.43,center=[0,1.719,.014])))
    sheet('poses','头颈与发型跟随    /    G1 既有姿态和两种转头',4,393,441,cells)
    cells=[]
    for i,label in enumerate(['自然平视','半闭眼','闭眼','阅读','抬眼','远望','浅笑','专注','放松']):
        cells += [('40c  ·  '+label,'40c',[i,.83,.5,.453]),('带发  ·  '+label,'GR',dict(preset=i,hair=True,span=.345,center=[0,1.722,.0165]))]
    sheet('express-hair','40c    /    带发静态表情',6,329,329,cells)
    cells=[]
    for label,v,j,tag,span in [('正面',0,0,'face',.365),('斜侧',43,0,'hair-three',.355),('眨眼',-16,2,'blink',.349),('阅读',61,3,'read',.39)]:
        cells += [('Three.js   ·   '+label,'GR',dict(preset=j,hair=True,span=span,angles=[v,0],center=[0,1.707,.018])),('Cycles   ·   '+label,'cycles',[tag])]
    sheet('render-hair','Head-B   /   同机位与头骨动作',4,456,456,cells)
    sheet('final','40a    /    正面平视',3,547,547,[('40a    ·    参考','40a',[0,.9,.5,.464]),('Head-B    ·    Three.js','GR',dict(hair=True,span=.365,center=[0,1.707,.018])),('Head-B    ·    Blender Cycles','cycles',['face'])])
def play(pg,mode):
    orbit=mode=='turn'
    dst=out/('turntable.mp4' if orbit else 'hair-motion.mp4')
    cmd=['ffmpeg','-loglevel','error','-y','-f','image2pipe','-framerate','24','-vcodec','mjpeg','-i','-','-pix_fmt','yuv420p','-c:v','libx264','-threads','3','-crf','16','-movflags','+faststart',str(dst)]
    p=subprocess.Popen(cmd,stdin=subprocess.PIPE)
    try:
        for i in range(240 if orbit else 360):
            raw=pg.evaluate("""([i,orbit])=>gr.shot({hair:true,...(orbit?{angles:[i*1.5,0]}:{input:gr.sample(i/24)}),span:.37,center:[0,1.711,.012]},864,864,['GR'])""",[i,orbit])
            p.stdin.write(base64.b64decode(raw))
    finally:
        p.stdin.close()
        if p.wait():raise RuntimeError('视频写入失败')
