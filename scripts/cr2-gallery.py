"""按动作阶段同步基线和新版的实拍。文件可离线打开。"""
from pathlib import Path
import json,math,itertools
from playwright.sync_api import sync_playwright
root=Path('artifacts/02-C-R2')
def get(tag):return json.loads((root/tag/'motion.json').read_text(encoding='utf8'))
old,new=get('r1'),get('r2')
names=dict(cup='拿起茶杯',sip='饮茶',back='放回杯托',pot='提壶与倒茶',next='正向翻页',prev='反向翻页')
def groups(rows):
 return [(phase,list(g)) for phase,g in itertools.groupby(range(len(rows)),lambda i:rows[i]['phase'])]
def angle(r):
 a,b,c=[r[k] for k in ['shoulder','elbow','wrist']]
 x,y,z=math.dist(a,b),math.dist(b,c),math.dist(a,c)
 return round(math.degrees(math.acos(max(-1,min(1,(x*x+y*y-z*z)/(2*x*y))))))
clips={}
for key,label in names.items():
 a,b=old[key],new[key]
 def meta(r,i):
    return [i,angle(r),round(r['bend'])] if r['phase'] not in ['Idle','Read'] else [i,None,None]
 def pick(ids,j,n):return ids[round(j*(len(ids)-1)/max(1,n-1))]
 rows=[]
 for (phase,x),(phase2,y) in zip(groups(a),groups(b),strict=True):
    assert phase==phase2,(key,phase,phase2)
    n=max(len(x),len(y))
    for j in range(n):
        i,k=pick(x,j,n),pick(y,j,n)
        rows.append([phase,meta(a[i],i),meta(b[k],k)])
 clips[key]=[label,rows]
html="""<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>鱼来 · 手部动作对照</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#151f1c;color:#e4e4d7;font:15px/1.65 system-ui;font-variant-numeric:tabular-nums}
main{max-width:2000px;margin:auto;padding:4vw 3vw}header,nav,section,footer{display:flex;gap:12px;align-items:center;flex-wrap:wrap}header{justify-content:space-between}h1{font:normal 26px serif;letter-spacing:.11em}button,select{color:inherit;font:inherit;border:1px solid #526257;background:#263a33;padding:6px 14px;border-radius:6px;cursor:pointer}button:hover,button.active{background:#d0bc91;color:#12231d}
section{margin:26px 0;align-items:flex-start}figure{flex:1 1 340px;margin:0}img{width:100%;aspect-ratio:16/9;background:#1c2824;border-radius:6px}figcaption{margin-bottom:9px;color:#cebc95}input{flex:1;min-width:130px;accent-color:#d4b990}p,output{color:#aebeb4}output{float:right}footer span{min-width:160px}
</style>
<main><header><h1>鱼来　/　手部动作对照</h1><nav></nav></header>
<section><figure><figcaption>R1　70ccb64 <output></output></figcaption><img alt="旧版"></figure>
<figure><figcaption>R2　自然姿态 <output></output></figcaption><img alt="新版"></figure></section>
<footer><button id="play">播放</button><button id="prev">上一帧</button><button id="next">下一帧</button>
<input type="range" min="0" value="0" aria-label="同步进度"><span></span>
<select aria-label="回放速度"><option value="1">正常 1×</option><option value=".5">慢放 ½×</option><option value=".25">慢放 ¼×</option></select></footer>
<p>正式场景实拍 · 按动作阶段对齐，每秒采样 12 帧。较短的阶段重复部分帧。肘角为上臂与前臂的内夹角，腕角为腕骨局部旋转量。空格播放或暂停，左右键逐帧。</p>
<header><h1>同角度近景</h1><div id="detail"></div></header>
<section><figure><figcaption>R1</figcaption><img id="left" alt="原版局部"></figure>
<figure><figcaption>R2</figcaption><img id="right" alt="修正后局部"></figure></section></main>
<script>
const clips=DATA, $=s=>document.querySelector(s),images=document.querySelectorAll('img'),out=document.querySelectorAll('output'),slider=$('input')
const phases={Reach:'伸手',Lift:'提起',Hold:'持杯',Sip:'饮茶',Lower:'放回',Withdraw:'收手与回正',Turn:'翻页',Tip:'倾斜',Pour:'倒茶',Idle:'归位',Read:'阅读'}
let key,rows,index=0,timer,cache=[]
function draw(i){
 index=Math.max(0,Math.min(rows.length-1,i))
 slider.value=index
 const [phase,...sides]=rows[index]
 $('span').textContent=phases[phase]+'　'+(index+1)+' / '+rows.length
 sides.forEach(([n,e,w],j)=>{
 images[j].src=cache[index][j].src
 out[j].textContent=e===null?'':'肘 '+e+'°　腕 '+w+'°'
 })
}
function stop(){clearInterval(timer);timer=null;$('#play').textContent='播放'}
function load(k){
 stop();key=k;rows=clips[k][1];slider.max=rows.length-1
 cache=rows.map(row=>['r1','r2'].map((tag,j)=>{const a=new Image();a.src=tag+'/'+key+String(row[j+1][0]).padStart(3,'0')+'.jpg';return a}))
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.value===k))
 draw(0)
}
Object.keys(clips).forEach(k=>{const b=document.createElement('button');b.textContent=clips[k][0];b.value=k;b.onclick=()=>load(k);$('nav').append(b)})
function run(){if(timer)return stop();if(index===rows.length-1)draw(0);$('#play').textContent='暂停';timer=setInterval(()=>{draw(index+1);if(index===rows.length-1)stop()},1000/(12*Number($('select').value)))}
$('#play').onclick=run
$('select').onchange=()=>{if(timer){stop();run()}}
slider.oninput=()=>{stop();draw(+slider.value)}
$('#prev').onclick=()=>{stop();draw(index-1)}
$('#next').onclick=()=>{stop();draw(index+1)}
onkeydown=e=>{const id={' ':'play',ArrowRight:'next',ArrowLeft:'prev'}[e.key];if(id){e.preventDefault();$('#'+id).click()}}
const stills={hold:'持杯',palm:'掌心',wrist:'腕背',grasp:'握壶',pour:'出水',elbow:'持杯肘部',lift:'提壶肘部',next:'正翻',prev:'反翻'}
for(const [id,name] of Object.entries(stills)){
 const b=document.createElement('button')
 b.textContent=name
 b.onclick=()=>{
  document.querySelectorAll('#detail button').forEach(a=>a.classList.toggle('active',a===b))
  $('#left').src='detail/r1-'+id+'.jpg'
  $('#right').src='detail/r2-'+id+'.jpg'
 }
 $('#detail').append(b)
}
$('#detail button').click()
load('pot');draw(Math.floor(rows.length*.47))
</script></html>"""
page=root/'compare.html'
page.write_text(html.replace('DATA',json.dumps(clips,ensure_ascii=False)),encoding='utf8')
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page(viewport={'width':1440,'height':800})
 p.goto(page.absolute().as_uri())
 p.wait_for_function('Array.from(images).every(i=>i.complete&&i.naturalWidth)')
 p.screenshot(path=root/'compare.png',full_page=True)
 for button in p.locator('#detail button').all():
    button.click()
    p.wait_for_function('Array.from(images).every(i=>i.complete&&i.naturalWidth)')
 for button in p.locator('nav button').all():
    button.click()
    p.wait_for_function('cache.flat().every(a=>a.complete&&a.naturalWidth===960)')
    p.click('#play')
    p.wait_for_function('index>=2')
    p.click('#prev')
    assert p.evaluate('timer===null')
 b.close()

