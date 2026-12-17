"""本地离线验收页，对比原始帧并按时间回放玩家中心位置。"""
from pathlib import Path
import json
import os
out=Path(os.getenv('B_OUT','artifacts/01-B'))
route=json.loads((out/'route.json').read_text(encoding='utf8'))
trace=[[round(row[0]),round(476+62*row[1],2),round(313+62*row[2],2)] for leg in route['legs'] for row in leg['track']]
tabs=[
    ['坐姿窗景','baseline/01-window-day','regression/01-window-day'],
    ['入口全景','baseline/11-entrance','regression/11-entrance'],
    ['窗外回看','baseline/07-exterior-overview','regression/07-exterior-overview'],
    ['夜间窗景','baseline/05-window-night','regression/05-window-night'],
    ['画质','low','window','轻量','高画质'],
    ['起身','standing'],['转身','interior'],['开门','door-open'],['门前','steps'],['西侧小径','trail'],
    ['林缘','bounds'],['树根','roots'],['墙脚落叶','leaf-detail'],['水上落叶','afloat'],['岸边','bank'],
    ['钓位','fishing-night','fishing','夜间','白天'],['东侧小径','east'],['返程','return'],['夜间入口','moon-door'],['坐回书桌','reseated'],
    ['环屋俯瞰','overview'],['碰撞','debug'],['活动边界','debug-top']
]
revision=out.name=='01-B-R1'
if revision:
    views={'bounds':'灌木边界','steps':'门外林缘','east':'东侧小径','west':'西侧林下','trail':'走向池塘','light':'枝梢逆光','close':'灌木近景','house':'屋外站姿','back':'入口远看','top':'外围俯瞰','return':'岸边回看','shore':'岸边钓位','window':'坐姿窗景','lamp':'夜间台灯','night':'夜间林缘','moon':'月下小屋'}
    tabs=[[label,'before/'+name,'after/'+name,'01.B','01.B.R1'] for name,label in views.items()]
    tabs += [['指向台灯','hover','off','关灯前','关灯后'],['锁定准星','lock'],['饵盒','tackle'],['窗把手','handle'],['窗扇','sash'],['座椅','chair'],['抽屉','drawer'],['门扇','open'],['拾取代理','picking'],['碰撞边界','boundary']]
for row in tabs:
    for name in row[1:3]:
        assert (out/(name+'.png')).is_file(),name
