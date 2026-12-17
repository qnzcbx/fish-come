"""两版使用相同镜头、日照和风动时刻。"""
import os,sys
base='base' in sys.argv
prefix='before' if base else 'after'
os.environ['B_OUT']='artifacts/01-B-R1/'+prefix
from b_common import p,url,go,pose,shot,save,finish
views={
 'bounds':[.5,1.18,6.87,4.65,.62,8.54,74],
 'east':[7.38,1.23,1.03,6.71,.62,6.72,63],
 'west':[-2.17,1.22,5.63,-6.12,1.1,2.26,65],
 'steps':[1.1,1.5,5.84,2.45,.71,9.53,73],
 'trail':[-2.21,1.16,6.53,-1.28,.34,1.08,66],
 'light':[7.87,1.12,3.14,9.81,.69,1.54,57],
 'close':[-4.42,.67,1.72,-5.71,.23,.56,55],
 'shore':[2.02,1.12,-1.87,2,-.59,-8,51],
 'return':[2.02,1.12,-1.87,2.17,1.44,1.2,79],
 'house':[-3.48,1.29,6.82,1.4,1.35,5.02,67],
 'top':[2.27,22,13,2.2,-.1,2.87,57],
 'back':[3.6,2.15,12,2.8,1.5,4,46],
 'night':[.5,1.18,6.87,4.65,.62,8.54,74],
 'moon':[-3.48,1.29,6.82,1.4,1.35,5.02,67],
}
def pin(route):
    r=route.fetch()
    route.fulfill(response=r,body=r.text().replace('exterior.time.value = t * 1e-3;', 'exterior.time.value = 2.43;').replace('exterior.fall.update(dt,','exterior.fall.update(0,'))
p.route('**/src/core.ts*',pin)
log={'gpu':go(os.getenv('B_BASE','http://127.0.0.1:5294/') if base else url),'views':views,'frames':{}}
try:
    shot('window')
    p.keyboard.press('f')
    for name,v in views.items():
        if name=='night':p.keyboard.press('n')
        pose(v)
        shot(name)
        log['frames'][name]=p.evaluate('cabin.metrics()')
    p.evaluate('cabin.view(0,true)')
    shot('lamp')
finally:
    save('views',log)
    finish()
