"""把验收目录里的原始浏览器截图与计数整理成可离线打开的对照页。"""
from pathlib import Path
import json
out=Path('artifacts/01-A-R1')
lab=json.loads((out/'lab/assets.json').read_text())
page="""<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>鱼来 · 林岸对照</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#121e1b;color:#ecebdc;font:15px/1.65 system-ui}
main{margin:auto;max-width:1440px;padding:3vw}h1,h2{font-family:serif;font-weight:500;letter-spacing:.1em}h1{margin:4px 0 14px;font-size:clamp(26px,4vw,52px)}h2{margin:42px 0 16px}
small,figcaption{color:#b7c6b7}nav{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px}
button{cursor:pointer;border:1px solid #53675c;background:none;color:inherit;border-radius:4px;padding:8px 16px;font:inherit}
button[aria-pressed=true]{background:#c8dca9;color:#112e26}img{display:block;width:100%}
section{position:relative}#new{position:absolute;inset:0;clip-path:inset(0 0 0 40%)}i{position:absolute;top:0;bottom:0;left:40%;width:2px;background:#f8efcd;pointer-events:none}
input{width:100%;margin:12px 0;accent-color:#d8edb7}article{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));gap:16px}figure{margin:0}figcaption{margin-top:6px}
a{color:#d4ebbb}header{display:flex;justify-content:space-between;color:#c9d3b7}
</style><main><small>鱼来　 /　01.A.R1　 /　1440 × 810</small><h1>从窗前看向林岸</h1>
<nav><button data-id="window" aria-pressed="true">窗前</button><button data-id="night">入夜</button><button data-id="exterior">临水外观</button><button data-id="woods">林缘放大</button><button data-id="wind">风动局部</button></nav>
<header><span id="l">左 · 原版</span><span id="r">右 · 本轮</span></header>
<section><img id="old" alt="左图" src="before-window.png"><img id="new" alt="右图" src="after-window.png"><i></i></section>
<input aria-label="对照分界" type="range" min="0" max="100" value="40">
<small>拖动滑块查看同机位原图。风动局部使用固定相机和逆光，在两个时间点取样。点击下方缩略图可检查原始像素。</small>
<script>
const $=id=>document.getElementById(id)
const slider=document.querySelector("input")
slider.oninput=()=>{document.querySelector("i").style.left=slider.value+"%";$("new").style.clipPath="inset(0 0 0 "+slider.value+"%)"}
document.querySelectorAll("button").forEach(b=>b.onclick=()=>{
 const id=b.dataset.id,wind=id==="wind"
 $("old").src=wind?"lab/leaf.png":(id==="woods"?"before-xe-":"before-")+id+".png"
 $("new").src=wind?"lab/wind.png":"after-"+id+".png"
 $("l").textContent=wind?"左 · 0 秒":"左 · 原版"
 $("r").textContent=wind?"右 · 1.3 秒":"右 · 本轮"
 document.querySelectorAll("button").forEach(o=>o.setAttribute("aria-pressed",o===b))
})
</script>"""
for title,keys in [
 ('窗前桤木',['front','side','back','fork','leaf','reflection']),
 ('三种树木路线',['oak','ezOak','mintOak','willow','ezPine','mintWillow']),
 ('睡莲与岸边草本',['pink-water-lily','lily-side','water-lily-pads','cattail-reeds-clump','common-reed','cattail-clump-sparse']),
 ('花枝与地被',['blue-cornflower','german-chamomile-flowers','wildflower-patch','flower_gazania','grass_medium_02','rock_moss_set_01']),
 ('试插与盆栽',['vase','potted-aspidistra','fern_02'])]:
 page+=f'<h2>{title}</h2><article>'
 for k in keys:
  a=lab[k]
  label={'vase':'原瓶试插','pink-water-lily':'Mint 粉睡莲','lily-side':'Mint 水线近景','water-lily-pads':'tevy 白睡莲','blue-cornflower':'Mint 矢车菊','german-chamomile-flowers':'Mint 洋甘菊','cattail-reeds-clump':'Mint 香蒲','flower_gazania':'Poly Haven 勋章菊','grass_medium_02':'Poly Haven 岸草','rock_moss_set_01':'Poly Haven 苔岩','fern_02':'Poly Haven 蕨类','front':'顺光','side':'侧光','back':'逆光','fork':'主干与分叉','leaf':'逆光叶缘','reflection':'倒影','oak':'A 橡树','willow':'A 垂柳','mintOak':'C Mint 橡树','mintWillow':'C Mint 垂柳','ezOak':'B EZ-Tree 橡树','ezPine':'B EZ-Tree 松树'}.get(k,k)
  page+=f'<figure><a href="lab/{k}.png"><img loading="lazy" alt="{label}" src="lab/{k}.png"></a><figcaption>{label} · {a["tris"]:,} 面 · {a["msPerFrame"]:.2f} ms</figcaption></figure>'
 page+='</article>'
page+=f'<p>实验页使用 {lab["renderer"]}。1200 × 800，预热后连续绘制 8 帧并读回像素，毫秒数含场景地面与阴影等开销，仅供粗略比较。主场景实测另见 <a href="verification.md">验收报告</a>。</p></main></html>'
(out/'compare.html').write_text(page,encoding='utf-8')
# 文档在仓库与本地验收目录中各留一份，分别使用相对链接。
report=Path('docs/01-A-R1.md').read_text(encoding='utf-8')
report=report.replace('../artifacts/01-A-R1/','./').replace('../README.md','../../README.md').replace('../THIRD_PARTY_ASSETS.md','../../THIRD_PARTY_ASSETS.md')
(out/'verification.md').write_text(report,encoding='utf-8')
