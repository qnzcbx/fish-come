"""重新打开归档，在独立输出目录复现 Cycles 和观察页图像。"""
from pathlib import Path
import sys
lab=Path(__file__).resolve().parents[1]
dst=lab/'views/G1.1-Head-A'
out=lab/'views/gr'
if 'bpy' in sys.modules:
    import bpy
    sys.path.insert(0,str(dst/'gr'))
    import portrait
    sc=bpy.context.scene
    assert Path(bpy.data.filepath).resolve()==dst/'G1.1-Head-A.blend'
    sc.frame_set(10)
    assert len(bpy.data.objects['G1.Body'].data.shape_keys.key_blocks)==69
    portrait.frame(sc.camera,0,.323,(0,-.0165,1.717))
    sc.cycles.samples=16
    sc.render.resolution_x=sc.render.resolution_y=804
    sc.render.image_settings.file_format='JPEG';sc.render.image_settings.quality=97
    sc.render.filepath=str(out/'repeat-a.jpg')
    bpy.ops.render.render(write_still=True)
else:
    import base64,json
    from playwright.sync_api import sync_playwright
    from PIL import Image
    import numpy as np
    with sync_playwright() as pw:
        b=pw.chromium.launch(args=['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu'])
        pg=b.new_page()
        pg.route_web_socket('**/*',lambda ws:None)
        pg.on('pageerror',lambda x:print(str(x)[:260]))
        pg.goto('http://127.0.0.1:5184/experiments/character-deformation/views/G1.1-Head-A/gr/?qa')
        pg.wait_for_function('()=>!!window.gr',timeout=19000)
        (out/'repeat-web-a.jpg').write_bytes(base64.b64decode(pg.evaluate("()=>gr.shot({span:.31},533,533)")))
        b.close()
    report={}
    for name,ref in [('repeat-web-a','r1'),('repeat-a','GR-bare')]:
        a=np.asarray(Image.open(out/(name+'.jpg')),float)
        b=np.asarray(Image.open(dst/'views/gr'/(ref+'.jpg')),float)
        report[name]=float(abs(a-b).mean())
    print('复现 RGB 平均绝对误差 / 255',report)
    (out/'archive-check.json').write_text(json.dumps(report))
    assert max(report.values())<1
