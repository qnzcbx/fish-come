"""在同一头高上测量双侧剪影。参考仅转成相对比例，不对人像采样贴图。"""
from pathlib import Path
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d
from PIL import Image
from source import root,src,out,p,faces
def edges(v):
    f=faces[(v[faces,1]>1590).all(1)]
    return np.column_stack([f.ravel(),np.roll(f,-1,axis=1).ravel()])
def outline(v,ys,axis=2,xlim=1000,flip=1):
    a,b=v[edges(v)].transpose(1,0,2)
    values=[]
    for y in ys:
        use=(a[:,1]<y)!=(b[:,1]<y)
        q=a[use];d=b[use]-q
        hit=q+d*((y-q[:,1])/d[:,1])[:,None]
        mask=(abs(hit[:,0])<xlim) if axis==2 else (hit[:,2]>xlim)
        values.append(np.max(hit[mask,axis]*flip,initial=-1000))
    return np.array(values)
def reference():
    path=next(root.parents[1].glob('tasks/assets/character/40b*.jpeg'))
    img=np.asarray(Image.open(path),dtype=float)
    L=img[:832,1664:];R=img[832:,832:1664][:,::-1];F=img[:832,:832]
    # 眼线与无发颅顶对齐，镜像后的右视图独立标注。角膜前缘作为水平锚点。
    data=[]
    for frame,top,eye,cornea,chin in [(L,114,354,256,588),(R,116,357,255,592)]:
        contour=np.where((np.abs(frame[:,:,0]-frame[:,:,2])>10)|(frame[:,:,1]<199))
        first=np.full(832,832);last=np.zeros(832)
        np.minimum.at(first,contour[0],contour[1]);np.maximum.at(last,contour[0],contour[1])
        data.append((top,eye,cornea,chin,first,last))
    return data
def report(v):
    ref=reference()
    # 单位是头高百分比，正数表示在眼球前缘前方。
    levels=[('额头',245),('眉弓',309),('鼻根',351),('鼻梁上',380),('鼻梁下',411),('鼻尖',436),('鼻下点',463),('上唇峰',487),('唇缝',502),('下唇峰',516),('颏唇沟',539),('颏点',561)]
    data={}
    for name,row in levels:
        vals=[100*(co-first[eye+row-354])/(chin-top) for top,eye,co,chin,first,last in ref]
        for pts,c,h in [(p,95.21,1733),(v,94.78,1732.4)]:
            bottom=pts[(pts[:,2]>86)&(pts[:,1]>1590),1].min()
            height=pts[:,1].max()-bottom
            y=h+(354-row)*height/475
            vals.append((outline(pts,[y],xlim=28)[0]-c)*100/height)
        data[name]=np.array(vals).round(2).tolist()
    print('鼻唇侧影',data)
    (out/'profile.json').write_text(__import__('json').dumps(data,ensure_ascii=False,indent=1),'utf8')
def fit(v):
    # 多视图共同的骨性锚点。平滑覆盖鼻额过渡和颏唇沟，不追逐每个像素。
    X,y,z=v.T;x=abs(X)
    control=np.array([[1590,0],[1612,0],[1627,-1.5],[1635,-.55],[1642,2.5],[1647,3.3],[1654,4.45],
        [1660,4.96],[1666,7.42],[1673,6.94],[1679,7.1],[1684,8.8],[1691,9.75],[1696,9.03],
        [1703,7.17],[1714,6.1],[1725,6.3],[1734,8.94],[1742,8.85],[1753,6.32],[1768,5.95],
        [1782,5.36],[1803,5.05],[1824,4.7],[1842,4.06],[1850,2.6]])
    def fade(a,b,t):
        q=np.clip((t-a)/(b-a),0,1);return q*q*(3-2*q)
    shift=PchipInterpolator(*control.T)(np.clip(y,1590,1850))
    width=16+17*fade(1718,1680,y)+45*fade(1736,1774,y)
    mid=np.exp(-(x/width)**2)*fade(55,101,z)
    back=fade(-26,-83,z)*fade(1635,1739,y)*(1-.5*fade(1810,1850,y))
    top=fade(1817,1848,y)
    z+=shift*(mid*(1-top)+top)+back*(10.3-7*fade(1795,1846,y))
    # 两侧鼻翼保留弧度，鼻孔与鼻尖下沿过渡。避免整片中面部前移。
    z-=2.2*np.exp(-((x-17)/8)**2-((y-1693)/10)**2)*fade(76,106,z)
    z+=.81*fade(89,107,z)*np.exp(-((y-1653)/4.8)**2-(x/20)**2)
    # 调整颏下三角，不改变颈根或脊柱关节。
    v[:,1]+=8.1*np.exp(-((y-1607)/19)**2-((z-63)/26)**2)*np.exp(-(x/38)**2)*fade(1580,1604,y)
    v[:,2]-=4.8*np.exp(-((y-1606)/17)**2-((z-47)/14)**2)*np.exp(-(x/30)**2)*fade(1580,1604,y)
    return v
