"""生成离线逐帧回放，直接使用实拍文件，同时验证各段可读性。"""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
root=Path('artifacts/02-C')
data=json.loads((root/'replay/frames.json').read_text(encoding='utf8'))
clips={}
def add(title,folder,keys):
 frames=[]
 for key in keys:
    row=data.get(key,{}) if folder=='replay' else {}
    path=folder+'/'+key+'.png'
    assert (root/path).is_file(),key
    frames.append([path,row.get('water'),row.get('t')])
 clips[title]=frames
def series(*prefixes):
 return [k for k in data if k.startswith(prefixes) and isinstance(data[k],dict)]
add('拿杯与饮茶','replay',['start']+series('cup','sip','back'))
add('提壶与注水','replay',series('pot'))
add('手记翻页','replay',series('leaf'))
add('收音机','replay',series('side','tune','power'))
add('昼夜与切换','game',['window','sip','return','phone','night-pour','night','reading','standing','volume','tune','power','rest'])
add('手部实验','lab',['cup','hold','sip','pot','pour','paper','pinch','radio'])
doc="""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>鱼来 · 窗前日常</title><style>
*{box-sizing:border-box}body{margin:auto;max-width:1500px;padding:2vh 3%;background:#14211e;color:#f5e7c9;font:15px system-ui}header,footer,nav{display:flex;align-items:center;flex-wrap:wrap;gap:9px}header{justify-content:space-between;margin-bottom:2vh}h1{font:24px KaiTi,serif;letter-spacing:3px}button,select{cursor:pointer;background:#233630;color:#e9dfca;border:1px solid #ffffff2b;border-radius:20px;padding:8px 13px;font-size:14px}button:hover,button[aria-pressed=true]{background:#e8d4ac;color:#152622}img{object-fit:contain;width:100%;height:min(66vh,53vw);background:#101815;border-radius:8px}footer{margin-top:15px}input{flex:1;min-width:140px;accent-color:#ddbd80}p{display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;color:#bfcabc;font-size:14px}output{font-variant-numeric:tabular-nums}</style>
<header><h1>鱼来 · 窗前日常</h1><nav></nav></header>
<img alt="小屋动作实拍">
<footer><button id="play">播放</button><button id="back" aria-label="上一帧">←</button><button id="next" aria-label="下一帧">→</button><input type="range" min="0" value="0" aria-label="帧序号"><output></output><select aria-label="播放间隔"><option value="450">慢放</option><option value="225" selected>逐帧</option><option value="140">快速</option></select></footer>
<p><span id="caption"></span><span>空格播放或暂停　·　方向键逐帧　·　实拍采样，无声</span></p>
<script>
const clips=REPLACE,nav=document.querySelector('nav'),picture=document.querySelector('img'),progress=document.querySelector('input'),counter=document.querySelector('output'),rate=document.querySelector('select')
const play=document.getElementById('play')
let list,at=0,timer=0
function show(i){
 at=(i+list.length)%list.length
 const [src,w]=list[at]
 picture.src=src;progress.value=at;counter.textContent=(at+1)+' / '+list.length
 document.getElementById('caption').textContent=src.split('/')[1].slice(0,-4)+(w?'　杯中 '+Math.round(w.cup)+' ml　壶中 '+Math.round(w.pot)+' ml':'')
}
function stop(){clearTimeout(timer);timer=0;play.textContent='播放'}
function run(){play.textContent='暂停';timer=setTimeout(()=>{show(at+1);run()},Number(rate.value))}
function step(i){stop();show(i)}
for(const [title,frames] of Object.entries(clips)){
 const b=document.createElement('button');b.textContent=title;nav.append(b)
 b.onclick=()=>{for(const node of nav.children)node.setAttribute('aria-pressed',String(node===b));list=frames;progress.max=list.length-1;step(0)}
}
nav.firstChild.click()
play.onclick=()=>timer?stop():run()
document.getElementById('back').onclick=()=>step(at-1)
document.getElementById('next').onclick=()=>step(at+1)
progress.oninput=()=>step(+progress.value)
onkeydown=e=>{if(e.code==='Space'||e.code==='ArrowLeft'||e.code==='ArrowRight'){e.preventDefault();e.code==='Space'?play.click():step(at+(e.code==='ArrowLeft'?-1:1))}}
</script></html>"""
file=root/'index.html'
file.write_text(doc.replace('REPLACE',json.dumps(clips,ensure_ascii=False)),encoding='utf8')
with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--disable-gpu'])
 page=b.new_page()
 page.goto(file.resolve().as_uri())
 for i in range(len(clips)):
    page.locator('nav button').nth(i).click()
    page.keyboard.press('Space')
    page.wait_for_function("document.querySelector('input').value>0")
    page.keyboard.press('Space')
    page.evaluate("async()=>{for(const [src] of list){const img=new Image();img.src=src;await img.decode()}}")
 b.close()
print({k:len(v)for k,v in clips.items()})
