"""组合固定机位、真实路线与实验室的同步逐帧检查页面。"""

from pathlib import Path
import json, math, statistics
from html import escape

root = Path("artifacts/05-A-R1")


def data(p):
    return json.loads((root / (p + ".json")).read_text(encoding="utf8"))


def film(n, name):
    a, b = [data(f"{kind}/{n}/frames") for kind in ("before", "after")]
    for label, frames in [("before", a), ("after", b)]:
        assert all((root / f"{label}/{n}/{i}.jpg").exists() for i in range(len(frames)))

    def sync(i):
        if n not in (5, 12):
            return min(i, len(a) - 1)
        # 分开对齐准备、三次锁节和理线时间。收竿使用相同的逆向对应。
        t = b[i][2]
        x = [0, 1.04, 4.52, 8, 11.48, 13.61]
        y = [0, 0.83, 1.99, 3.15, 4.31, 6.25]
        j = next((k for k in range(1, len(x)) if t <= x[k]), 5)
        target = y[j - 1] + (y[j] - y[j - 1]) * ((t - x[j - 1]) / (x[j] - x[j - 1]))
        return min(range(len(a)), key=lambda k: abs(a[k][2] - target))

    return dict(
        name=name,
        old=f"before/{n}/",
        new=f"after/{n}/",
        match=[sync(i) for i in range(len(b))],
        time=[100 * i for i in range(len(b))],
    )


def route():
    paths = ("../05-A/walk", "walk")
    a, b = [data(path + "/route")["film"] for path in paths]
    for path, frames in zip(paths, (a, b)):
        assert all((root / path / f"walk{i}.jpg").is_file() for i in range(len(frames)))

    def phases(rows):
        starts = [0]
        for i in range(1, len(rows)):
            if rows[i][-1] != rows[i - 1][-1]:
                starts.append(i)
        return starts + [len(rows)]

    x, y = phases(a), phases(b)
    match = []
    for j, (begin, end) in enumerate(zip(y, y[1:])):
        k = next(
            (
                k
                for k in sorted(range(len(x) - 1), key=lambda k: abs(k - j))
                if a[x[k]][-1] == b[begin][-1]
            ),
            min(j, len(x) - 2),
        )
        for i in range(begin, end):
            match.append(x[k] + int((x[k + 1] - x[k]) * (i - begin) / (end - begin)))
    return dict(
        name="完整往返 · 实录",
        old="../05-A/walk/walk",
        new="walk/walk",
        match=match,
        time=[round(v[2] - b[0][2]) for v in b],
    )


def table(md):
    html = '<div class="scroll"><table>'
    for i, line in enumerate(md.splitlines()):
        tag = "th" if not i else "td"
        if i != 1:
            html += (
                "<tr>"
                + "".join(
                    f"<{tag}>{escape(x)}</{tag}>" for x in line.strip("|").split("|")
                )
                + "</tr>"
            )
    return html + "</table></div>"


def measurements():
    rows = []
    for card, label in [("mx", "MX330"), ("xe", "Iris Xe")]:
        runs = [(5297, "05.A"), (5295, "R1")]
        if card == "mx":
            for tag, title in [
                ("final-5295", "最终复测"),
                ("pair-5297", "连续 · 05.A"),
                ("pair-5295", "连续 · R1"),
            ]:
                if (root / f"perf/{tag}-mx-high.json").exists():
                    runs.append((tag, title))
        for port, name in runs:
            test = data(f"perf/{port}-{card}-high")
            for state, mode in [
                ("empty", "空手"),
                ("hold", "持竿"),
                ("waiting", "等待"),
            ]:
                segment = test["sets"][state]
                v = segment["frames"]
                spans = sorted(b[0] - a[0] for a, b in zip(v, v[1:]))

                def med(v):
                    return f"{statistics.median(v):.2f}"

                def pct(k):
                    return f"{spans[math.ceil(k * len(spans)) - 1]:.1f}"

                rows.append(
                    [
                        label,
                        name,
                        mode,
                        str(len(v)),
                        segment["device"].splitlines()[-1].split(", ")[1].split(" ")[0]
                        if card == "mx"
                        and "MHz" in segment["device"]
                        and ", " in segment["device"]
                        else "—",
                        med([r[8]["frameCost"] for r in v])
                        if state != "empty"
                        else "—",
                        med([r[9] for r in v if r[9] is not None]),
                        pct(0.50),
                        pct(0.95),
                        str(round(statistics.median(r[2] for r in v))),
                    ]
                )
    return (
        "|显卡|版本|状态|采样帧|阶段末 MHz|动作 ms|GPU ms|帧间隔 P50 ms|P95 ms|调用|\n|---|---|---|---|---|---|---|---|---|---|\n"
        + "\n".join("|" + "|".join(r) + "|" for r in rows)
    )


