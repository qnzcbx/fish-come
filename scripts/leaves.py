"""把三种 CC0 落叶临时混入原地面的着色器，截取同机位试铺图。"""
import hashlib
import io
import os
from pathlib import Path
from urllib.request import Request, urlopen
from zipfile import ZipFile
from playwright.sync_api import sync_playwright

out = Path('artifacts/01-A-R2')
out.mkdir(parents=True, exist_ok=True)
folder = Path('.cache/vegetation/leaves')
folder.mkdir(parents=True, exist_ok=True)
sources = {
    '009': ('065e776d22c4f27320be525128760f7abb30c208063c91ec7d3eda7888f8b8e8',),
    '003': ('e1fe04420864c006b4afc9123fec6831a25e87c8ece898d49bf1684ae354c2b5',
            '1daa98ad97dc396ddad28e038efd251669cc535fb8779bc0b5c51ce566fb7cb0'),
    '006': ('a0bcca2c3e26102b3086b3b59b57257296792ae581b3bd960aa7be4fb0affb64',
            '5d5b211969609126f1fc9c22df6a888548caccb0854da43571399eeb0bf96538'),
}
for number, hashes in sources.items():
    archive = None
    stem = 'ScatteredLeaves'+number+'_1K-JPG'
    for layer, digest in zip(('Color','Opacity'), hashes):
        file = folder/(stem+'_'+layer+'.jpg')
        if file.exists():
            raw = file.read_bytes()
        else:
            if archive is None:
                cache = Path('.cache/leaves'+number+'.zip')
                url = 'https://ambientcg.com/get?file='+stem+'.zip'
                if cache.exists():
                    archive = ZipFile(cache)
                else:
                    with urlopen(Request(url,headers={'User-Agent':'fish-come/1.0'}),timeout=90) as res:
                        archive = ZipFile(io.BytesIO(res.read()))
            raw = archive.read(file.name)
        if hashlib.sha256(raw).hexdigest() != digest:
            raise ValueError(file.name+' 校验失败')
        if not file.exists():
            file.write_bytes(raw)
    if archive:
        archive.close()

def inject(route):
    res = route.fetch()
    src = res.text().replace('cabin: debug','cabin: debug, study:{T,scene,cam,exterior}')
    src = src.replace('t * 1e-3','1.0').replace('t * 0.001','1.0')
    route.fulfill(response=res, body=src)

with sync_playwright() as pw:
    b = pw.chromium.launch(args=['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu'])
    page = b.new_page(viewport={'width':1440,'height':810})
    errors = []
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m: errors.append(m.text) if m.type=='error' else None)
    page.route('**/src/core.ts*',inject)
    page.goto(os.getenv('R2_URL','http://127.0.0.1:5293/'),timeout=90000)
    page.wait_for_function('window.cabin?.metrics().completed>4',timeout=120000)
    page.evaluate(Path('scripts/leaves.js').read_text(encoding='utf-8').strip().removesuffix(';'))
    for label,pose in [('entry',[3.6,1.1,8.4,1.15,-.27,5.5]),('tree',[-2.7,.89,4.7,-4.56,-.33,2.88])]:
        for mode in ['base','mixed']:
            page.evaluate("""([pose,mixed])=>{
                cabin.view(4,false)
                const {cam,exterior,amount}=study
                amount.value=Number(mixed)
                cam.position.fromArray(pose)
                cam.lookAt(...pose.slice(3))
                cam.fov=49
                cam.updateProjectionMatrix()
                exterior.invalidate()
            }""",[pose,mode=='mixed'])
            page.wait_for_function('f=>cabin.metrics().completed>f+3',arg=page.evaluate('cabin.metrics().frames'),timeout=90000)
            page.screenshot(path=out/f'leaves-{label}-{mode}.png',timeout=90000)
            print(label,mode,flush=True)
    b.close()
    assert not errors, errors
