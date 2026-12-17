"""从本轮浏览器实拍生成本地滑动对照页。"""
from pathlib import Path
import json

out = Path('artifacts/01-A-R2')
groups = []
versions = [('window','坐姿窗景'),('lilies','睡莲群'),('waterline','贴水视角'),
            ('bank','芦苇与香蒲'),('backlight','逆光野花'),('vase','窗台插花'),
            ('fern','书架盆栽'),('outside','屋外'),('night','夜间窗景'),('moon','夜间睡莲')]
groups.append(('新旧场景', [[label,'before-'+key,'after-'+key,'原版 R1','新版 R2'] for key,label in versions]))
groups.append(('动态与画质', [
    ['岸边风动','after-bank','after-breeze','1 秒','3.7 秒'],
    ['睡莲漂动','after-waterline','after-drift','1 秒','4.4 秒'],
    ['窗景画质','after-low','after-window','轻量 960 × 540','高画质 1440 × 810']]))
groups.append(('固定机位倒影', [[label,'after-'+key+'-cached','after-'+key+'-fresh',
    '沿用 1 秒时的倒影','4.4 秒即时刷新'] for key,label in versions if key in ('window','bank','waterline')]))
if (out/'leaves-tree-mixed.png').exists():
    groups.append(('落叶试铺', [[label,'leaves-'+key+'-base','leaves-'+key+'-mixed',
        '当前地面','仅供选型'] for key,label in [('tree','桤木根部'),('entry','门前墙脚')]]))
for _,items in groups:
    for _,a,b,*_ in items:
        for shot in (a,b):
            if not (out/(shot+'.png')).is_file():
                raise FileNotFoundError(shot)

html = """<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>鱼来 · 水岸与窗前</title>
<style>
*{box-sizing:border-box} body{margin:0;background:#112621;color:#f5f1df;font:15px/1.5 system-ui}
main{max-width:1504px;margin:auto;padding:18px clamp(14px,3vw,32px)}
h1{font:500 clamp(26px,3vw,36px)/1.2 serif;letter-spacing:.08em;margin:8px 0 16px}
small,span,footer{color:#afc2b3}nav{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:6px 0}
span{width:8em;font-size:13px}button{border:1px solid #435d52;border-radius:4px;padding:5px 12px;color:inherit;cursor:pointer;background:transparent}
button[aria-pressed=true]{background:#dae8b7;color:#132920}section{position:relative;aspect-ratio:16/9;--pos:48%}
img{display:block;width:100%;position:absolute;inset:0}#right{clip-path:inset(0 0 0 var(--pos))}
i{position:absolute;top:0;bottom:0;left:var(--pos);width:2px;background:#fff8e1;box-shadow:0 0 4px #162f27}
input{margin:0;width:100%;accent-color:#dae8b7;cursor:ew-resize}
aside{display:flex;justify-content:space-between;margin:16px 0 6px}a{color:#d8e9bc}footer{margin:12px 0}
</style>
<main>
<small>鱼来　 /　 01.A.R2　 ·　 Three.js 浏览器实拍</small>
<h1>水岸与窗前</h1>
<div></div>
<aside><a target="_blank"></a><a target="_blank"></a></aside>
<section><img id="left"><img id="right"><i></i></section>
<input aria-label="对照分界线" type="range" value="48">
<footer>拖动滑块比较同一机位，点击左右图名查看原图。倒影对照的两侧均停在 4.4 秒，只有缓存状态不同。</footer>
</main>
<script>
const section=document.querySelector("section"),slider=document.querySelector("input");
slider.oninput=()=>section.style.setProperty("--pos",slider.value+"%");
for (const [name,items] of GROUPS) {
  const nav=document.createElement("nav"),title=document.createElement("span");
  title.textContent=name;
  nav.append(title);
  document.querySelector("div").append(nav);
  for(const [label,a,b,x,y] of items){
    const button=document.createElement("button");
    button.textContent=label;
    button.onclick=()=>{
      document.querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',el===button));
      document.querySelectorAll('img').forEach((img,i)=>{
        const link=document.querySelectorAll("aside a")[i];
        link.href=img.src=(i?b:a)+".png";
        link.textContent=img.alt=label+" · "+(i?y:x);
      });
    };
    nav.append(button);
  }
}
document.querySelector("button").click();
</script></html>"""
(out/'compare.html').write_text(html.replace('GROUPS',json.dumps(groups,ensure_ascii=False)),encoding='utf-8')
