"""用已验收的本地帧、视频与主混音生成可离线浏览的对照册。"""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
header="""<!doctype html>
<html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>鱼来 · TITLE</title>
<style>
*{box-sizing:border-box}body{background:#16241f;color:#eee9da;margin:auto;max-width:1500px;padding:3vw;font:15px/1.65 'Microsoft YaHei',sans-serif}h1,h2{font:normal 25px Georgia,SimSun,serif;letter-spacing:.09em}header,nav,article,section{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
b,small,a{color:#d4b47d}a{text-underline-offset:5px}figure{position:relative;margin:18px 0 10px;aspect-ratio:16/9;background:#263c31;overflow:hidden}img,video{display:block;width:100%}figure img,figure input,figure i{position:absolute;inset:0}figure i{left:50%;width:2px;background:#fff8db;box-shadow:0 0 3px #333}i:after{position:absolute;top:48%;left:-17px;content:'↔';background:#fff8db;color:#12241b;width:36px;border-radius:50%;text-align:center;line-height:36px}
figure input{opacity:0;width:100%;height:100%;cursor:ew-resize}output{position:absolute;top:3%;background:#16241fdc;padding:4px 14px;border-radius:3px;pointer-events:none}#l{left:2%}#r{right:2%}select{background:#253d33;color:inherit;font:inherit;border:1px solid #50665b;padding:5px}
nav{justify-content:flex-start}nav button{flex:1;min-width:80px;background:none;color:inherit;border:1px solid #53665b;padding:2px;font:inherit;font-size:13px;cursor:pointer}button.on,button:hover{background:#e0c69b;color:#132820}
section{margin:22px 0}article,video{flex:1 1 47%;min-width:260px}section article{flex-basis:30%;justify-content:center}audio{height:37px;width:100%}h2{margin-top:36px;font-size:20px}section img{cursor:zoom-in}p{color:#a9b9ad}
</style>
<header><h1>鱼来　/　TITLE</h1><a href="../OTHER/compare.html">LINK ↗</a></header>
<header><label>左侧 <select></select></label><small>拖动分界线　·　点缩略图替换右侧</small><label>右侧 <select></select></label></header>
<figure><img id="a" alt="左侧"><img id="b" alt="右侧"><i></i><output id="l"></output><output id="r"></output><input type="range" aria-label="对照位置"></figure>
<nav></nav>
<h2>连续回放</h2><p>正式场景逐帧采样，12 帧每秒。下方音频单独录制，可同步试听。</p>
<video playsinline controls preload="metadata" src="VIDEO.mp4"></video>
<h2>空间声音</h2><section>SOUNDS</section>EXTRA
<script>
const names=NAMES, files=FILES, menus=document.querySelectorAll('select'), slider=document.querySelector('input')
const side=(j,i)=>{
 menus[j].selectedIndex=i
 document.querySelector(j?'#b':'#a').src=files[i]
 document.querySelector(j?'#r':'#l').textContent=names[i]
 if(j)document.querySelectorAll('button').forEach((b,k)=>b.classList.toggle('on',k===i))
}
names.forEach((s,i)=>{
 for(const m of menus)m.add(new Option(s))
 const b=document.createElement('button')
 b.innerHTML='<img src="'+files[i]+'" alt="">'+s
 b.onclick=()=>side(1,i)
 document.querySelector('nav').append(b)
})
menus.forEach((m,j)=>m.onchange=()=>side(j,m.selectedIndex))
slider.oninput=()=>{document.querySelector('i').style.left=slider.value+'%';document.querySelector('#b').style.clipPath='inset(0 0 0 '+slider.value+'%)'}
side(0,START);side(1,END);slider.oninput()
</script></html>"""
def build(day):
 folder=Path('artifacts')/('03-A' if day else '03-B')
 names=('04:30 05:30 06:30 08:00 10:00 12:30 15:30 17:30 18:30 19:15 夜间关灯 00:00 夜间开灯' if day else '晴天 多云 阴天 晨雾 毛毛雨 小雨 中雨 大雨 雷雨 雨后初晴 夜雨').split()
 files=[('day/day' if day else 'rain/sky')+'%02d.jpg'%i for i in range(len(names))]
 sounds=dict(closed='晨间关窗',left='左窗开启',shore='午后岸边',night='夜间开窗') if day else dict(roof='屋顶与玻璃',window='两窗开启',door='门廊',shore='池塘雨声',thunder='雷雨',after='雨后')
 extra=''
 if not day:
    extra='<h2>近景实拍</h2><section>'
    labels={'fixed':'室内','glass':'玻璃特写','open':'打开左窗','residue':'雨后水珠','eaves':'屋檐落水','steps':'木台阶','pool':'积水','clearing':'雨后泥地','ripples':'雨滴涟漪','lilies':'睡莲','shore':'水岸','leaf-event':'落叶入水','cloud':'天空','moon':'月色','facade':'雨后小屋'}
    for key,name in labels.items():extra+=f'<article><a href="detail/{key}.jpg"><img src="detail/{key}.jpg"></a>{name}</article>'
    extra+='</section>'
 s=header
 values=dict(TITLE='窗前一日' if day else '池畔晴雨',OTHER='03-B' if day else '03-A',LINK='池畔晴雨' if day else '窗前一日',NAMES=json.dumps(names),FILES=json.dumps(files),VIDEO='day' if day else 'weather',EXTRA=extra,START='4' if day else '0',END='12' if day else '7',SOUNDS=''.join(f'<article>{label}<audio controls preload="metadata" src="listen/{f}.webm"></audio></article>'for f,label in sounds.items()))
 for key,value in values.items():s=s.replace(key,value)
 file=folder/'compare.html'
 file.write_text(s,encoding='utf8')
 return file
with sync_playwright()as pw:
 b=pw.chromium.launch()
 for day in [True,False]:
    file=build(day)
    p=b.new_page()
    p.goto(file.resolve().as_uri())
    p.wait_for_function('Array.from(document.images).every(x=>x.naturalWidth>0)')
    p.click('nav button:nth-child(3)')
    assert p.evaluate('menus[1].selectedIndex')==2
    p.wait_for_function("Array.from(document.querySelectorAll('audio,video')).every(a=>a.readyState>=1)")
    p.close()
 b.close()
