"""排版同一摄影棚实拍。人物与光照全由 Blender 生成，图板不修脸、不缩放。"""
from pathlib import Path
from functools import lru_cache
from PIL import Image, ImageFont, ImageDraw
from surface import KEYS,ROOT

paper='#111b1c'
white='#f5f4ed'
mint='#a7e3c9'

@lru_cache(None)
def font(size,bold=True):
    return ImageFont.truetype('C:/Windows/Fonts/'+('msyhbd' if bold else 'msyh')+'.ttc',size)

def board(mode):
    face=mode=='face'
    c,r=(2,2) if face else (4,1)
    w,h=(864,864) if face else (555,1350)
    W,H=2*18+10*(c-1)+w*c,116+h*r+(r-1)*10+18
    out=Image.new('RGB',(W,H),paper)
    d=ImageDraw.Draw(out)
    title='陈彦然    /    正面肖像' if face else '陈彦然    /    全身比例'
    detail='D7 窗光     ·     335 mm 正交取景' if face else '185 cm     ·     赤足至头顶，不含发丝'
    d.text((36,54),title,font=font(40),anchor='lm',fill=white)
    d.text((W-35,56),detail,font=font(26,False),anchor='rm',fill=mint)
    for i,key in enumerate(KEYS):
        im=Image.open(ROOT / 'renders' / (key+'-'+mode+'.jpg'))
        assert im.size==(w,h)
        x,y=18+(w+10)*(i%c),116+(h+10)*(i//c)
        out.paste(im,(x,y))
        d.rounded_rectangle((x+21,y+20,x+149,y+78),radius=6,fill=paper)
        d.text((x+85,y+46),key,font=font(30),anchor='mm',fill=white if key[:2]=='K0' else mint)
    out.save(ROOT/'boards'/('01-Face.jpg' if face else '02-Body.jpg'),quality=97,subsampling=0)

if __name__=='__main__':
    for shot in ['face','body']:board(shot)
