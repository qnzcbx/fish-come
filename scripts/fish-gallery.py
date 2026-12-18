"""整理离线实拍，索引页不需要网络或开发服务器。"""

from pathlib import Path

root = Path("artifacts/04-A")
ids = "ginbuna magoi motsugo yaritanago dojou".split()
names = ["鲫", "鲤", "麦穗鱼", "日本鱊", "泥鳅"]


def figure(path, label):
    assert (root / path).stat().st_size > 1000, path
    media = (
        f'<video src="{path}" controls muted loop playsinline preload="metadata"></video>'
        if path.endswith(".mp4")
        else f'<a href="{path}"><img loading="lazy" src="{path}" alt="{label}"></a>'
    )
    return f"<figure>{media}<figcaption>{label}</figcaption></figure>"


html = """<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>鱼来 · 鱼类观察图录</title>
<style>
body{margin:auto;background:#f7f7f0;color:#133c35;max-width:1180px;padding:4vw;font:15px/1.8 system-ui}
h1,h2{font-family:serif;font-weight:500;letter-spacing:.08em}h1{font-size:clamp(26px,5vw,54px);margin:.2em 0}h2{margin:32px 0 14px;border-top:1px solid #ced6c5;padding-top:18px}
small{letter-spacing:.2em;color:#95521e}nav{display:flex;gap:5px;position:sticky;top:0;background:#f7f7f0;padding:12px 0;z-index:1;flex-wrap:wrap}button{background:transparent;border:1px solid #becdbd;padding:8px 14px;color:inherit;cursor:pointer;border-radius:4px}
button.on{background:#174940;color:white}article{display:grid;gap:12px;grid-template-columns:repeat(2,1fr)}figure{margin:0}img,video{display:block;width:100%;border-radius:4px}figcaption{font-size:13px;margin:5px 0 10px}section[hidden]{display:none}
.frames{grid-template-columns:repeat(4,1fr);gap:5px}.frames figcaption{text-align:center}
a{color:inherit}@media(max-width:630px){article{grid-template-columns:1fr}.frames{grid-template-columns:1fr 1fr}button{padding:6px 9px}}
</style>
<small>鱼 来　 /　04.A　 ·　WEBGL 2</small><h1>淡水鱼观察图录</h1>
<p>五种体形，十四种动作。点击照片查看原尺寸。视频为浏览器渲染的固定步长采样，性能数据见 <a href="perf.md">实测记录</a>。</p><nav>"""
html += (
    "".join(f"<button>{name}</button>" for name in names + ["群游与比例"]) + "</nav>"
)
for k, name in zip(ids, names):

    def fish(s, t):
        return figure(k + "/" + s + ".jpg", t)

    html += f"<section hidden><h2>{name}　·　原件与精修</h2><article>"
    html += figure("source/" + k + ".png", "作者 Fish Kit 原程序，独立摄影棚") + fish(
        "side", "精修模型，固定位置，悬停"
    )
    html += fish("compare", "相同灯光与驱动，上排原资产，下排精修") + figure(
        k + "/sync.mp4", "同步回放　巡游 → 急转 → 冲刺 → 恢复，24 帧 / 秒"
    )
    html += "</article><h2>视角与局部</h2><article>"
    for s, t in zip(
        "angle front rear top belly eye scales pectoral tail water".split(),
        "斜侧 正面 尾视 俯视 腹面 眼与鳃盖 体表 胸鳍 尾鳍 柔和水下".split(),
    ):
        html += fish(s, t)
    html += "</article><h2>同一时间的精度对照与同种个体</h2><article>"
    for i in range(3):
        html += fish("lod" + str(i), f"LOD {i}")
    html += fish("seeds", "种子 731 / 928 / 1125 / 1322 / 1519") + "</article>"
    for key, label, dt in [
        ("cruise", "巡游", 87),
        ("turn", "急转", 103),
        ("burst", "冲刺", 50),
    ]:
        html += f'<h2>{label}　·　间隔 {dt} ms</h2><article class="frames">'
        for n in range(8):
            html += fish(key + str(n), f"{dt * (n + 1)} ms")
        html += "</article>"
    html += "</section>"
html += "<section hidden><h2>实际标称全长与群游</h2><article>"
for s, t in [
    ("lengths.png", "同一比例尺"),
    ("school.mp4", "30 尾混游"),
    ("crowd.png", "200 尾，自动精度"),
    ("fish.png", "单鱼观察"),
    ("compare.png", "同步对照"),
    ("mobile.png", "窄屏布局"),
    ("lod.png", "精度对照"),
    ("wire.png", "线框与局部轴"),
    *[
        (f"light-{i}.png", label)
        for i, label in enumerate(
            "中性摄影棚 浅水 柔和水下 晴日 阴天 黄昏 夜晚 离水湿润".split()
        )
    ],
]:
    html += figure(s, t)
html += """</article></section>
<script>
const list=[...document.querySelectorAll('button')],panels=document.querySelectorAll('section')
function show(index){
  panels.forEach((p,i)=>{p.hidden=index!==i;list[i].classList.toggle('on',!p.hidden);if(p.hidden)p.querySelector('video')?.pause()})
  scrollTo(0,0)
}
list.forEach((b,i)=>b.onclick=()=>show(i));show(0)
</script></html>"""
(root / "index.html").write_text(html, encoding="utf8")
