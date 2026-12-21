"""在编辑过的独立工程内运行，输出仅含这份工程自己设计的引导线。"""
import bpy,json
from pathlib import Path
ob=bpy.data.objects['GR.Guides']
params=json.loads(ob['参数'])
assert len(params)==len(ob.data.splines)
assert ob.mode=='OBJECT','先退出曲线编辑模式'
for g,path in zip(params,ob.data.splines):
    g['points']=[[round(p.co.x*1000,3),round(p.co.z*1000-1733,3),round(-p.co.y*1000,3)] for p in path.points]
target=Path(bpy.data.filepath).parent/'guide-edited.json'
target.write_text(json.dumps(params,ensure_ascii=False),'utf8')
print(target)
