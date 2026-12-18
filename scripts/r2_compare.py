"""把实拍连续帧、逐帧净空与变换反馈数据汇成可离线打开的审阅页。"""

from pathlib import Path
import json

root = Path("artifacts/05-A-R2")


def read(name):
    return json.loads((root / name).read_text(encoding="utf-8"))


motion = read("motion.json")
sweeps = {}
for n in [9, 5, 12, 2, 6, 8]:
    for i in range(3):
        path = f"scan{i}-{n}"
        d = read(f"after/{path}/frames.json")
        sweeps[path] = dict(
            fps=d["fps"],
            rows=[
                [
                    r[0],
                    round(r[1] * 57.2958),
                    round(r[2] * 57.2958),
                    round(1000 * min([r[3]] + [x[0] for x in r[4]]), 1),
                ]
                for r in d["rows"]
            ],
        )
        for folder in ["before", "after"] if not i else ["after"]:
            assert all(
                (root / folder / path / f"{j}.jpg").is_file()
                for j in range(len(d["rows"]))
            )
page = """<!DOCTYPE html>
<html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>鱼来 · 肩部环视与树木风动</title>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:1120px;padding:22px 28px 54px;color:#193c34;background:#f5f4eb;font:15px/1.6 system-ui,"Microsoft YaHei",sans-serif}
header,nav,.bar,.tools,footer{display:flex;align-items:center;gap:10px;flex-wrap:wrap}header,footer,.bar{justify-content:space-between}
header{padding-bottom:18px;border-bottom:1px solid #cdd6c8}header strong,.tag{font:bold 13px/1.8 monospace;letter-spacing:.14em}
a{color:#256854;text-underline-offset:4px}header a{font-size:14px;text-decoration:none}header a:hover{text-decoration:underline}
h1,h2{font-family:Georgia,"Songti SC",SimSun,serif;line-height:1.2}h1{font-size:clamp(25px,4vw,36px);margin:22px 0 15px}
h2{font-size:24px;margin:0}section{margin-top:34px;padding-top:22px;border-top:1px solid #b8c8ba}
button,select{padding:8px 13px;border:1px solid #b5c6b8;border-radius:7px;color:inherit;font:inherit;font-size:14px;background:transparent;cursor:pointer}
button:hover,select:hover{background:#e0e7d7}button[aria-pressed=true],#play{background:#205345;color:white;border-color:#205345}
#stage{background:#102721;border-radius:10px;overflow:hidden;position:relative;display:flex;justify-content:center;align-items:center;margin:14px 0 12px}
#stage img{display:block;width:50%;max-height:65vh;object-fit:contain}#stage img:only-of-type{width:100%}
.badge{position:absolute;top:10px;left:10px;background:#132721cd;color:#fff;font:13px system-ui;letter-spacing:.07em;padding:5px 10px;border-radius:5px}
.badge+b{left:calc(50% + 10px)}.badge:last-child{background:#175b45e8}
.tools{gap:7px}.tools input{min-width:90px;flex:1;accent-color:#205345;cursor:pointer}output,.num,td{font-variant-numeric:tabular-nums}
output{font:14px monospace}#readout{margin-top:9px;color:#496056;min-height:26px}
#list{margin-top:12px;gap:7px}p{color:#51685e;margin:10px 0 16px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:14px}
.grid button{padding:0;overflow:hidden;text-align:left;border:0;background:#e6ebdf}
.grid img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover}.grid span{display:block;padding:7px 12px}
dialog{max-width:min(96vw,1500px);max-height:96vh;background:#f5f4eb;color:inherit;border:0;border-radius:10px;padding:14px}
dialog::backdrop{background:#081612ce}dialog img{width:100%;display:block}#pair{display:flex;gap:6px;margin-top:8px}#pair a{flex:1}
.chart{display:grid;grid-template-columns:1fr 1fr;gap:26px;margin-top:14px}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{text-align:right;border-bottom:1px solid #ced8cc;padding:5px 4px}
th:first-child,td:first-child{text-align:left}td:last-child{font-weight:600}td:nth-child(2),.old{color:#a05226}tr.on{background:#dce8d9}
svg{width:100%;background:#eeeee2;margin-top:16px;border-radius:6px;display:block}
footer{margin-top:28px}.aside{font-size:13px}
@media(max-width:720px){body{padding:13px}header nav{gap:8px}button,select{font-size:13px;padding:7px 9px}.chart{grid-template-columns:1fr}#pair{display:block}#pair img{margin:6px auto;max-height:38vh;object-fit:contain}.badge{font-size:10px;top:4px;left:4px;padding:2px 5px}.grid{grid-template-columns:1fr 1fr}.tools input{order:4;flex-basis:100%}output{margin-left:auto}}
</style>
<header><strong>鱼来　/　05.A–R2</strong><nav>
<a href="#motion">位移记录</a><a href="#stills">实拍机位</a><a href="http://127.0.0.1:5293/trees.html">植被标本室 ↗</a><a href="http://127.0.0.1:5295/rod-lab.html">钓具实验室 ↗</a><a href="http://127.0.0.1:5295/">小屋 ↗</a></nav></header>
<div class="bar"><h1>窗前桤木与持竿环视</h1><nav><button id="wind">树木风动</button><button id="arms">肩部环视</button></nav></div>
<nav id="list"></nav>
<div id="stage"></div>
<div class="tools">
<button id="play">播放</button><button id="prev" aria-label="上一帧">‹</button><button id="next" aria-label="下一帧">›</button>
<select aria-label="播放速度" id="speed"><option value="1">原速</option><option value=".5">半速</option><option value=".25">¼ 速</option></select>
<input type="range" aria-label="逐帧定位" id="seek" min="0" value="0"><output id="time"></output>
</div><div id="readout"></div>
<section id="motion"><div class="bar"><h2>风中位移</h2><nav><select id="power" aria-label="风力"></select><select id="part" aria-label="树木部位"></select></nav></div>
<div class="chart"><div><table><thead><tr><th>桤木 948</th><th>原版 mm</th><th>新版 mm</th></tr></thead><tbody id="metrics"></tbody></table></div>
<div><strong id="legend"></strong>　<span class="old">━ 原版</span>　<b>━ 新版</b>
<svg id="plot" viewBox="0 0 500 230" role="img" aria-label="一分钟位移曲线"></svg>
<p class="aside">同一风场下，取各部位采样点相对静止位置的最大距离。每档测 302 个点，持续 60 秒，每秒 15 次。曲线按每秒 5 次抽取，单位为毫米。</p><a href="motion.json">原始位移数据</a></div></div></section>
<section id="stills"><h2>第一人称 · 自由观察</h2><p>选择画面查看同角度新旧对照，点击大图可打开原尺寸。上方的肩部环视可逐帧查看转头和俯视。</p><div class="grid" id="poses"></div></section>
<section><h2>从窗前到池岸</h2><p>九个正式场景机位。连续帧在植被标本室以同一风向和时间采集。</p><div class="grid" id="world"></div></section>
<section><h2>结构权重</h2><p>深蓝标出稳定部位，绿、橙到红依次表示更易弯曲。</p><div class="grid" id="trees"></div></section>
<footer><nav><a href="lab.png">标本室面板</a><a href="minute/time.json">采集时间</a><a href="after/reuse.json">手臂交接与释放</a></nav><a href="#">回到顶部 ↑</a></footer>
<dialog><div class="bar"><strong></strong><button>关闭</button></div><div id="pair"></div></dialog>
<script>
const $=s=>document.querySelector(s),runs=__DATA__,sweeps=__SCANS__;
const wind={minute:"晴天一分钟",fork:"晴天 · 分叉",leaf:"晴天 · 叶片",crown:"雷雨 · 树冠",root:"无风 · 树根",shore:"强风 · 倒影"};
const arms={"9":"坐姿等待","5":"展竿","12":"收竿","2":"行走","6":"站姿等待","8":"垂放线组"};
let arm=false,key,aspect=0,count,fps,index,go=false,last=0,elapsed=0;
function group(on){
  arm=on;const list=$("#list");list.replaceChildren();
  for(const id of ["wind","arms"])$("#"+id).setAttribute("aria-pressed",(id==="arms")===on);
  for(const k of on?["9","5","12","2","6","8"]:Object.keys(wind)){
    const btn=document.createElement("button");btn.textContent=(on?arms:wind)[k];btn.dataset.id=k;
    btn.onclick=()=>select(k);list.append(btn)
  }
  if(on){
    const sel=document.createElement("select");sel.setAttribute("aria-label","环视比例");
    ["16:9 对照","21:9 新版","9:16 新版"].forEach((v,i)=>sel.add(new Option(v,i)));
    sel.value=aspect;sel.onchange=()=>{aspect=+sel.value;select(key)};list.append(sel)
  }
  select(on?"9":"minute")
}
function select(k){
  key=k;index=-1;elapsed=0;
  document.querySelectorAll("#list button").forEach(b=>b.setAttribute("aria-pressed",k===b.dataset.id));
  const data=arm?sweeps["scan"+aspect+"-"+k]:null;
  count=data?data.rows.length:k==="minute"?480:61;fps=data?data.fps:k==="minute"?8:10;
  $("#seek").max=count-1;
  $("#stage").innerHTML=(k==="minute"||arm&&aspect?"<img>":"<img><img>")+(arm&&aspect?"":"<b class=badge>原版 R1</b>")+"<b class=badge>新版 R2</b>";
  draw(0)
}
function draw(i){
  i=(i+count)%count;if(index===i)return;index=i;
  const path="scan"+aspect+"-"+key;
  const names=arm?(aspect?["after"]:["before","after"]).map(n=>n+"/"+path):key==="minute"?["minute"]:[key+0,key+1];
  document.querySelectorAll("#stage img").forEach((img,j)=>{img.alt=names[j];img.src=names[j]+"/"+i+".jpg"});
  $("#seek").value=i;$("#time").textContent=(i/fps).toFixed(2)+" / "+(key==="minute"?60:(count-1)/fps).toFixed(2)+" s";
  let t=(key==="minute"?["一级分叉","叶片近景","树冠细枝","全株"][Math.floor(i/120)]:"同机位同步")+"　·　"+fps+" 帧/秒";
  if(arm){
    const [state,y,x,d]=sweeps[path].rows[i];
    t="转头 "+y+"°　俯仰 "+x+"°　衣料净空 "+d+" mm　<a href='after/"+path+"/frames.json'>逐帧记录 ↗</a>"
  }
  $("#readout").innerHTML=t+"　·　第 "+(i+1)+" / "+count+" 帧"
}
function play(v){go=v;last=performance.now();$("#play").textContent=v?"暂停":"播放"}
function tick(now){
  if(go){elapsed+=Math.max(0,now-last)*+$("#speed").value*fps/1000;
    if(elapsed>=1){draw(index+Math.floor(elapsed));elapsed%=1}}
  last=now;requestAnimationFrame(tick)
}
function step(i){play(false);elapsed=0;draw(i)}
$("#play").onclick=()=>play(!go);$("#next").onclick=()=>step(index+1);$("#prev").onclick=()=>step(index-1);
$("#seek").oninput=e=>step(+e.target.value);
$("#wind").onclick=()=>group(false);$("#arms").onclick=()=>group(true);
document.onkeydown=e=>{if(e.target.matches("input,select,button")||$("dialog").open)return;
  if(e.code==="Space"){e.preventDefault();play(!go)}
  if(e.key==="ArrowLeft")step(index-1);if(e.key==="ArrowRight")step(index+1)
};
group(false);requestAnimationFrame(tick);
const parts={root:"树根",lower:"下部主干",trunk:"上部主干",base:"一级枝近端",primary:"一级枝末端",secondary:"二级枝",twig:"末端细枝",sprout:"短梢",petiole:"叶根",cluster:"叶簇尖",single:"单叶尖"};
Object.keys(runs).forEach((k,i)=>$("#power").add(new Option(["无风","微风","晴天","小雨","强风","雷雨"][i]+" · "+k,k)));
for(const [k,v] of Object.entries(parts))$("#part").add(new Option(v,k));
$("#power").value="0.86";$("#part").value="trunk";
function chart(){
  const {stats,track}=runs[$("#power").value],k=$("#part").value;
  $("#metrics").replaceChildren();$("#legend").textContent=parts[k];
  for(const [name,v] of Object.entries(parts)){
    const tr=$("#metrics").insertRow();if(name===k)tr.className="on";
    [v,...stats[name].max.map(x=>x.toFixed(2))].forEach(t=>tr.insertCell().textContent=t)
  }
  const top=Math.max(1,Math.ceil(Math.max(...stats[k].max)));
  const svg=$("#plot");let html="";
  for(const y of [0,.5,1])html+='<path d="M42 '+(200-y*176)+'h437" stroke="#c4ccbc"/><text x="7" y="'+(205-y*176)+'">'+top*y+'</text>';
  for(const i of [0,1])html+='<polyline fill="none" stroke="'+(i?"#135842":"#b56538")+'" stroke-width="2" points="'+track.map((row,j)=>(42+j*437/299)+","+(200-row[k][i]*176/top)).join(" ")+'"/>';
  svg.innerHTML='<g font-size="13" fill="#536759">'+html+'<text x="42" y="220">0 s</text><text x="450" y="220">60 s</text></g>'
}
$("#power").onchange=$("#part").onchange=chart;chart();
function gallery(id,names){
  for(const [name,title] of Object.entries(names)){
    const b=document.createElement("button"),both=id!=="trees"&&name!=="watch-rod",files=(both?["before/","after/"]:[id==="trees"?"":"after/"]).map(f=>f+name+".jpg");
    b.innerHTML='<img loading="lazy" alt="" src="'+files.at(-1)+'"><span>'+title+'</span>';
    b.onclick=()=>{play(false);$("dialog strong").textContent=title+(both?"　·　原版 / 新版":"");$("#pair").innerHTML=files.map(f=>'<a target="_blank" href="'+f+'"><img alt="'+title+'" src="'+f+'"></a>').join("");$("dialog").showModal()};
    $("#"+id).append(b)
  }
}
$("dialog button").onclick=()=>$("dialog").close();
gallery("poses",{right:"坐姿右转",rightDown:"右侧俯视",leftArm:"展竿左转",leftDown:"左侧俯视",side:"双臂协作",raise:"站姿展竿",standing:"站姿持竿",lower:"垂放",fold:"收竿",walk:"持竿行走","watch-rod":"持竿看表"});
gallery("world",{window:"桌前",left:"左窗",root:"树根",fork:"主干分叉",crown:"树冠",leaf:"叶片",bank:"回望小屋",far:"对岸",water:"水面倒影"});
gallery("trees",{hero:"窗前桤木",oak:"橡树",willow:"垂柳"})
</script></html>"""


def compact(v):
    return json.dumps(v, ensure_ascii=False, separators=(",", ":"))


for run in motion["runs"].values():
    for row in run["track"]:
        for key, val in row.items():
            row[key] = [round(x, 3) for x in val]
(root / "compare.html").write_text(
    page.replace("__DATA__", compact(motion["runs"])).replace(
        "__SCANS__", compact(sweeps)
    ),
    encoding="utf8",
)
