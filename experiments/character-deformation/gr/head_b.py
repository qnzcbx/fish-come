"""Head-B 局部修形。每个键从同一睑缘展开，闭合不叠加平视修正。"""
import numpy as np
from experiment import shapes,a,ga,smooth as s
# 完成两轮盲变量对照后确定的静息参数。
def eyelids(current,pt,blink,t):
    x0,y0,z0=pt.T;x0=abs(x0)
    x,y,z=a.T;x=abs(x)
    var=shapes(a)
    span=s(15,24,x)*s(52,43,x)*s(71,90,z)
    correction=.67*var['Width']+.78*var['Tilt']
    correction+=(1-t)*(.46*var['Height']+.72*var['Curve']+.72*var['Cover'])
    # 掀开眼皮时褶皱在鼻侧逐渐隐入眦部。中段留出睑板厚度。
    fold=ga(y,1738.97-.021*(x-33)**2,2.65)*span
    d=(.69+.63*ga(x,23,6)+.33*ga(x,45,7))*fold
    correction[:,1]-=(1-t)*d
    ridge=ga(y0,1743.12-.02*(x0-31)**2,1.26)*s(81,93,z0)
    correction[:,2]+=(1-t)*(.53*ridge*(ga(x,22,6)+ga(x,46,6))-.13*fold)
    # 内眦上缘略向鼻侧覆盖。泪阜有圆润厚度，外眦组织包住眼球外缘。
    nose=ga(x,20.4,4.2)*ga(y,1732.46,3.38)*s(79,91,z)
    correction[:,2]+=.69*nose+.34*ga(x,20.1,2.05)*ga(y,1730,1.6)*s(81,90,z)
    correction[:,0]-=.39*np.sign(a[:,0])*nose
    correction[:,1]-=.35*nose
    correction[:,2]+=.72*ga(x,46.42,3.71)*ga(y,1733,3.62)*s(72,87,z)
    # 睑缘、卧蚕和面颊是三个连续但不共用遮罩的体积。
    path=1727.03+.019*(x-33.15)**2
    lower=ga(x,33,13)*s(17,23,x)*s(48,40,x)*s(72,91,z)
    correction[:,2]+=lower*(.18*ga(y,path-.54,.91)+.34*ga(y,path-3.7,2.4)-.08*ga(y,path-7.6,2.24))
    correction[:,1]+=lower*.11*ga(y,path-1.4,1.8)
    # 眼皮中途沿弯曲表面向前滑出，起点和终点维持各自的接触。
    correction[:,2]+=.29*4*t*(1-t)*s(1.7,6,-blink[:,1])*span
    # 睑板中段保持舒展，向两边自然回收。
    correction[:,1]+=(1-t)*(.31*ga(x,39.55,4.4)+.17*ga(x,26.3,4.1))*ga(y,1735.1,3.24)*s(79,88,z)
    correction[:,1]-=(1-t)*.48*ga(x,21,3.5)*ga(y,1735,2.98)*s(77,90,z)
    # 眼褶外端向睫毛倾斜收住，减轻水平直线。闭眼时将睑缘接触区还原到 A 的间隙。
    arch=.43*ga(x,22,5.9)+2.03*s(36,48,x)*s(56,49,x)+.32*ga(x,39,5.3)
    correction[:,1]-=arch*ga(y,1739.7,4.7)*s(75,92,z)*s(13,21,x)*(1-t)
    contact=ga(y,1731.45,7)*s(14,23,x)*s(49,40,x)*s(68,89,z)
    correction[:,1]+=t*.145*s(1.,5.,-blink[:,1])*contact
    correction[:,1]-=t*.12*lower*ga(y,path-1.4,1.8)
    correction[:,2]-=t*lower*(.18*ga(y,path-.54,.91)+.34*ga(y,path-3.7,2.4))
    return current+correction

