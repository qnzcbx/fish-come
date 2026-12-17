"""用真实可达网格、碰撞代理和连续行走轨迹绘制俯视验收图。"""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
out=Path(os.getenv('B_OUT','artifacts/01-B'))
def read(name):
    return json.loads((out/(name+'.json')).read_text(encoding='utf8'))
plan=read('plan')
s=plan['site']
route=read('route')
assert route['complete']
w,h=1440,1010
def x(a):return round(476+a*62,2)
def y(b):return round(313+b*62,2)
def pts(items):return ' '.join(f'{x(a)},{y(b)}' for a,b in items)
svg=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" font-family="Microsoft YaHei, sans-serif"><rect width="100%" height="100%" fill="#faf6e9"/>']
add=svg.append
def text(a,b,label,size=18,color='#203b32',weight=500):
    add(f'<text x="{a}" y="{b}" font-size="{size}" fill="{color}" font-weight="{weight}">{label}</text>')
def poly(points,color,width,dash=''):
    add(f'<polyline points="{pts(points)}" stroke="{color}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="{dash or "none"}" fill="none"/>')
def dot(a,b,r,color):
    add(f'<circle cx="{x(a)}" cy="{y(b)}" r="{r}" fill="{color}"/>')
def rect(a,b,c,d,color):
    add(f'<rect x="{x(a)}" y="{y(b)}" width="{(c-a)*62:.2f}" height="{(d-b)*62:.2f}" fill="{color}"/>')
text(42,57,'鱼来   /   环屋小径与活动范围',32,weight=700)
text(830,54,('01.B.R1' if out.name=='01-B-R1' else '01.B')+'     ·     北 ↑     /     单位为米',16)
add('<clipPath id="frame"><rect x="40" y="90" width="1100" height="866" rx="10"/></clipPath><g clip-path="url(#frame)">')
rect(-8,-5,12,12,'#8d9f7b')
coast=[[-8,-3.4],*s['coast'],[12,-3.4]]
add(f'<polygon points="{pts([[-8,-6],*coast,[12,-6]])}" fill="#90c6cb"/>')
poly(coast,'#ecf4dd',3)
for i in range(-7,12):poly([(i,-5),(i,12)],'#ffffff33',1)
for i in range(-4,12):poly([(-8,i),(12,i)],'#ffffff33',1)
rect(-.2,-.2,6.2,5.2,'#d6bfa0')
for a,b,length in plan['runs']:rect(a-.025,b-.025,a+length-.025,b+.04,'#e1e8c9')
poly(s['trail'],'#d9bc89',47)
for obj in plan['parts']:
    a,b,c,d,r,kind=(obj[k] for k in ['a','b','c','d','r','id'])
    if kind=='water':continue
    if obj['box']:rect(a,b,c,d,'#433a2d' if kind in ['wall','frame'] else '#9a7354')
    elif a==c and b==d:dot(a,b,r*62,{'tree':'#365d3e','rock':'#77766a'}.get(kind,'#574936'))
    else:poly([(a,b),(c,d)],'#395e42' if kind=='hedge' else '#655340',max(3,2*r*62))
for z in s['steps']:poly([(.465,z[0]),(1.735,z[0])],'#6c422a',3)
for leg in route['legs']:
    poly([p[1:3] for p in leg['track']], '#b83e25' if leg['name'] in ['indoor','down','west'] else '#17646a',4,'7 5' if leg['name'] in ['desk','up','east'] else '')
for a,b,n in [(1.9,1.33,1),(1.1,5.1,2),(1.1,6.08,3),(*s['fishing'],4)]:
    dot(a,b,14,'#203b32');text(x(a)-5,y(b)+6,str(n),16,'#fff',700)
for a,b,label in [(-.25,-3.28,'池塘  /  不可进入'),(2.42,-1.77,'预留钓位'),(2.37,1.48,'窗前书桌'),(2.41,3.45,'室内'),(3.78,6.21,'环屋小径'),(-4.37,2.9,'桤木'),(6.22,-.14,'')]:
    text(x(a),y(b),label,16)
add('</g>')
dot(*s['seatExit'],6,'#b83e25')
text(1172,124,'实走路线',22,weight=700)
for j,label in enumerate(['1   座椅与起身点','2   内开门','3   三级台阶','4   临水落脚点']):text(1172,170+35*j,label)
for j,(label,color) in enumerate([('去程 · 西侧','#b83e25'),('回程 · 东侧','#17646a'),('可通行地面','#e1e8c9'),('小径','#d9bc89'),('家具','#9a7354'),('树干与林缘','#395e42'),('岩石','#77766a'),('限制区域','#8d9f7b')]):
    add(f'<rect x="1174" y="{336+43*j}" width="24" height="16" fill="{color}"/>')
    text(1213,351+43*j,label,17)
text(1172,739,'开门时可达面积',17)
text(1172,784,f"{read('collision')['area']:.1f} m²",34,weight=700)
text(1172,823,'玩家半径  0.26 m',16)
text(1172,855,'检测间距  0.05 m',16)
text(1172,892,'西北内角为原点',16)
add('<path d="M1174 932v10h124v-10" fill="none" stroke="#203b32" stroke-width="3"/>')
text(1316,945,'2 m')
text(42,989,'浅绿底为玩家中心可达范围。轨迹取自浏览器逐帧记录，门洞处的去程和回程部分重叠。',15)
add('</svg>')
file=out/'plan.svg'
file.write_text(''.join(svg),encoding='utf8')
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    page=browser.new_page(viewport={'width':w,'height':h})
    page.goto(file.resolve().as_uri())
    page.screenshot(path=out/'plan.png')
    browser.close()
