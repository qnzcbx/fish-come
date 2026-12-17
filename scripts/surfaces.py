"""Deterministic tileable material maps. Run at repo root."""
from pathlib import Path
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
from scipy.spatial import cKDTree
from PIL import Image,ImageDraw
out=Path('public/surfaces')
out.mkdir(exist_ok=True,parents=True)
rng=np.random.default_rng(179)
def grid(w,h):
 global x,y
 y,x=np.mgrid[:h,:w].astype('f')
 x/=w
 y/=h
def noise(a,b=None,X=None,Y=None):
 b=b or a
 return map_coordinates(rng.standard_normal((b,a),dtype='f'),[(y if Y is None else Y)*b,(x if X is None else X)*a],mode='grid-wrap',order=1 if b>600 else 3)
def save(name,v):
 Image.fromarray(np.uint8(np.clip(v,0,255))).save(out/(name+'.jpg'),quality=94,subsampling=0)
grid(2048,1024)
grain=y+noise(3,5)*.009+noise(8,12)*.002+noise(31,35)*.00065+noise(175,129)*.00039
knot=0
for i,j in rng.random((21,2)):
 dx=((x-i+.5)%1-.5)*1.36
 dy=(y-j+.5)%1-.5
 d=(dx*dx+dy*dy)**.5/rng.uniform(.6,1.6)
 grain-=dy*np.exp(-d*40)*.93
 knot+=np.exp(-d*105)*(38+34*np.sin(450*d+noise(60)*.2))+44*np.exp(-d*240)
g=lambda a,b:noise(a,b,Y=grain)
fiber=g(22,540)*8+g(70,1024)*9+g(195,800)*6+g(14,225)*7+noise(1800,900)*7
pore=np.maximum(0,g(245,1024)-1.08)*46
ring=g(3,99)
old=noise(10,6)*6+noise(50,22)*4+noise(320,164)*5+noise(140,75)*5
scratch=Image.new('L',(2048,1024))
pen=ImageDraw.Draw(scratch)
for i in range(2300):
 a,b=rng.integers([2048,1024])
 pen.line((a,b,a+rng.exponential(11),b+rng.normal()*3),fill=int(rng.uniform(4,67)))
wear=np.array(scratch)
v=old+g(5,23)*9+fiber-pore-knot+ring*8-np.maximum(0,ring-1)*21+wear
save('oak',np.stack([177+v,114+v*.88,67+v*.7],2))
save('relief',152+fiber*1.25+old*.8-pore*1.7+ring*7-wear-knot*.48)
grid(768,768)
f=noise(768)*10+noise(130)*7+noise(32)*8+noise(8)*10+noise(2)*9
save('fleck',189+f)
save('weft',174+f+30*np.cos(2*np.pi*x*138+noise(29)*.6)+24*np.sin(2*np.pi*y*149+noise(38)*.4))
a,b=cKDTree(rng.random((1300,2)),boxsize=1).query(np.stack([(x+.0013*noise(129)+.002*noise(34))%1,(y+.0012*noise(120))%1],-1),k=2)
crack=np.exp(-(a[:,:,1]-a[:,:,0])*490)
save('glaze',np.stack([232+f*.44-41*crack,233+f*.5-76*crack,221+f*.46-90*crack],2))
save('bark',133+noise(129,6)*25+noise(308,20)*16+noise(46,5)*23+f)
grid(512,512)
save('ripple',128+noise(95,28)*19+noise(30,8)*26+noise(240,54)*11+noise(13,6)*14)

