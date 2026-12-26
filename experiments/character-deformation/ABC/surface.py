"""网页、交换文件与 Blender 读取同一套外观数据。坐标为米，Y 轴向上。"""
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent
MASK = ROOT.parent / 'K2/k0/hair.png'
KEYS = [b+'-'+h for b in ('K0','K2') for h in 'AC']
HAIR = {'Hair', 'Strands', 'Cap'}
DETAILS = {'Brow', 'Lash', 'Iris'}

def linear(rgb):
    c = np.clip(np.asarray(rgb, dtype=np.float32), 0, 1)
    return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)

def parts(key):
    assert key in KEYS
    name = ROOT/'data'
    geom = np.load(name/(key+'.npz'))
    skin = np.load(name/('skin-'+key+'.npz'))
    hair = np.load(name/('hair-'+key[-1]+'.npz'))
    out = {}
    def push(k,v,f,c,uv=None,side=None):
        xyz = np.asarray(v,dtype='f')
        tri = np.asarray(f,dtype='i')
        rgb = np.asarray(c,dtype='f')
        assert xyz.shape == rgb.shape and xyz.shape[1] == tri.shape[1] == 3
        assert np.isfinite(xyz).all() and np.isfinite(rgb).all()
        assert tri.min() >= 0 and tri.max() < len(xyz)
        out[k] = dict(v=xyz,f=tri,rgb=np.clip(rgb,0,1),uv=uv,side=side)
    # 眼窝、鼻翼和口角的遮挡由体表本身测得，单独保留眼球、牙齿原有色彩。
    rgb=skin['Body_rgb'].copy()
    ids=np.unique(geom['skin_f'])
    ao=np.load(name/'occlusion.npz')[key][ids,None]
    x,y,z=geom["v"][ids].T
    # 颈部比额头偏暖，耳轮保留更强的透红感。色调在下颌后逐渐变化。
    bodyMix=np.clip((1.658-y)/.062,0.,1.)[:,None]
    earMix=np.clip((np.abs(x)-.070)/.011,0,1)*np.exp(-((y-1.711)/.048)**4)
    rgb[ids]*=(np.array([.941,.856,.802])-bodyMix*np.array([.033,.039,.045]))
    rgb[ids]*=np.exp(-ao*np.array([.65,.86,.92]))
    rgb[ids]*=1.-earMix[:,None]*np.array([.07,.17,.2])
    # 左右相同的浅层暖色差，随几何坐标变化。
    tone=np.sin(x*451+y*318+np.sin(z*587))*np.sin(y*674-z*73+np.cos(x*325))
    rgb[ids]*=1.+tone[:,None]*np.array([.008,.014,.016])
    push('Body',geom['v'],geom['f'],rgb,side=skin['Body_side'])
    push('Shorts',geom['shorts'],geom['shorts_f'],geom['shorts_rgb'])
    for k in ('Iris','Brow','Lash','Cap','Hair','Strands'):
        data = hair if k in HAIR else skin
        if k+'_v' not in data:
            assert k=='Cap'
            continue
        v=data[k+'_v'].copy()
        if k in HAIR and key.startswith('K2'):
            v[:,2]+=.0325
        push(k,v,data[k+'_f'],data[k+'_rgb'],data.get(k+'_uv'))
    assert out['Hair']['uv'] is not None
    assert len(out['Body']['side']) == len(out['Body']['f'])
    return out