def tile(path, name):
    assert (root / path).is_file(), path
    return f'<button class="photo" data-src="{path}"><img loading="lazy" src="{path}" alt="{name}"><span>{name}</span></button>'


def pairs(items):
    return "".join(
        tile(f"{v}/{key}.jpg", f"{label}　·　{name}")
        for key, name in items
        for v, label in [("before", "原版"), ("after", "R1")]
    )


def make():
    videos = [
        film(n, label)
        for n, label in [
            (5, "逐节展开"),
            (0, "取竿"),
            (1, "携带"),
            (2, "出门"),
            (4, "落座与起身"),
            (8, "垂放"),
            (9, "等待"),
            (11, "提起"),
            (12, "收竿"),
            (13, "放回"),
        ]
    ]
    videos.append(route())
    page = (
        """<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>鱼来 · 持竿动作对照</title>
<style>
:root{--ink:#1b342c;--moss:#2c614f;--line:#cbcfc5;--cream:#f7f5ed;--orange:#904420}
*{box-sizing:border-box}body{margin:0;background:var(--cream);color:var(--ink);font:15px/1.7 system-ui,'Microsoft YaHei',sans-serif}
header,nav,main,footer{width:min(92%,1440px);margin:auto}
header{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding:18px 0;gap:12px;flex-wrap:wrap}
header strong{letter-spacing:.24em}a{color:var(--moss);text-underline-offset:5px}a:hover,button:hover{color:var(--orange)}nav{display:flex;gap:20px;overflow:auto;white-space:nowrap}
nav a{text-decoration:none;padding:14px 0}h1,h2{font-family:SimSun,serif;letter-spacing:.06em;margin:5px 0}h1{font-size:clamp(28px,4vw,48px)}h2{font-size:clamp(24px,3vw,34px)}
section{padding:40px 0;border-bottom:1px solid var(--line)}section:first-child{padding-top:13px}small{font:600 13px system-ui;letter-spacing:2px;color:var(--orange)}
p{max-width:58em;margin:10px 0 22px}select,button,input{font:inherit;color:inherit;cursor:pointer}
select,button{padding:6px 15px;background:transparent;border:1px solid var(--line);border-radius:4px}
.tabs{display:flex;gap:8px;overflow:auto;white-space:nowrap;padding:13px 0 19px}
.tabs .chosen,#play{background:var(--moss);border-color:var(--moss);color:ivory}
.viewer,.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}
.viewer{gap:3px}.viewer figure{margin:0;position:relative;background:#112720}
img{display:block;max-width:100%}.viewer img,.photo img{width:100%;aspect-ratio:16/9;object-fit:contain}
figcaption{position:absolute;top:12px;left:12px;color:#fff;background:#0a241bd9;padding:3px 11px;border-radius:3px;font-size:13px}
.controls{display:flex;align-items:center;gap:12px;margin:16px 0;flex-wrap:wrap}
input{accent-color:var(--moss);flex:1;min-width:98px}output{font:14px monospace}
.photo{border:none;border-radius:0;padding:0;text-align:left}.photo span{display:block;padding:7px 0;border-bottom:1px solid var(--line)}.photo span:after{content:"↗";float:right}
.grid{margin:20px 0}.third{grid-template-columns:repeat(3,minmax(0,1fr))}
dialog{border:none;padding:12px;background:#132721;color:ivory}dialog img{max-height:78vh;max-width:90vw}dialog::backdrop{background:#081811df}
.scroll{overflow:auto;margin:20px 0}table{font-variant-numeric:tabular-nums;width:100%;white-space:nowrap;text-align:right;border-collapse:collapse}td,th{border-bottom:1px solid var(--line);padding:7px}th{background:#e5e8df}footer{padding:34px 0 64px}
@media(max-width:750px){.viewer,.grid{grid-template-columns:1fr}.controls{gap:6px}.controls button,select{padding:5px 9px}.tabs{padding-top:5px}section{padding:26px 0}.photo span{padding:3px 0}.controls input{flex-basis:100%;order:-1}figcaption{top:6px;left:6px;font-size:11px}.controls output{font-size:12px}}
</style>
<header><strong>鱼来　/　05.A–R1</strong><div><a href="http://127.0.0.1:5295/">返回小屋</a>　<a href="http://127.0.0.1:5295/rod-lab.html">自由观察 ↗</a></div></header>
<nav><a href="#sync">同步回放</a><a href="#grasp">握持与袖管</a><a href="#seat">钓位与光影</a><a href="#numbers">验证记录</a></nav>
<main><section id="sync"><small>01　/　动作</small><h1>一根手竿，两个版本</h1>
<div class="tabs" id="tabs"></div><div class="viewer"><figure><img id="old" alt="原版"><figcaption>05.A　原版</figcaption></figure><figure><img id="new" alt="修订版"><figcaption>05.A–R1　新版</figcaption></figure></div>
<div class="controls"><button id="play">播放</button><button id="back">上一帧</button><button id="next">下一帧</button><input type="range" min="0" value="0" id="bar" aria-label="时间轴"><output id="num"></output><select id="speed" aria-label="速度"><option value="1">原速</option><option value=".5">半速</option><option value=".25">四分之一速</option></select></div>
<p>回放以新版为准，旧版按动作阶段对齐。展开与收竿在每节锁定时同步。单项动作每秒 10 帧，完整往返沿用实拍时间，记录于末次走线与回撤调整前。最新动作请看单项回放。所有片段均为无声连续帧。按左右键逐帧，空格播放或暂停。</p>
</section><section id="grasp"><small>02　/　手部</small><h2>从竿架到水边</h2>
<p>取竿只用右手。左手夹住一节后，右手配合回送，每节分四次抽出。点照片可看原图。在钓具实验室选择「左手夹持」或「左肘与袖管」，可旋转、缩放并开启锚点。</p>
<div class="grid">"""
        + pairs(
            [
                ("take", "取竿"),
                ("carry", "室内携带"),
                ("pull", "展竿"),
                ("wrap", "掌心"),
                ("thumb", "手背"),
                ("arm", "坐姿侧面"),
                ("wait", "等待"),
            ]
        )
        + """</div>
<div class="grid third">"""
        + "".join(
            tile(f"after/{k}.jpg", name)
            for k, name in [
                ("pin0", "梢节"),
                ("pin1", "三节"),
                ("pin2", "二节"),
                ("back0", "梢节 · 背面"),
                ("back1", "三节 · 背面"),
                ("back2", "二节 · 背面"),
                ("sleeve", "左肘"),
                ("debug", "锚点与骨链"),
                ("cuff", "右袖口"),
            ]
        )
        + """</div>
<div class="grid">"""
        + tile("after/guide.jpg", "理线 · 退出线夹")
        + tile("after/lower.jpg", "垂放 · 放低竿梢")
        + """</div>
</section><section id="seat"><small>03　/　池岸</small><h2>木凳左移 36 厘米</h2><div class="grid">"""
        + pairs(
            [
                ("bank", "接近木凳"),
                ("seat", "板脚与花草"),
                ("west", "西侧小径"),
                ("west2", "低头看地面"),
            ]
        )
        + tile("before/off.jpg", "诊断 · 原版关闭太阳阴影")
        + tile("after/stand.jpg", "新版 · 站姿等待")
        + """</div></section>
<section id="numbers"><small>04　/　实测</small><h2>双显卡与动作记录</h2>
<p>生产构建，高画质 1280 × 720。动作耗时包含手臂、物理和动态几何，GPU 栏为整帧中位数。采样时的时钟频率和机器负载不稳定，请对照原始数据阅读。</p>"""
        + table(measurements())
        + """
<p><a href="rates.json">多帧率</a>　<a href="sweep.json">展收全程采样</a>　<a href="mesh.json">蒙皮检查</a>　<a href="pose.json">骨骼逐帧</a>　<a href="cycles.json">重复交互</a>　<a href="walk/route.json">往返路线</a>　<a href="../../docs/05-A-R1.md">完整报告</a></p>
</section></main><footer><a href="#sync">回到同步回放 ↑</a></footer>
<dialog><img id="detail" alt="原图"><div class="controls"><output id="title"></output><button id="prevImg">上一张</button><button id="nextImg">下一张</button><button id="close">关闭</button></div></dialog>
<script>
const films="""
        + json.dumps(videos, ensure_ascii=False)
        + """;
const $=id=>document.getElementById(id),bar=$('bar'),play=$('play'),speed=$('speed'),modal=document.querySelector('dialog')
let movie,at=0,raf=0,start,index=0
function stop(){cancelAnimationFrame(raf);raf=0;play.textContent='播放'}
function draw(i){
 at=Math.min(movie.time.length-1,Math.max(i,0));bar.value=at
 $('old').src=movie.old+movie.match[at]+'.jpg';$('new').src=movie.new+at+'.jpg'
 $('num').textContent=(movie.time[at]/1000).toFixed(2)+' s　'+(at+1)+' / '+movie.time.length
}
function tick(now){
 let i=at
 while(i<movie.time.length-1&&movie.time[i+1]<=(now-start)*speed.value)i++
 if(i!==at)draw(i)
 if(i===movie.time.length-1)stop();else raf=requestAnimationFrame(tick)
}
function run(){if(at>=movie.time.length-1)draw(0);start=performance.now()-movie.time[at]/speed.value;play.textContent='暂停';raf=requestAnimationFrame(tick)}
play.onclick=()=>raf?stop():run()
speed.onchange=()=>{if(raf){stop();run()}}
const jump=i=>{stop();draw(i)}
bar.oninput=()=>jump(+bar.value)
$('back').onclick=()=>jump(at-1);$('next').onclick=()=>jump(at+1)
films.forEach(f=>{
 const b=document.createElement('button');b.textContent=f.name
 b.onclick=()=>{movie=f;bar.max=f.time.length-1;jump(0);$('tabs').querySelector('.chosen')?.classList.remove('chosen');b.classList.add('chosen')}
 $('tabs').append(b)
})
$('tabs').firstElementChild.click()
const photos=[...document.querySelectorAll('.photo')]
function show(i){stop();index=(i+photos.length)%photos.length;const b=photos[index];$('detail').src=b.dataset.src;$('title').textContent=b.textContent;if(!modal.open)modal.showModal()}
photos.forEach((b,i)=>b.onclick=()=>show(i))
$('prevImg').onclick=()=>show(index-1);$('nextImg').onclick=()=>show(index+1);$('close').onclick=()=>modal.close()
document.addEventListener('keydown',e=>{
 if(e.target.matches('input,select'))return
 const d=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0
 if(d){e.preventDefault();modal.open?show(index+d):jump(at+d)}
 if(!modal.open&&e.code==='Space'){e.preventDefault();play.click()}
})
</script></html>"""
    )
    (root / "compare.html").write_text(page, encoding="utf8")


if __name__ == "__main__":
    make()