def skin(base,pt,rest):
    x0,y0,z0=pt.T;x0=abs(x0)
    x,y,z=rest.T;x=abs(x)
    def blend(color,f):
        base[:]+=(color-base)*np.clip(f,0,1)[:,None]
    m=s(65,90,z)
    # 眼角的光照过渡来自真实折面，睑缘按泪阜和睑板位置留少量血色。
    tear=ga(x,19.9,2.54)*ga(y,1729.98,1.68)*s(76,90,z)
    blend([.36,.094,.073],tear*.77)
    blend([.74,.35,.293],.44*ga(x,21.3,1.4)*ga(y,1730.21,.59)*m)
    blend([.234,.091,.06],.64*ga(x,46.83,5.13)*ga(y,1731.18,3.03)*s(72,85,z))
    line=1727.1+.019*(x-33.15)**2
    inner=ga(y,line-.36,.58)*ga(x,32,14)*m
    blend([.782,.463,.383],inner*.57)
    blend([.449,.189,.151],.53*ga(y,line-1.44,.86)*ga(x,34,12.45)*m)
    blend([.72,.396,.295],.25*ga(y,line-4.3,1.88)*ga(x,33,12)*m)
    # 两端黏膜在眼球显露区域延续眼白的暖灰色，眼裂外侧渐暗。
    lim=ga(y,1731+.038*(x-33),2.44)*s(79,89,z)
    blend([.142,.048,.033],lim*(.67*ga(x,20,2.4)+.81*ga(x,46.12,3.87)))
    blend([.391,.219,.184],lim*(.58*ga(x,22.21,1.26)+.49*ga(x,44.2,1.57)))
    blend([.146,.04,.029],.69*ga(y0,1742.41-.018*(x0-31)**2,.94)*ga(x,34,15)*m)
    blend([.157,.045,.03],ga(y0,1738.16-.019*(x0-32)**2,.92)*ga(x,31,15)*m*.73)
    blend([.244,.105,.082],ga(y0,1727.5+.015*(x0-32)**2,.71)*ga(x,31,13)*m*.45)
    blend([.532,.245,.17],ga(y,1689,5.5)*ga(x,15,5)*m*.41)
    blend([.511,.248,.192],ga(y,1675,4.5)*ga(x,1,1.82)*m*.29)
    blend([.78,.422,.32],ga(y,1673,5.1)*ga(x,4,2.3)*m*.27)
    blend([.449,.137,.107],ga(y,1664,3.8)*ga(x,4.7,10)*m*.29)
    blend([.41,.167,.13],ga(y,1660,2.98)*ga(x,22.8,3.6)*m*.52)
    ear=s(67,81,x)*ga(z,-18,31)
    blend([.455,.223,.157],ga(y,1711,15)*ga(z,-17,11)*ear*.58)
    blend([.753,.405,.33],ga(y,1690,9.7)*ear*.49)
    # 保存分区粗糙度，水线跟着下睑的原有拓扑移动。
    wet=np.clip(.75*inner+.92*tear,0.,1.)
    lip=ga(y,1661.3,7.5)*ga(x,1,21)*m
    rough=.567-.106*lip-.264*wet-.078*ga(x,2,8)*ga(y,1717,28)*m
    rough+=.047*ga(y,1718,18)*ga(x,45,17)*m-.065*ear
    return rough

def details(w):
    X,y,z=w.T;x=abs(X);m=s(70,94,z)
    # 在已经核对的侧面轮廓上只增加局部起伏，保留鼻尖前突和颏点。
    dz=.42*ga(x,6,8)*ga(y,1741,10)+.45*ga(x,5.5,4)*ga(y,1696,6)
    dz+=.62*ga(x,14,5)*ga(y,1691,3.7)-.39*ga(x,17.8,3)*ga(y,1694,6.7)
    dz+=ga(y,1675,7.5)*(.31*ga(x,4,2.5)-.13*ga(x,0,2.17))
    dz+=.45*ga(x,6,5)*ga(y,1666,4.6)+.54*ga(x,3.5,12)*ga(y,1655.7,3.2)-.3*ga(x,22,4)*ga(y,1661,3)
    dy=.62*ga(x,6.1,4.8)*ga(y,1666.35,3.9)-.46*ga(x,3,14)*ga(y,1654.8,3.7)
    dy+=.38*ga(x,21,4.73)*ga(y,1661,4.4)
    side=s(-17,48,z)*s(83,56,z)
    dx=.76*ga(x,21,11)*ga(y,1637,9)*m+.82*ga(x,49,14)*ga(y,1674,23)*side
    dx+=s(66,78,x)*ga(z,-19,24)*(.7*ga(y,1733,6)-.42*ga(y,1711,11)+.58*ga(y,1682,6))
    return w+np.stack([dx*np.sign(X),dy*m,dz*m],axis=-1)
