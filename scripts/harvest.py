"""Vite 运行时离线制作轻量网格与共享图集，原始素材保留于 experiments。"""
import base64,json,os
from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path('public/assets/vegetation')
with sync_playwright() as pw:
    b=pw.chromium.launch()
    p=b.new_page()
    p.on('console',lambda m: print(m.text[:240]) if m.type in ('error','warning') else None)
    p.route('**/trees.html?prepare',lambda r:r.fulfill(body='<html></html>',content_type='text/html'))
    p.goto(os.getenv('R2_URL','http://127.0.0.1:5293/')+'trees.html?prepare')
    data=p.evaluate("async()=> (await import('/src/lab/harvest.js')).harvest()")
    assert data['sheet'].startswith('data:image/webp')
    for key,name in [('file','pond.glb'),('sheet','pond.webp')]:
        (out/name).write_bytes(base64.b64decode(data[key].split(',')[1]))
    print(data['report'])
    path=Path('artifacts/01-A-R2')
    path.mkdir(parents=True,exist_ok=True)
    (path/'harvest.json').write_text(json.dumps(data['report'],indent=2))
    b.close()