page="""<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>鱼来 · 环屋小径</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;padding:24px 4vw;max-width:1500px;background:#122823;color:#f5efdb;font:15px/1.6 system-ui}
h1,h2{font:500 32px serif;letter-spacing:.09em;margin:12px 0 16px}
h2{font-size:24px;margin:38px 0 10px}small,p{color:#b1c5b2}
nav,header{display:flex;flex-wrap:wrap;gap:7px}header{justify-content:space-between;margin:14px 0 8px}
button{font:inherit;color:inherit;background:transparent;cursor:pointer;padding:4px 12px;border:1px solid #638175;border-radius:5px}
button[aria-pressed=true],button:hover{color:#16382d;background:#dfebbb}
figure{margin:0;position:relative;--pos:47%}img{display:block;width:100%}
#new{position:absolute;inset:0;clip-path:inset(0 0 0 var(--pos))}
i{position:absolute;left:var(--pos);top:0;bottom:0;width:2px;background:#f9f3d2}
input{width:100%;accent-color:#dfebbb;margin:12px 0}a{color:#e7efc7}
mark{position:absolute;border-radius:50%;transform:translate(-50%,-50%);width:1.65%;aspect-ratio:1;background:#fe572b;border:2px solid white;box-shadow:0 0 0 5px #f6502655}
section{max-width:1100px;margin:auto}output{margin-left:16px}footer{margin:25px 0}
</style>
<small>鱼来　 /　 01.B　　临水小屋</small>
<h1>从窗前走到水边</h1>
<nav></nav>
<header><a target="_blank"></a><a target="_blank"></a></header>
<figure><img id="old"><img id="new"><i></i></figure>
<input id="split" type="range" value="47" aria-label="新旧画面对比">
<section>
<h2>沿实际行走轨迹回放</h2>
<p>圆点按浏览器记录的时间移动。西侧出发，东侧返回。开门、停留和截图时会短暂停顿。</p>
<button id="play">播放路线</button><output></output>
<input type="range" id="clock" value="0" min="0" aria-label="路线进度">
<figure><img src="plan.png" alt="小屋实际可达区域"><mark></mark></figure>
<footer><a href="route.json">实走记录</a>　<a href="soak.json">连续运行</a>　<a href="collision.json">碰撞测试</a>　<a href="regression/metrics.json">机位回归</a></footer>
</section>
<script>
const $=s=>document.querySelector(s),buttons=[]
for (const [title,a,b,l='R2',r='01.B'] of TABS){
 const btn=document.createElement('button');btn.textContent=title;buttons.push(btn)
 btn.onclick=()=>{
   for(const button of buttons)button.setAttribute("aria-pressed",button===btn)
   const [left,right]=document.querySelectorAll('header a')
   left.textContent=b?l:title+' · 查看原图';right.textContent=b?r:''
   left.href=$('#old').src=a+'.png'
   right.href=$('#new').src=(b||a)+'.png'
   $('#new').hidden=$('i').hidden=$('#split').hidden=right.hidden=!b
   $('#new').style.display=b?'block':'none'
 }
 $('nav').append(btn)
}
buttons[0].click()
$('#split').oninput=e=>$('figure').style.setProperty('--pos',e.target.value+'%')
const figure=$('figure'),split=$('#split')
function slide(e){
 if(split.hidden)return
 const rect=figure.getBoundingClientRect()
 split.value=(e.clientX-rect.left)*100/rect.width
 split.dispatchEvent(new Event('input'))
}
figure.style.touchAction='pan-y'
figure.ondragstart=()=>false
figure.onpointerdown=e=>{figure.setPointerCapture(e.pointerId);slide(e)}
figure.onpointermove=e=>{if(figure.hasPointerCapture(e.pointerId))slide(e)}
const track=TRACE,clock=$('#clock'),play=$('#play'),first=track[0][0]
clock.max=track.at(-1)[0]-first
let timer=0
function display(){
 const elapsed=+clock.value,pt=track.find(p=>p[0]>=elapsed+first)||track.at(-1)
 $('mark').style.left=pt[1]/14.4+'%'
 $('mark').style.top=pt[2]/10.1+'%'
 $('output').textContent=(elapsed/1000).toFixed(1)+' 秒'
}
function pause(){cancelAnimationFrame(timer);timer=0;play.textContent='播放路线'}
clock.oninput=()=>{pause();display()}
play.onclick=()=>{
 if(timer){pause();return}
 if(clock.value===clock.max)clock.value=0
 const t=performance.now()-clock.value;play.textContent='暂停'
 function tick(){clock.value=performance.now()-t;display();if(clock.value===clock.max)pause();else timer=requestAnimationFrame(tick)}
 tick()
}
display()
</script></html>"""
if revision:
    page=page.replace('01.B　　临水小屋','01.B.R1　　临水小屋').replace('从窗前走到水边','林缘与物件交互').replace('鱼来 · 环屋小径','鱼来 · 林缘与物件交互')
    page=page.replace('<footer>','<footer><a href="input.json">鼠标与触屏</a>　<a href="bench-xe.json">分项计时</a>　')
    page=page.replace('<h1>林缘与物件交互</h1>','<h1>林缘与物件交互</h1><p>拖动图片或下方滑块查看同机位变化。点画面上方的版本名可打开原图。</p>')
(out/'compare.html').write_text(page.replace('TABS',json.dumps(tabs,ensure_ascii=False)).replace('TRACE',json.dumps(trace)),encoding='utf8')
