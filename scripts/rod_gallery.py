"""将帧序列和同机位照片编成无需联网的实机观察簿。"""

import json
from html import escape
from rod_report import root, get, render


def grid(items, base="gallery", ext="jpg", cols=3):
    cells = []
    for name, label in items:
        path = name if "." in name else f"{base}/{name}.{ext}"
        assert (root / path).exists(), path
        cells.append(
            f'<button class="photo" data-src="{path}"><img loading="lazy" src="{path}" alt="{label}"><span>{label}</span></button>'
        )
    return f'<div class="grid c{cols}">' + "".join(cells) + "</div>"


def table(md):
    rows = md.splitlines()

    def tr(row, cell):
        return (
            "<tr>"
            + "".join(
                f"<{cell}>{escape(s)}</{cell}>" for s in row.strip("|").split("|")
            )
            + "</tr>"
        )

    return (
        '<div class="scroll"><table>'
        + tr(rows[0], "th")
        + "".join(tr(r, "td") for r in rows[2:])
        + "</table></div>"
    )


perf, rates, mesh, soak = map(table, render())
route = get("walk/route")["film"]
movies = [
    ["窗前至池边 · 往返实录", "walk/walk", [round(f[2] - route[0][2]) for f in route]]
]
for n, name in [
    (0, "取竿与握紧"),
    (2, "开门通过"),
    (3, "空手起坐"),
    (4, "携竿起坐"),
    (5, "坐姿展竿与理线"),
    (8, "垂放入水与稳定"),
    (11, "提起与摆动"),
    (12, "收竿"),
    (13, "归架"),
    (14, "加载与回弹"),
]:
    count = len(get(f"film/{n}/frames"))
    movies.append([name, f"film/{n}/", [round(j * 1000 / 12) for j in range(count)]])
for name, path, frames in movies:
    assert all((root / f"{path}{i}.jpg").exists() for i in range(len(frames))), name

