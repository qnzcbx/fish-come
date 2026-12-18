"""把官方配布清单中的五组文件放入离线缓存，运行套件原始装配与动作。"""

import base64, json, time, hashlib, urllib.request, re, struct, sys, concurrent.futures
from pathlib import Path
from playwright.sync_api import sync_playwright

source = "https://cda-social.github.io/aquarium/"
cache = Path(".cache/04")
out = Path("artifacts/04-A/source")
out.mkdir(parents=True, exist_ok=True)
ids = "ginbuna magoi motsugo yaritanago dojou".split()


def fetch(name):
    path = cache / name
    path.parent.mkdir(parents=True, exist_ok=True)
    if not path.exists():
        with urllib.request.urlopen(source + name, timeout=60) as f:
            path.write_bytes(f.read())
    return path.read_bytes()


manifest = json.loads(fetch("kit/manifest.json"))
files = {f["url"]: f["size"] for k in ids for f in manifest["items"][k]["files"]}
files.update(
    {
        "kit/fish/" + f["path"]: f["size"]
        for f in manifest["kits"]["fish"]["common"]
        if not f["path"].startswith("example")
    }
)


def verify(k):
    data = fetch(k)
    assert len(data) == files[k], k
    return hashlib.sha256(data).hexdigest()


with concurrent.futures.ThreadPoolExecutor(4) as pool:
    hashes = dict(zip(files, pool.map(verify, files)))
if Path("scripts/fish-source.json").exists():
    assert json.loads(Path("scripts/fish-source.json").read_text()) == hashes, (
        "配布内容变化，请复核"
    )
(out / "hashes.json").write_text(json.dumps(hashes, indent=2) + "\n")


# 只在隔离的本地页载入鱼类套件，不运行下载站的页面及业务脚本。
def serve(route):
    name = route.request.url.split("fish.local/")[1]
    if name == "":
        route.fulfill(
            content_type="text/html",
            body='<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><style>body{margin:0}</style>',
        )
        return
    root = Path("node_modules") if name.startswith("three/") else cache
    file = root / name
    if not file.resolve().is_relative_to(root.resolve()) or not file.is_file():
        route.abort()
        return
    data = file.read_bytes()
    if name == "kit/fish/fish-kit.js":
        data += b"\nexport {assets,photoFishInfo}"
    route.fulfill(
        body=data,
        content_type={
            ".js": "text/javascript",
            ".glb": "model/gltf-binary",
            ".webp": "image/webp",
        }[file.suffix],
    )


with sync_playwright() as pw:
    browser = pw.chromium.launch(
        args=["--enable-gpu", "--use-angle=d3d11", "--force-low-power-gpu"]
    )
    p = browser.new_page(viewport=dict(width=1000, height=560))
    errors = []
    p.on(
        "console", lambda m: errors.append(m.text[:700]) if m.type == "error" else None
    )
    p.route("**/*", serve)
    p.goto("http://fish.local/")
    p.evaluate("""async()=>{
    const T=await import('three'),kit=await import('/kit/fish/fish-kit.js')
    const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true}),scene=new T.Scene(),cam=new T.OrthographicCamera(-.62,.62,.3472,-.3472,.01,8)
    r.setSize(1000,560);document.body.appendChild(r.domElement)
    scene.background=new T.Color(0xdedfd8)
    scene.add(new T.HemisphereLight(0xe9f4ff,0xa49988,1.45))
    for(const [c,i,x,y,z] of [[0xfff5df,1.86,-1.5,3,4],[0xbce4ff,.76,1,1.5,-3]]){
      const sun=new T.DirectionalLight(c,i);sun.position.set(x,y,z);scene.add(sun)
    }
    cam.position.z=3
    Object.assign(window,{T,kit,r,scene,cam})
    }""")
    report = {}
    for key in ids:
        data = p.evaluate(
            """async k=>{
        const t=performance.now()
        await kit.loadFish('/fish/v2/',[k])
        const ms=performance.now()-t,a=kit.assets.get(k)
        if(!a?.photos)throw Error('模型缺失 '+k)
        const item=kit.createFish(k)
        item.setDetail('high');const fish=item.object
        fish.rotation.y=-Math.PI/2;fish.scale.setScalar(1/item.length)
        scene.add(fish)
        let sample=[];const gl=r.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2'),queries=[]
        for(let i=0;i<92;i++){
          const t=performance.now();item.update(1/60);const anim=performance.now()-t
          if(i>=32 && ext){const q=gl.createQuery();queries.push(q);gl.beginQuery(ext.TIME_ELAPSED_EXT,q)}
          r.render(scene,cam)
          if(i>=32 && ext)gl.endQuery(ext.TIME_ELAPSED_EXT)
          if(i>=32)sample.push([anim,performance.now()-t])
        }
        const gpu=[]
        for(const q of queries){
          while(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)) await new Promise(ok=>setTimeout(ok,8))
          gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6)
          gl.deleteQuery(q)
        }
        const stats={gpu:ext&&!gl.getParameter(ext.GPU_DISJOINT_EXT)?gpu:[],...kit.photoFishInfo(k),ms,sample,render:{...r.info.render},memory:{...r.info.memory}}
        item.dispose()
        const {hi,lo,map,mouth,eye,headMap,swim}=a
        const geo=g=>({index:Array.from(g.index.array),attr:Object.fromEntries(Object.entries(g.attributes).map(([n,x])=>[n,[x.itemSize,Array.from(x.array)]]))})
        const canvas=document.createElement('canvas')
        canvas.width=map.image.width;canvas.height=map.image.height
        canvas.getContext('2d').drawImage(map.image,0,0)
        return {hi:geo(hi),lo:geo(lo),eye,headMap,swim,mouth,stats,map:canvas.toDataURL('image/webp',.96).split(',')[1]}
        }""",
            key,
        )
        assert not errors, errors
        p.screenshot(path=out / (key + ".png"))
        (out / (key + ".webp")).write_bytes(base64.b64decode(data.pop("map")))
        row = report[key] = data.pop("stats")
        (out / (key + ".json")).write_text(json.dumps(data, separators=(",", ":")))
        print(
            key,
            row["hi"],
            row["lo"],
            row["texture"],
            round(row["ms"]),
            row["render"],
            flush=True,
        )
    (out / "kit.json").write_text(json.dumps(report, indent=2))
    browser.close()
