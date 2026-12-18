"""从双版本实拍生成离线逐帧对照。时间轴以采样频率为准，保留原图链接。"""

import json
from pathlib import Path

root = Path("artifacts/05-A-R3")


def read(path):
    return json.loads((root / path).read_text(encoding="utf8"))


clips = {}
for name, label in zip(
    "carry left right extend fold lower stand sit".split(),
    "携竿低头 等待左下 等待右下 展竿 收竿 放线 站姿等待 坐下起身".split(),
):
    tracks = []
    for i in range(4):
        path = f"final/{name}{i}"
        data = read(path + "/data.json")
        old = f"before/{name}0" if i == 0 else ""
        rows = []
        for j, r in enumerate(data["rows"]):
            for prefix in [path, old]:
                if prefix:
                    assert (root / prefix / f"{j}.jpg").exists()
            a = r["audit"]
            rows.append(
                [
                    round(r["yaw"] * 57.2958),
                    round(r["pitch"] * 57.2958),
                    round(a["near"], 1),
                    round(a["gap"], 3),
                    round(a["sides"][0]["volume"]),
                    round(a["sides"][1]["volume"]),
                ]
            )
        tracks.append([old, path, data["hz"], rows])
    clips[label] = tracks
for name, label, n in [
    ("front", "棚拍展竿", 84),
    ("lift", "双臂外展", 24),
    ("twist", "内外旋", 24),
]:
    for v in [0, 1]:
        assert all((root / f"studio/{name}{v}/{i}.jpg").exists() for i in range(n))
    clips[label] = [[f"studio/{name}1", f"studio/{name}0", 6, [None] * n]]
cards = []
for name, label in zip(
    "neutral back side high bend wait".split(),
    "正面 背面 侧面 俯视 双手展竿 坐姿等待".split(),
):
    cards.append([label, f"studio/{name}1", f"studio/{name}0"])
for name, label in zip(
    "studio/m1 studio/m2 studio/m3 studio/p3 final/watch actions/phone actions/thumb actions/index actions/cup actions/pot actions/next".split(),
    "骨架与影响区 衣片线框 UV棋盘格 单侧抬肩 持竿看表 手机 右拇指进商城 左食指返回 握杯 提壶 翻页".split(),
):
    cards.append([label, "", name])
for _, old, new in cards:
    for p in [old, new]:
        if p:
            assert (root / (p + ".jpg")).exists()
