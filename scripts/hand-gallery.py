"""生成只读取同目录实拍的离线逐帧验收页。"""
from pathlib import Path
import json
out=Path("artifacts/02-A")
groups={
 '正式场景':'seat 窗前 / standing 室内 / shore 岸边 / night 台灯 / lamp-off 熄灯 / moon 月光 / portrait 竖屏 / low 轻量 / fixed 固定时间 / rest 放下后',
 '标本与姿态':'dorsal 手背 / fps FPS手背 / palm 手掌 / right 右手 / side 侧面 / open 张开 / curl 半握 / fist 握拳 / fps-fist FPS握拳 / flex 屈腕 / pinch 捏合 / grip 圆柱抓握 / opposition 对掌',
 '蒙皮与服装':'pronation 旋前 / supination 旋后 / skeleton 骨骼 / weight 权重 / joint 关节 / cuff 袖口 / strap 附着',
 '腕表':'dial 表盘 / crown 表冠 / buckle 表扣 / wrist 第一人称 / backlit 逆光 / warm 暖光 / orbit 自由观察 / production-game 生产版 / production-lab 生产实验室'
}
items={}
for i,(label,group) in enumerate(groups.items()):
    items[label]=[(('game/' if not i else 'lab/')+k+'.png',v)for k,v in (s.split() for s in group.split(' / '))]
for group in items.values():
    for file,_ in group:assert (out/file).exists(),file
for i in range(33):assert (out/('game/step%02d.png'%i)).exists()
html="""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>鱼来 · 手部动作回放</title>
<style>
*{box-sizing:border-box}body{background:#182721;color:#f4f1e2;margin:0 auto;padding:2vh 3vw;max-width:1550px;font:14px/1.55 system-ui}
header,section,div{display:flex;align-items:center;gap:8px;flex-wrap:wrap}h1{font:22px serif;margin:8px auto 8px 0}
button{color:inherit;font:inherit;cursor:pointer;border-radius:4px;padding:6px 12px;border:1px solid #ffffff35;background:none}
button:hover,.on{background:#d8c5a1;color:#1c2c25}img{display:block;width:100%;height:62vh;object-fit:contain;background:#101a16;margin:12px auto}
input{flex:1;accent-color:#e3c694}div{margin:9px 0}small{color:#becbbf}a{color:inherit;margin-left:auto}b{font-variant-numeric:tabular-nums}
</style>
<header><h1>鱼来　/　手部与腕表</h1><button id="replay">连续动作</button></header>
<img alt="实时场景实拍"><section><button id="prev">上一帧</button><button id="play">播放</button><button id="next">下一帧</button><input type="range" min="0" max="32" value="0" aria-label="动作帧"><b></b></section><div></div>
<small>左、右方向键逐帧查看，空格播放或暂停。抬腕 0.86 秒，停留 1 秒，放下 0.72 秒。连续帧固定为 10 时 08 分 31 秒。</small>
<script>
const groups=DATA, el=s=>document.querySelector(s), img=el('img'),bar=el('input')
let timer,playing=false,frame=0
const images=Array.from({length:33},(_,i)=>{const im=new Image();im.src='game/step'+String(i).padStart(2,'0')+'.png';return im})
function stop(){clearTimeout(timer);playing=false;el('#play').textContent='播放'}
function active(b){document.querySelectorAll('button.on').forEach(x=>x.classList.remove('on'));b.classList.add('on')}
function show(i){frame=Math.max(0,Math.min(32,i));bar.value=frame;img.src=images[frame].src
el('b').textContent=(frame<16?'抬腕':frame===16?'查看':frame===32?'归位':'放下')+'　'+(frame+1)+' / 33'
el('div').replaceChildren();active(el('#replay'))}
function play(){if(playing)return stop();playing=true;el('#play').textContent='暂停';show(frame===32?0:frame)
function step(){if(frame===32)return stop();timer=setTimeout(()=>{show(frame+1);step()},frame===16?1000:frame<16?860/16:720/16)}step()}
function move(i){stop();show(frame+i)}
el('#prev').onclick=()=>move(-1);el('#next').onclick=()=>move(1);el('#play').onclick=play;bar.oninput=()=>{stop();show(+bar.value)}
el('#replay').onclick=()=>{stop();show(0)}
for(const [group,items] of Object.entries(groups)){
 const b=document.createElement('button');b.textContent=group;el('header').append(b)
 b.onclick=()=>{stop();active(b);el('div').replaceChildren()
 for(const [file,title] of items){
 const a=document.createElement('button');a.textContent=title;el('div').append(a)
 a.onclick=()=>{active(b);a.classList.add('on');img.src=file;el('b').textContent=title}
 }
 el('div button').click()}
}
onkeydown=e=>{if(['ArrowRight','ArrowLeft',' '].includes(e.key)){e.preventDefault();if(e.key===' ')play();else move(e.key==='ArrowRight'?1:-1)}}
show(0)
</script></html>"""
(out/'replay.html').write_text(html.replace('DATA',json.dumps(items,ensure_ascii=False)),encoding='utf8')
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b=pw.chromium.launch()
    p=b.new_page()
    p.goto((out/'replay.html').resolve().as_uri())
    p.wait_for_function('images.every(i=>i.naturalWidth>0)')
    p.locator('#play').click()
    p.wait_for_function('frame===32&&!playing')
    for tab in p.locator('header button').all()[1:]:
        tab.click()
        for btn in p.locator('div button').all():
            btn.click()
            p.evaluate("document.querySelector('img').decode()")
    b.close()
print('33 帧和',sum(map(len,items.values())),'张单图均已载入')