page = (
    """<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>芦影三六 · 鱼来实机观察簿</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#203830;background:#f6f4eb;font:15px/1.8 system-ui,"Microsoft Yahei",sans-serif}a{color:inherit;text-underline-offset:5px}main,nav div,header div{width:min(91%,1160px);margin:auto}header{background:linear-gradient(85deg,#0b211bec 1%,#11241d66 44%,transparent 72%),url(gallery/wait.jpg) center 70%/cover;color:#fffdf1}header div{padding:clamp(70px,9vw,156px) 0}h1,h2,h3{font-family:"Songti SC","SimSun",serif;font-weight:600;line-height:1.26}h1{font-size:clamp(46px,6vw,78px);letter-spacing:.12em;margin:.27em 0}header p{margin:0 0 32px}small{font:600 13px/1.5 system-ui;letter-spacing:3px;color:#a45632}header small{color:#f0d6a1}header a{display:inline-block;margin:4px 18px 0 0}header a:first-of-type{border-radius:3px;background:#fff5db;color:#22392e;padding:9px 20px;text-decoration:none}nav{position:sticky;top:0;background:#f6f4ebfa;border-bottom:1px solid #cbcbbf;z-index:1}nav div{display:flex;gap:30px;white-space:nowrap;overflow:auto}nav a{padding:15px 0;text-decoration:none}nav a:hover,main a:hover{color:#a45632}section{scroll-margin-top:56px;padding:56px 0;border-bottom:1px solid #b4b9ac}h2{font-size:clamp(27px,3.4vw,42px);margin:10px 0 19px}h3{font-size:23px;margin:36px 0 17px}p{max-width:56em}button,select{font:inherit;cursor:pointer;color:inherit;background:transparent;border:0;padding:0}button:hover{color:#b55928}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;margin:24px 0}.c2{grid-template-columns:repeat(2,1fr)}.photo{text-align:left;font-size:14px}.photo span{display:block;padding:6px 0;border-bottom:1px solid #d4d6c9}.photo span:after{content:"↗";float:right}.photo img,#screen{display:block;aspect-ratio:16/9;object-fit:contain;width:100%;background:#e3e4d9}.photo:hover img{filter:brightness(1.06)}.stage{background:#17372f;color:#f9f6e5;padding:18px;max-width:920px;margin:24px auto}.stage div{display:flex;align-items:center;flex-wrap:wrap;gap:14px}.stage button,.stage select{background:#f2efdc;color:#193e32;border-radius:3px;padding:4px 10px}.stage output{margin-left:auto;font:14px monospace}#screen{margin:14px 0}#bar{flex:1;min-width:95px;accent-color:#ffce86}.scroll{overflow:auto;margin:16px 0}table{width:100%;text-align:right;white-space:nowrap;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums}td,th{padding:8px;border-bottom:1px solid #d7d7ca}th{background:#e2e7d9}td:first-child,th:first-child{text-align:left}dialog{color:white;border:0;background:#13251f;padding:15px;max-width:97vw}dialog::backdrop{background:#091710ed}dialog img{max-width:92vw;max-height:79vh;display:block;margin:auto}dialog div{display:flex;gap:20px;margin-top:8px}#caption{margin-right:auto}footer{padding:42px 0 90px}summary{cursor:pointer}details{margin-top:21px}
@media(max-width:690px){.grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.c2{grid-template-columns:1fr}nav div{gap:20px}.stage{margin-inline:-4vw;padding:12px}.stage div{gap:7px}.stage button,.stage select{font-size:13px;padding:4px 6px}.stage output{font-size:12px}header{background-position:60% center}section{padding:36px 0}.photo{font-size:13px}dialog div{gap:10px;font-size:13px}}
</style>
<header><div><small>鱼来　/　实机观察簿　05.A</small><h1>芦影三六</h1><p>从窗边取竿，到芦苇旁坐下。<br>四节振出手竿与岸边木凳的第一人称实录。</p>
<a href="http://127.0.0.1:5295/">进入小屋 ↗</a><a href="http://127.0.0.1:5295/rod-lab.html">钓具实验室</a><a href="http://127.0.0.1:5295/pond-lab.html">池塘实验室</a></div></header>
<nav><div><a href="#film">连续动作</a><a href="#gear">竿架与钓具</a><a href="#hand">手部</a><a href="#seat">岸凳</a><a href="#pond">水面与水下</a><a href="#test">实测</a><a href="#old">回归与限制</a></div></nav>
<main><section id="film"><small>01　/　行程</small><h2>从书桌出发</h2>
<p>选择完整往返或单独动作。往返实录按生产页面的采样时间播放，脚本控制视线和按键。分段动作在实验室按每秒 12 帧录制，可逐帧检查。所有片段均为无声画面。</p>
<div class="stage"><div><select id="movie" aria-label="动作"></select><select id="speed" aria-label="播放速度"><option value="1">原速</option><option value=".5">半速</option><option value=".25">四分之一速</option><option value="2">两倍速</option></select><output id="info"></output></div>
<img id="screen" src="walk/walk0.jpg" alt="实机连续动作">
<div><button id="play">播放</button><input type="range" id="bar" min="0" value="0" aria-label="帧"><button id="prev">上一帧</button><button id="next">下一帧</button></div></div>
"""
    + grid(
        [
            ("gripped", "携竿待机"),
            ("door-open", "面向房门"),
            ("walk/walk83.jpg", "经过门框"),
            ("walk/walk132.jpg", "沿小径前行"),
            ("bench", "抵达岸边"),
            ("sit", "携竿落座"),
            ("up", "收竿起身"),
            ("return", "回到台阶"),
            ("reseated", "重回窗前"),
        ],
        "walk",
        "png",
    )
    + """
</section><section id="gear"><small>02　/　器物</small><h2>西墙中间的一根竿</h2>
<p>点开任意照片看原图，左右方向键翻页。每组左边为改造前，右边为改造后，窄屏按上下排列。</p>
"""
    + grid(
        [
            (f"{folder}/{name}.jpg", label + " · " + suffix)
            for name, label in [("rack", "竿架"), ("window", "窗前"), ("bank", "池岸")]
            for folder, suffix in [("base", "原貌"), ("eco", "新版")]
        ],
        cols=2,
    )
    + """
<h3>四节碳素手竿</h3><p>收纳长 1.035 m，展开长 3.600 m。竿尖以 34 mm 红绳连接主线。棕色缠柄外径约 28 mm，握点距竿底 152 mm。</p>
"""
    + grid(
        [
            ("storage", "收纳"),
            ("blank", "展开全长"),
            ("wrap", "螺旋缠柄"),
            ("joint", "管节搭接"),
            ("wire", "节口线框"),
            ("cord", "梢绳连接"),
            ("air-float", "漂体与漂尾"),
            ("air-lead", "铅座"),
            ("air-hook", "单钩"),
        ]
    )
    + """
</section><section id="hand"><small>03　/　抓握</small><h2>从离架到掌心</h2>
"""
    + grid(
        [
            ("reach", "伸手接近"),
            ("hand", "五指合拢"),
            ("lift-off", "脱离托叉"),
            ("wait", "第一人称"),
            ("above", "正上方"),
            ("left", "左侧"),
            ("right", "右侧"),
            ("palm", "掌内"),
            ("back", "手背"),
            ("fingers", "指腹贴合"),
            ("cuff", "手腕与袖口"),
            ("body", "坐姿包络与骨链"),
        ]
    )
    + """
<p>右手蒙皮三角面至标称握柄圆柱的最近净空，单位为毫米。浅蓝虚线标示近似躯干、腿与膝盖。第一人称没有完整人形，侧面可见袖管的近肩截面。</p>"""
    + mesh
    + """
</section><section id="seat"><small>04　/　岸边</small><h2>坐在木凳上</h2>
"""
    + grid(
        [
            ("window-down", "窗前俯视"),
            ("approach", "走近岸凳"),
            ("feet", "板脚与地面"),
            ("input/empty.jpg", "空手落座"),
            ("assist", "左手送节"),
            ("rig", "整理线组"),
            ("look-down", "低头看握柄"),
            ("look-up", "抬头看梢端"),
            ("walk/watch.png", "持竿看表"),
        ]
    )
    + grid(
        [
            ("wait", "坐姿 · 晴天"),
            ("standing", "站姿 · 朝同一方向"),
            ("dusk", "黄昏"),
            ("rain", "雨天"),
            ("dark", "夜间"),
            ("input/low.jpg", "轻量画质"),
        ],
        cols=2,
    )
    + """
</section><section id="pond"><small>05　/　线组</small><h2>浮漂越过水面</h2>
"""
    + grid(
        [
            ("hang", "自然垂线"),
            ("in", "垂放"),
            ("drop0", "触水倾斜"),
            ("drop3", "浮漂立起"),
            ("float", "水下漂身"),
            ("line", "主线与竿梢"),
            ("surface", "水面交界"),
            ("sinker5", "水下铅坠"),
            ("hook", "水下钩尖"),
            ("out", "提线"),
            ("folding", "收节"),
            ("put", "归架"),
        ]
    )
    + """
</section><section id="test"><small>06　/　实验</small><h2>弯曲、回弹与线长</h2>
"""
    + grid([("experiment", "外力与梢端轨迹"), ("pull", "加载状态")], cols=2)
    + """
<p>100 轮加载与卸载。固定步长测试包含 10 至 120 FPS 与一次 4 秒长帧，默认每主步分两次。末两行用于比较子步数，单子步时误差会明显放大。</p>"""
    + rates
    + """
<h3>双显卡同机位对照</h3><p>1280 × 720。坐姿入水相对前后两次空手的差值，CPU 列为持竿本身的耗时。短测受温度和场景可见性影响，GPU 差值包含整帧波动。MX330 低画质组发生频率跳变，负差值不能用于判断开销。</p>"""
    + perf
    + """
<h3>十分钟生产实跑</h3><p>这一轮早于整线校正和最后的手势优化。MX330 后期降至 139 MHz、72°C，帧率偏低。每两分钟主动回收一次 JS 堆。</p>"""
    + soak
    + """
<a href="../../docs/05-A-performance.md">性能报告与逐帧统计</a>　<a href="cycles.json">循环记录</a>　<a href="sim.json">物理采样</a>　<a href="walk/route.json">往返记录</a>
</section><section id="old"><small>07　/　复核</small><h2>小屋与池塘</h2>
"""
    + grid(
        [
            ("watch", "查看腕表"),
            ("phone", "使用手机"),
            ("cup", "茶杯"),
            ("pot", "倒茶"),
            ("next", "翻页"),
            ("pond/follow5295.jpg", "池塘追踪"),
        ],
        "actions",
    )
    + """
<details><summary>展开十二个历史机位</summary>"""
    + grid(
        [
            (str(p.relative_to(root).as_posix()), p.stem)
            for p in sorted((root / "regression").glob("*.png"))
        ]
    )
    + """</details>
<p><a href="regression/metrics.json">门窗与机位</a>　<a href="input/log.json">输入与暂停</a>　<a href="actions/regression.json">生活动作</a>　<a href="remount.json">重挂与中断</a>　<a href="fish/anchors.json">鱼类锚点</a></p>
<h3>修正与局限</h3><p>调整了指腹闭合、腕部扭转和袖管衔接，增加整线校正并修复了调试线残留。测得的间隙只覆盖右手五个姿态，左手送节和枝叶擦碰仍需目视判断。手竿采用一阶弯曲近似，线板收放与漂体浮力做了简化。本轮玩法止于垂放、等待和提起。</p>
</section><footer><a href="../../docs/05-A.md">技术说明与操作</a>　<a href="../../docs/05-A-performance.md">性能报告</a>　<a href="#film">返回播放器 ↑</a></footer></main>
<dialog><img id="full" alt="原图"><div><span id="caption"></span><button id="left">上一张</button><button id="right">下一张</button><button id="close">关闭</button></div></dialog>
<script>
const movies="""
    + json.dumps(movies, ensure_ascii=False)
    + """;
const el=id=>document.getElementById(id),movie=el('movie'),bar=el('bar'),play=el('play'),speed=el('speed')
movies.forEach(([name])=>movie.add(new Option(name)))
let frames,prefix,i=0,active=false,start=0,offset=0,raf
function paint(j){
 i=Math.min(frames.length-1,Math.max(0,j))
 bar.value=i;el('screen').src=prefix+i+'.jpg'
 el('info').textContent=(frames[i]/1000).toFixed(2)+' s　'+(i+1)+' / '+frames.length
}
function stop(){active=false;cancelAnimationFrame(raf);play.textContent='播放'}
function tick(now){
 const t=offset+(now-start)*Number(speed.value)
 let j=i
 while(j+1<frames.length && frames[j+1]<=t)j++
 if(j!==i)paint(j)
 if(i===frames.length-1)stop()
 else raf=requestAnimationFrame(tick)
}
function run(){
 if(i===frames.length-1)paint(0)
 active=true;offset=frames[i];start=performance.now();play.textContent='暂停'
 raf=requestAnimationFrame(tick)
}
movie.onchange=()=>{stop();[,prefix,frames]=movies[movie.selectedIndex];bar.max=frames.length-1;paint(0)}
movie.onchange()
speed.onchange=()=>{if(active){stop();run()}}
play.onclick=()=>active?stop():run()
bar.oninput=()=>{stop();paint(+bar.value)}
el('prev').onclick=()=>{stop();paint(i-1)}
el('next').onclick=()=>{stop();paint(i+1)}
const photos=[...document.querySelectorAll('.photo')],dialog=document.querySelector('dialog')
let k
function show(j){
 k=(j+photos.length)%photos.length
 const b=photos[k];el('full').src=b.dataset.src;el('caption').textContent=b.textContent
 if(!dialog.open)dialog.showModal()
}
photos.forEach((b,j)=>b.onclick=()=>{stop();show(j)})
el('close').onclick=()=>dialog.close()
el('left').onclick=()=>show(k-1)
el('right').onclick=()=>show(k+1)
dialog.onkeydown=e=>{if(e.key==='ArrowLeft')show(k-1);if(e.key==='ArrowRight')show(k+1)}
</script></html>"""
)
(root / "index.html").write_text(page, encoding="utf8")