css = (
    Path("scripts/r2_compare.py")
    .read_text(encoding="utf8")
    .split("<style>")[1]
    .split("</style>")[0]
)
html = """<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>鱼来 · 肩线与袖窿</title>
<style>_CSS_
#stage{cursor:zoom-in}.grid img{aspect-ratio:4/3;object-fit:contain;background:#bfc3c3}#pair a{min-width:0}#pair img{max-height:78vh;object-fit:contain}#stage img{max-height:58vh}#list{gap:5px}#list button{padding:6px 10px}
@media(max-width:720px){#stage{flex-direction:column}#stage img{width:100%;max-height:35vh}.badge+b{top:calc(50% + 4px);left:4px}}
</style>
<header><strong>鱼来　/　05.A – R3</strong><nav><a href="#stills">棚拍与交互</a><a href="http://127.0.0.1:5293/body-lab.html">人物实验室 ↗</a><a href="http://127.0.0.1:5295/rod-lab.html">钓具实验室 ↗</a><a href="http://127.0.0.1:5295/">正式小屋 ↗</a></nav></header>
<h1>从肩线到卷袖</h1>
<div class="bar"><span>按相同动作和视线轨迹回放。点击画面放大，方向键可逐帧查看。</span>
<select id="ratio" aria-label="画幅"><option>原画幅 · 双版</option><option>16 ∶ 9 · R3</option><option>21 ∶ 9 · R3</option><option>9 ∶ 16 · R3</option></select></div>
<nav id="list"></nav><div id="stage"></div>
<div class="tools"><button id="play">播放</button><button id="prev">上一帧</button><button id="next">下一帧</button>
<input id="seek" type="range" min="0" aria-label="回放进度"><output id="time"></output>
<select id="speed" aria-label="速度"><option value=".25">¼ 倍</option><option value=".5">½ 倍</option><option selected value="1">原速</option></select></div>
<div id="readout"></div>
<p class="aside">原画幅和棚拍每秒 6 帧，其他画幅每秒 3 帧。袖山体积按袖窿到上臂第九圈局部封口估算。棚拍在同一骨架姿势下切换衣物，第一人称来自两次独立构建。</p>
<section id="stills"><h2>从外部检查肩背与动作</h2><p>前六项可并排查看 R2 与 R3。其余为 R3 结构检查与生活动作实拍。</p><div class="grid" id="grid"></div></section>
<footer><span>鱼来 · 人物实验记录</span><a href="../../docs/05-A-R3.md">查阅测量与复现说明 ↗</a></footer>
<dialog><div class="bar"><strong id="label"></strong><button id="close">关闭</button></div><div id="pair"></div></dialog>
<script>
const clips=_CLIPS_, cards=_CARDS_, $=s=>document.getElementById(s),popup=document.querySelector('dialog')
let name='携竿低头',i=0,timer,track,images
function stop(){clearInterval(timer);timer=null;$('play').textContent='播放'}
function zoom(title,urls){stop();$('label').textContent=title;$('pair').innerHTML=urls.map((u,n)=>'<a target="_blank" href="'+u+'">'+(n||urls.length===1?'R3':'R2')+' ↗<img src="'+u+'"></a>').join('');popup.showModal()}
$('close').onclick=()=>popup.close()
$('stage').onclick=()=>zoom(name+' · '+(i+1),images.map(a=>a.src))
function frame(n){
 const [old,path,hz,rows]=track
 i=(n+rows.length)%rows.length
 images.forEach((img,k)=>img.src=(old&&!k?old:path)+'/'+i+'.jpg')
 $('seek').value=i;$('time').textContent=(i/hz).toFixed(2)+' s　'+(i+1)+' / '+rows.length
 const v=rows[i]
 $('readout').textContent=v?'转头 '+v[0]+'°　俯仰 '+v[1]+'°　眼点至衣面 '+v[2]+' mm　接缝 '+v[3]+' mm　左右袖山 '+v[4]+' / '+v[5]+' cm³':'棚拍 · 同姿态观察两版衣领、肩线与腋下'
}
function choose(key){
 stop();name=key
 const ratio=$('ratio')
 ratio.disabled=clips[key].length===1
 if(ratio.disabled)ratio.selectedIndex=0
 track=clips[key][ratio.selectedIndex]
 $('seek').max=track[3].length-1
 const pair=!!track[0]
 $('stage').innerHTML=(pair?'<img alt="R2">':'')+'<img alt="R3">'+(pair?'<b class="badge">R2 · 原版</b>':'')+'<b class="badge">R3 · 连续衣片</b>'
 images=Array.from($('stage').querySelectorAll('img'))
 for(const b of $('list').children)b.setAttribute('aria-pressed',b.textContent===key)
 frame(0)
}
function play(){if(timer){stop();return}$('play').textContent='暂停';timer=setInterval(()=>frame(i+1),1000/track[2]/+$('speed').value)}
$('play').onclick=play;$('speed').onchange=()=>{if(timer){stop();play()}}
$('ratio').onchange=()=>choose(name)
$('seek').oninput=e=>{stop();frame(+e.target.value)}
$('prev').onclick=()=>{stop();frame(i-1)};$('next').onclick=()=>{stop();frame(i+1)}
onkeydown=e=>{if(popup.open||e.target.matches('input,select'))return;if(['ArrowLeft','ArrowRight'].includes(e.key)){stop();frame(i+(e.key==='ArrowLeft'?-1:1));e.preventDefault()}}
for(const key in clips){let b=document.createElement('button');b.textContent=key;b.onclick=()=>choose(key);$('list').append(b)}
for(const [label,old,path] of cards){let b=document.createElement('button');b.innerHTML='<img loading="lazy" alt="'+label+'" src="'+path+'.jpg"><span>'+label+(old?' · 对照':'')+' ↗</span>';b.onclick=()=>zoom(label,[old,path].filter(Boolean).map(x=>x+'.jpg'));$('grid').append(b)}
choose(name)
</script></html>"""
(root / "compare.html").write_text(
    html.replace("_CSS_", css)
    .replace("_CLIPS_", json.dumps(clips, ensure_ascii=False))
    .replace("_CARDS_", json.dumps(cards, ensure_ascii=False)),
    encoding="utf8",
)
