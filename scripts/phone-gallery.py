"""生成独立于开发服务器的实拍回放。"""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
out=Path('artifacts/02-B')
seq=json.loads((out/'game/sequence.json').read_text(encoding='utf8'))['sequence']
def gallery(folder,items):
    result=''
    for name,caption in items:
        file=folder+'/'+name+'.png'
        assert (out/file).is_file(),file
        result+=f'<a href="{file}"><img loading="lazy" src="{file}" alt="{caption}"><span>{caption}</span></a>'
    return result
html="""<!doctype html>
<html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>鱼来 · 湖畔的手机</title>
<style>
*{box-sizing:border-box}body{background:#f5f3e9;color:#143934;margin:0 auto;width:min(1180px,95%);font:16px/1.7 system-ui,sans-serif;padding-bottom:60px}
header,.bar{display:flex;align-items:center;gap:16px;flex-wrap:wrap}header{margin:2em 0 1em;justify-content:space-between}
h1,h2{font:600 28px/1.25 serif;margin:0}h2{margin:2em 0 1em;font-size:22px}
button,input{accent-color:#22645b;cursor:pointer}button{border:none;border-radius:8px;padding:10px 18px;color:#fff;background:#22645b}
#hero{width:100%;max-height:72vh;object-fit:contain;display:block;background:#132923;border-radius:14px}
.bar{margin-top:14px}input{flex:1}output{font-variant-numeric:tabular-nums;width:190px}
section{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(325px,100%),1fr));gap:22px}
a{color:inherit;text-decoration:none}a:hover{color:#a34422}a img{width:100%;aspect-ratio:16/10;object-fit:contain;background:#e3e0d6;border-radius:10px}
small{color:#53716b}
</style>
<header><h1>鱼来　湖畔的手机</h1><small>02.B　第一人称持物实验　／　Chromium 实拍</small></header>
<img id="hero" src="game/step00.png" alt="随身物品切换实拍">
<div class="bar"><button id="play">播放</button><input aria-label="动作进度" id="slider" type="range" min="0" max="46" value="0"><output id="label"></output></div>
<p><small>左右方向键逐帧查看，空格播放或暂停。回放按固定间隔展示采样帧，实际游戏速度受设备性能影响。点击下方任意图片查看原图。</small></p>
<h2>机身与手指接触</h2><section>"""+gallery('lab',[
 ('front','玻璃与前摄'),('back','背板与镜组'),('side','边框与侧键'),('grip','握持正面'),('reverse','背部支撑'),('thumb','拇指点按'),('assist','左手辅助'),('uv','斜视 UV 与热区'),('night','夜间材质')])+"""</section>
<h2>通知和湖畔商店</h2><section>"""+gallery('game',[
 ('home','窗边主页'),('inbox','通知列表'),('message','消息正文'),('read','全部已读'),('empty','空列表'),('bait','鱼饵'),('gear','渔具'),('life','生活用品'),('product','商品详情'),('scroll','列表滚动'),('view-390','竖屏 · DPR 2'),('view-960','横屏 · DPR 1.5')])+"""</section>
<h2>光线、位置与时间</h2><section>"""+gallery('game',[
 ('watch','腕表校时'),('shared','手机校时'),('night','灯下'),('standing','室内站姿'),('outside','屋外台阶'),('shore','岸边'),('moon','岸边夜景'),('rest','收起后窗景')])+"""</section>
<script>
const frames="""+json.dumps([r['state']['phase'] for r in seq])+"""
const names={Idle:'已收起',InspectWatch:'查看腕表',LowerWatch:'收腕',ReachPhone:'取出手机',RaisePhone:'举起手机',InspectPhone:'查看手机',TouchPhone:'点按屏幕',LowerPhone:'收起手机'}
const images=frames.map((_,i)=>{const a=new Image();a.src='game/step'+String(i).padStart(2,'0')+'.png';return a})
let timer
function show(i){slider.value=i;hero.src=images[i].src;label.textContent=String(i+1).padStart(2,'0')+' / '+frames.length+'　'+names[frames[i]]}
function stop(){clearInterval(timer);timer=0;play.textContent='播放'}
play.onclick=()=>{if(timer)return stop();if(+slider.value===frames.length-1)show(0);play.textContent='暂停';timer=setInterval(()=>{if(!hero.complete)return;if(+slider.value===frames.length-1)return stop();show(+slider.value+1)},120)}
slider.oninput=()=>{stop();show(+slider.value)}
onkeydown=e=>{if(e.code==='Space'){e.preventDefault();play.click()}else if(['ArrowLeft','ArrowRight'].includes(e.code)){e.preventDefault();stop();show(Math.max(0,Math.min(frames.length-1,+slider.value+(e.code==='ArrowRight'?1:-1))))}}
show(0)
</script></html>"""
page=out/'replay.html'
page.write_text(html,encoding='utf8')
with sync_playwright() as pw:
    b=pw.chromium.launch()
    p=b.new_page()
    p.goto(page.resolve().as_uri())
    p.wait_for_function("images.every(i=>i.naturalWidth>0)")
    p.keyboard.press('ArrowRight')
    p.click('#play')
    p.wait_for_function("slider.value>3")
    p.click('#play')
    print(p.locator('output').inner_text())
    b.close()

