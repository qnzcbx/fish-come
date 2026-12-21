"""头颈局部形态、接触修正与独立眉睫的生成。不改变身体的顶点顺序。"""
from source import *
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
import math
def s(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)
def ga(x,c,w):return np.exp(-((x-c)/w)**2)
def scale(v,a):return v*a[:,None]
def unit(v):return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-8)
def warp(v):
    X,y,z=v.T;x=abs(X)
    # 缩短下庭，保留颏隆凸。填颞部、延展后枕并减弱过高的鼻梁和唇前突。
    jaw=ga(y,1640,40)*s(-43,45,z)
    malar=ga(y,1700,34)*ga(z,66,46)
    dx=x*(.018*ga(y,1780,52)-.083*jaw+.002*malar-.052*ga(y,1671,28)*s(35,86,z))
    dx-=2.45*s(67,84,x)*ga(y,1715,44)
    dy=6.1*ga(y,1612,32)*s(-39,60,z)
    dy+=1.2*ga(y,1674,14)*s(70,104,z)
    dy-=1.95*ga(y,1716,35)*s(62,83,x)
    dy-=.8*ga(y,1734,14)*ga(x,31,25)*s(67,86,z)
    dz=-6.1*jaw*ga(x,0,46)-3.3*ga(y,1656,28)*ga(x,0,32)*s(66,101,z)
    dz+=2.7*malar*ga(x,43,22)+2.7*ga(y,1764,37)*ga(x,53,23)*ga(z,73,28)
    dz-=5.9*ga(y,1770,61)*s(-44,-92,z)
    dz-=4.6*ga(y,1736,28)*ga(x,0,13)*s(80,106,z)
    dz-=6.4*ga(y,1699,22)*ga(x,0,17)*s(77,117,z)
    dz-=2.3*ga(y,1706,37)*ga(x,0,28)*s(71,97,z)
    dz-=2.8*ga(y,1688,11)*ga(x,12,9)*s(72,100,z)
    dy-=1.3*ga(y,1699,12)*ga(x,0,15)*s(101,121,z)
    # 鼻翼略收，唇缘的上下面同时变化，保留口腔内壁。
    dx-=1.15*ga(x,14,8)*ga(y,1695,15)*s(90,105,z)
    lip=ga(y,1661,16)*ga(x,0,28)*s(68,100,z)
    dx+=.042*x*lip
    dy-=.194*(y-1660)*lip
    dz-=2.0*ga(y,1668,9)*ga(x,0,22)*s(86,104,z)
    dy+=.68*ga(x,22,8)*ga(y,1661,11)*s(70,94,z)
    orbit=ga(x,32,23)*ga(y,1734,16)*s(54,86,z)
    dx+=.074*(x-30)*orbit
    # 与 40b 的瞳距对应，同时平移内外眼角和眼窝，不拉动鼻梁中线。
    dx+=2.05*s(9,17,x)*s(60,48,x)*ga(y,1732,23)*s(54,75,z)
    dy+=.82*ga(x,44,10)*ga(y,1734,11)*s(62,85,z)
    dy+=.34*ga(x,33,16)*ga(y,1727,4)*s(63,87,z)
    dz+=1.35*ga(y,1724,5)*orbit-.96*ga(y,1733,13)*orbit
    dz+=1.2*ga(y,1748,10)*ga(x,25,24)*s(60,92,z)
    dy-=1.25*ga(y,1745,8)*ga(x,25,24)*s(73,86,z)
    return v+scale(np.column_stack([dx*np.sign(X),dy,dz]),s(1570,1612,y)*s(1850,1827,y))

# 在原球面内保留角膜的空间。眼睑外沿沿曲面滑动，内眦和睑板内层不要顶出。
blink=both('eyeBlink')
def lids(w,weight):
    # 内眦皮肤和泪阜只随动少许，防止整片眼角被原生闭眼形态拉入眼窝。
    x=abs(p[:,0])
    hinge=(.15+.85*s(16.2,22.25,x))*(1-.62*s(41,46,x))
    a=w+scale(blink*[.23,.967,.68],hinge*weight)
    X,y,z=a.T
    u,v,h=p.T;u=abs(u)
    # 平视时打开下睑中段，保留内外眦，并把上睑褶皱收回睑缘附近。
    span=s(16,27,u)*s(47,33,u)*s(70,88,h)
    # 眨眼权重在虹膜外缘陡降，不能挪作静息下睑的遮罩。
    # 沿睑缘的高度平滑过渡到外眦，独立保留下方的眼轮匝肌起伏。
    inner=s(-.05,.54,blink[:,1])*ga(v,1728,5.25)
    outer=s(1734,1730,v)*ga(v,1728.75,5.65)
    lower=inner+(outer-inner)*s(30,34,u)
    upper=s(1.6,6.6,-blink[:,1])*ga(v,1738.8,3.4)
    fold=ga(v,1743.2-.018*(u-31)**2,2.48)
    lower_span=s(16,27,u)*s(46.1,32.6,u)*s(70,88,h)
    y+=(span*(.29*upper-.92*fold)-1.57*lower*lower_span)*(1-weight)
    y-=.55*span*weight
    y+=(.656*span+.345*ga(u,22.5,2.45))*weight*s(1.1,5,-blink[:,1])
    y-=weight*.81*ga(u,19.2,2.72)*ga(v,1731,5)*s(82,90,h)
    # 眨眼后睑板舒展，摊平深陷的褶皱，保持睑缘的弧线。
    z+=weight*span*ga(v,1743.5,1.34)*s(3.9,6.7,-blink[:,1])*.97
    z+=weight*span*ga(v,1741.78,1.76)*.4
    # 上睑褶在外露面上收窄，睑弧外侧的走向连续。
    y-=.45*s(4.0,7.8,-blink[:,1])*fold*span*(1-weight)
    z+=span*(.26*ga(v,1725,1.7)-.16*ga(v,1722,1.72))
    r=np.hypot(abs(X)-33.45,y-1732.94)
    g=ga(y,1733,10)*s(18,10,r)*s(86,93,p[:,2])
    z+=hinge*g*(1.45*weight*(1-weight)+.62*weight)
    # 睁眼时眼褶贴近上缘，闭眼时外眼角与眼尾平缓衔接。
    y-=.88*(1-weight)*ga(y,1740.18-.015*(u-31)**2,2.64)*s(16,25,u)*s(47,38,u)*s(72,91,h)
    y-=1.33*weight*ga(u,44,2.96)*ga(y,1732,5.4)*s(84.8,89,h)
    return a
import contours as side_profile
w=side_profile.fit(warp(p))
# 内唇根据原始张颌权重判断上下侧，只修正内缘的相互挤入。
X0,Y0,Z0=p.T
inside=s(93,105,Z0)*s(114,109,Z0)*ga(Y0,1660,5.6)*s(32,18,abs(X0))
w[:,1]+=.184*inside*(1-2*s(3,19,-delta('jawOpen')[:,1]))
from head_b import eyelids,skin as finish_skin,details
w=details(w)
rest=eyelids(lids(w,.081),p,blink,0.)
closed=eyelids(lids(w,1.),p,blink,1.)
moves={'Fit':rest-p,'Blink':closed-rest,'Bend':eyelids(lids(w,.5405),p,blink,.5)-.5*(closed+rest)}
moves['Up']=both('eyeLookUp')*[.22,.42,.26]
moves['Down']=both('eyeLookDown')*[.22,.52,.25]
moves['Smile']=both('mouthSmile')*.31+both('cheekSquint')*.16
moves['Focus']=both('browDown')*.29+both('eyeSquint')*.21
moves['Lift']=both('browOuterUp')*.17+delta('browInnerUp')*.19
moves['Ease']=both('cheekSquint')*.17
for k in moves:
    moves[k]*=s(1570,1610,p[:,1])[:,None]
# 眉头以短直毛向上展开，眉腹平缓抬高，眉峰靠外，眉尾收尖。
from scipy.interpolate import PchipInterpolator
bx=[8,12,17,23,34,44,49,53,58,62]
line=PchipInterpolator(bx,[1743.4,1744.87,1746.05,1747.05,1748.3,1749.65,1749.88,1749.09,1747.25,1745.1])
width_at=PchipInterpolator(bx,[.1,2.2,3.17,3.18,2.74,2.96,3.17,2.65,1.54,.05])
def brow_line(x):
    a=np.clip(x,8,62)
    return line(a),width_at(a)
def colors():
    raw=np.fromfile(src/'G1.skin.bin','<f4').reshape(-1,4)
    X,y,z=p.T;x=abs(X)
    m=s(1510,1622,y)
    q=raw[:,:3].astype(float)
    tone=np.array([.71,.461,.367])
    # 以 G1 的校色为起点保留部分细节，重画眼周、耳周和唇部的低频血色。
    base=tone+.31*(q-[.64,.377,.304])
    base+=.002*np.random.default_rng(175).normal(size=(len(x),1))
    def mix(c,f):
        nonlocal base
        base+=scale(c-base,np.clip(f,0,1))
    front=s(46,83,z)
    mix([.63,.335,.279],ga(x,43,21)*ga(y,1704,19)*front*.55)
    mix([.63,.32,.265],(ga(x,12,8)*ga(y,1690,11)*front*.58+s(61,81,x)*ga(y,1710,38)*.75))
    mix([.45,.208,.153],ga(x,31,21)*ga(y,1733,11)*front*.83)
    mix([.31,.13,.107],ga(y,1728,2.)*ga(x,32,16)*front*.43)
    mix([.39,.148,.121],ga(x,31,17)*ga(y,1739.5,1.35)*front*.56)
    # 暖色鼻翼和鼻孔内壁。唇部以唇缝与弓峰为局部基准。
    nostril=ga(y,1689,4.9)*ga(x,9.6,4.7)*s(120,111,z)*s(98,105,z)
    mix([.059,.018,.011],np.minimum(1,nostril*1.65))
    lip=(y-1660.1-.84*ga(x,7,5)+.44*ga(x,0,2))
    lr=np.sqrt((x/26.)**2+(lip/np.maximum(3,9.4+.9*ga(x,8,4)-.121*x))**2)
    mix([.495,.201,.156],s(1.28,.76,lr)*s(84,104,z))
    mix([.626,.267,.213],s(1.27,.82,lr)*s(1662,1655,y)*s(88,106,z))
    mix([.174,.049,.039],ga(y,1660,1.54)*ga(x,0,24)*s(85,101,z))
    mix([.10,.027,.022],s(104,96,z)*s(79,94,z)*ga(y,1662,12)*ga(x,0,22))
    mix([.16,.066,.047],ga(x,31,17)*ga(y,1733,6)*s(98,88,z)*s(70,80,z)*.4)
    # 以现有睫毛根的排列作为边界，给上睑留一条深色边和自然的睑褶。
    roots=points(4).reshape(-1,22,3)[:,:2].mean(1)
    up=roots[:,1]>1731.95
    for upper in [True,False]:
        r=roots[up==upper].copy()
        r[:,1]+=1.53 if upper else 1.12
        near=cKDTree(r).query(p)[0]
        mix([.048,.019,.015] if upper else [.375,.16,.13],ga(near,0,1.22 if upper else 1.08)*(.97 if upper else .65))
    fold=ga(x,32,15)*ga(y,1743.23-.016*(x-31)**2,1.24)*front
    mix([.265,.103,.078],.66*fold)
    mix([.258,.102,.064],.7*ga(x,13,5.5)*ga(y,1731,4.6)*front)
    mix([.52,.272,.197],.52*ga(x,14,5)*ga(y,1707,14)*front)
    mix([.30,.132,.085],.49*ga(y,1685.3,3.2)*ga(x,4,9)*s(94,110,z))
    mix([.46,.225,.174],ga(y,1647,3.4)*ga(x,0,17)*front*.32)
    mix([.5,.22,.164],.3*ga(y,1723,3.1)*ga(x,35,12)*front)
    # 内眦黏膜与泪线、下睑外缘和睑板下方的浅沟。
    lower=1727.85+.014*(x-31)**2+.04*(x-31)
    lid=s(14,21,x)*s(48,41,x)*front
    mix([.39,.103,.093],.69*ga(y,lower,.97)*lid)
    mix([.74,.37,.325],.85*ga(y,lower-.78,.46)*lid)
    mix([.36,.137,.095],ga(y,lower-5.55,1.17)*lid*.26)
    mix([.34,.103,.087],ga(x,17,4.1)*ga(y,1730,1.82)*front*.82)
    mix([.31,.134,.10],ga(x,44.9,4)*ga(y,1732,3.1)*front*.78)
    mix([.088,.027,.018],.9*ga(y,1738.62-.033*(x-32)**2,1.0)*lid)
    mix([.122,.037,.028],.88*ga(y,1742.7-.022*(x-31)**2,.89)*lid)
    mix([.142,.043,.037],.85*ga(y,1660,1.2)*ga(x,0,35)*s(80,106,z))
    # 凹处的局部遮挡由曲面法线与邻域均值估计，避免在鼻翼画固定黑点。
    from scipy.sparse import coo_matrix,diags
    a=faces.ravel();b0=np.roll(faces,-1,axis=1).ravel()
    L=coo_matrix((np.ones(len(a)),(a,b0)),shape=(len(p),len(p))).tocsr()
    L=diags(1/np.maximum(1,np.asarray(L.sum(1)).ravel()))@L
    avg=rest.copy()
    for _ in range(10):avg=L@avg
    meshN=unit(np.cross(rest[faces[:,1]]-rest[faces[:,0]],rest[faces[:,2]]-rest[faces[:,0]]))
    n=unit(np.stack([np.bincount(a,np.repeat(c,3),minlength=len(p)) for c in meshN.T],1))
    cavity=np.sum(n*(avg-rest),1)
    base*=1-((.048+.12*front*ga(x,9,12)*ga(y,1689,10))*s(.04,.61,cavity))[:,None]
    mix([.36,.141,.093],.38*ga(x,11,5)*ga(y,1686.7,3.2)*s(99,111,z))
    mix([.73,.315,.255],.43*ga(x,1,21)*ga(y,1654,3.5)*s(94,110,z))
    u,v,h=rest.T;u=abs(u)
    center,spread=brow_line(u)
    hair=s(8,20,u)*s(62,50,u)*s(46,70,h)
    mix([.174,.071,.038],.85*ga(v,center-.4,spread+.79)*hair)
    mix([.040,.017,.014],.78*ga(v,center-.56,spread*.86)*hair)
    mix([.22,.084,.069],ga(y,1660,1.34)*s(28,19,x)*s(80,106,z)*.94)
    if (out/'occlusion.bin').exists():
        ao=np.fromfile(out/'occlusion.bin','<f4')
        base*=1-np.minimum(.72,ao[:,None]*np.array([.71,.82,.86]))
    mix([.45,.227,.18],.32*ga(y,1725,1.24)*ga(x,34,11)*front)
    mix([.636,.295,.232],.27*ga(y,1655,4.2)*ga(x,0,17)*front)
    mix([.463,.181,.143],ga(y,1666,4.1)*ga(x,0,21)*front*.38)
    mix([.73,.253,.201],ga(y,1654.4,5)*ga(x,0,22)*front*.39)
    mix([.36,.076,.055],ga(x,17,4.1)*ga(y,1730,1.49)*front*.45)
    mix([.25,.096,.071],ga(x,44.2,5.4)*ga(y,1731,3.17)*front*.6)
    mix([.046,.012,.008],ga(y,1742.5-.021*(x-31)**2,.83)*lid*.56)
    mix([.187,.047,.035],ga(y,1727.42+.012*(x-31)**2,.72)*lid*.46)
    mix([.195,.062,.046],.93*ga(x,19.55,2.77)*ga(y,1730.95,1.29)*front)
    mix([.51,.24,.187],.56*ga(x,31,16)*ga(y,1740.17-.024*(x-31)**2,1.66)*front)
    mix([.26,.074,.051],.75*ga(y,1742.12-.022*(x-31)**2,.95)*lid)
    mix([.37,.156,.115],.44*ga(x,31,17)*ga(y,1739.9-.028*(x-32)**2,1.75)*front)
    mix([.58,.31,.242],.48*ga(y,1743.5-.016*(x-31)**2,1.56)*s(6,9,-blink[:,1])*front)
    # 记录展开状态的眼睑肤色。闭眼时不重复叠加张眼状态的眼褶阴影。
    unfold=ga(y,1742.95-.018*(x-31)**2,3.2)*s(12,22,x)*s(49,42,x)*s(71,88,z)
    write("rough.bin",finish_skin(base,p,rest))
    correction=scale([.555,.299,.21]-base,.87*unfold)
    write('lid-tint.bin',correction)
    # 颅顶和耳前减暖。与脸部材质连续，保留真实顶点色和法线。
    zone=s(1768,1835,y)+s(46,77,x)*s(1717,1778,y)+s(0,-80,z)*s(1640,1710,y)
    mix([.377,.32,.291],np.minimum(zone,1)*.36)
    q+=scale(base-q,m)
    return np.column_stack([np.clip(q,.001,1),raw[:,3]])
def write(file,a,dtype='<f4'):
    np.asarray(a,dtype=dtype).tofile(out/file)
def pack(name,v,f,c,shapes=None,uv=None):
    fields={};arrays=[]
    for k,a,typ in [('position',v*.001,'<f4'),('index',f,'<u4'),('color',c,'<f4'),('uv',uv,'<f4')]+[(k,u*.001,'<f4') for k,u in (shapes or {}).items()]:
        if a is None:continue
        ar=np.asarray(a,dtype=typ).ravel()
        fields[k]=len(ar);arrays.append(ar.tobytes())
    (out/(name+'.bin')).write_bytes(b''.join(arrays))
    return fields

caps={}
def eye(sign):
    # 取真实眼球测得的半径量级。角膜向前鼓，环状虹膜分区有放射状色差。
    r=13.32
    angles=np.r_[np.arcsin(np.r_[0,.7,1.6,2.2,2.39,2.50,np.linspace(2.72,5.55,11),5.88,6.07,6.23,6.4,6.64,7.,8.,9.,10.,11.]/r),np.linspace(1.04,np.pi,29)]
    n=164; phi=np.arange(n)*2*math.pi/n
    a,beta=np.meshgrid(angles,phi,indexing='ij')
    dist=r*np.sin(a)
    X=dist*np.cos(beta);Y=dist*np.sin(beta)
    Z=r*np.cos(a)+.55*ga(a,0,.32)
    # 独立湿润角膜前表面。虹膜凹入角膜后的平面，保留原来角膜顶点、虹膜和瞳孔半径。
    cap=np.stack([X,Y,Z],-1)
    recess=11.78-.29*ga(dist,1.2,2.7)+.045*np.sin(43*beta)*ga(dist,4.3,1.27)
    Z+=(recess-Z)*s(.528,.449,a)
    v=np.stack([X,Y,Z],-1).reshape(-1,3)
    noise=np.random.default_rng(43+sign)
    whorl=1+.115*np.sin(28*beta+dist*.63)+.108*np.sin(57*beta+dist*.26)+noise.normal(0,.12,(1,n))
    whorl+=.086*np.cos(dist*3.2+.22*np.sin(19*beta))+noise.normal(0,.061,a.shape)
    iris=(whorl*(.56+.47*ga(dist,4.6,1.05))*(1-.5*ga(dist,5.93,.53)))[...,None]*[.063,.022,.013]
    iris+=ga(dist,2.93,.33)[...,None]*[.028,.012,.005]
    iris+=(np.array([.0027,.0017,.002])-iris)*s(2.54,2.37,dist)[...,None]
    sclera=np.array([.396,.35,.323])*(.7+.3*ga(a,0,.9))[...,None]
    sclera*=1-.09*s(.44,1.05,a)[...,None]
    iris+=(sclera-iris)*s(.466,.5,a)[...,None]
    ix=np.arange(len(v)).reshape(-1,n)
    f=quads(ix[:-1],np.roll(ix[:-1],-1,axis=1),ix[1:],np.roll(ix[1:],-1,axis=1))
    mask=(np.arange(len(f))>=n*2)|(np.arange(len(f))%2==1)
    mask&=(np.arange(len(f))<len(f)-n*2)|(np.arange(len(f))%2==0)
    label='L' if sign>0 else 'R'
    rings=np.count_nonzero(angles<=.529)
    cv=cap[:rings].reshape(-1,3)
    cf=f[mask];cf=cf[cf.max(1)<len(cv)]
    caps['cap'+label]=pack('cap'+label,cv,cf,np.ones_like(cv))
    v+=[33.45*sign,1732.94,80.91]
    return pack('eye'+('L' if sign>0 else 'R'),v,f[mask],iris.reshape(-1,3))
def quads(a,b,c,d):
    return np.stack([a,c,b,b,c,d],-1).reshape(-1,3)
def eyebrows_on_face(xy):
    # 正向射线命中眉弓实际三角面，保留重心坐标。表情时每根毛都随原面变形。
    select=(rest[:,1]>1732)&(rest[:,1]<1765)&(rest[:,2]>43)&(abs(rest[:,0])<72)
    tri=faces[select[faces].all(1)]
    v=rest[tri]
    near=cKDTree(v.mean(1)[:,:2]).query(xy,k=18)[1]
    a,b0,c=v[near].transpose(2,0,1,3)
    def cross(u,v):return u[...,0]*v[...,1]-u[...,1]*v[...,0]
    det=cross(b0-a,c-a)
    det[np.abs(det)<1e-9]=np.nan
    uv=xy[:,None]-a[:,:,:2]
    b1=cross(uv,c-a)/det;c1=cross(b0-a,uv)/det
    coords=np.stack([1-b1-c1,b1,c1],axis=-1)
    z=np.where(np.min(coords,axis=-1)>=-1e-6,(v[near,: ,2]*coords).sum(-1),-np.inf)
    k=np.argmax(z,axis=1);j=np.arange(len(k))
    assert np.isfinite(z[j,k]).all(),int(np.isinf(z[j,k]).sum())
    return tri[near[j,k]],coords[j,k]
def brows():
    rng=np.random.default_rng(152)
    m,n=587,7
    # 通过中心线归一化位置控制眉毛走向，头部竖起、腹部上下交汇、尾部斜向外收。
    x=np.tile(np.linspace(10.1,57.65,m),2)+rng.uniform(-.34,.34,2*m)
    side=np.repeat([1,-1],m)
    blend=s(10,21,x)
    u=rng.uniform(-1.06,1.13,2*m)
    v=u*.62+rng.normal(.12,.26,2*m)
    v+=(1-blend)*.86+.35*blend
    u-=(1-blend)*.4+.126*blend
    l=(.58+5.64*blend)*rng.uniform(.48,1.36,2*m)
    tip=np.minimum(62.05,x+l*(1-.45*s(48,58,x))+rng.normal(.0,.62,2*m))
    t=np.linspace(0,1,n)
    def interp(a,b):return a[:,None]*(1-t)+b[:,None]*t
    X=interp(x,tip)
    middle,spread=brow_line(X)
    Y=middle+spread*interp(u,v)+rng.uniform(.02,.46,len(x))[:,None]*np.sin(t*np.pi)
    Y+=rng.normal(.0,.29,(len(x),1))
    # 每一根为双面锥形带，在皮面上略微拱起。控制根部接触和尖端透明感。
    width=(.34+.66*s(10,20,x))*rng.uniform(.033,.067,len(x))*(1-.39*s(42,58,x))
    p0=np.stack([X*side[:,None],Y],axis=2)
    tangent=unit(np.gradient(p0,axis=1))
    ortho=tangent[:,: ,::-1]*[-1,1]
    taper=.9+.1*np.sin(np.pi*t)-.87*s(.26,1,t)
    verts=p0[:,:,None]+ortho[:,:,None]*(width[:,None]*taper)[:,:,None,None]*np.array([-1,1])[None,None,:,None]
    idx,w=eyebrows_on_face(verts.reshape(-1,2))
    def surface(a):return np.einsum('ijk,ij->ik',a[idx],w)
    pos=surface(p)
    pos[:,2]+=np.repeat((.008+.192*np.sin(t*2.13)+.32*t*rng.random((len(x),1))).ravel(),2)
    shapes={k:surface(a) for k,a in moves.items()}
    tint=(.88+.85*rng.random((len(x),1))+3.3*(1-blend[:,None])+.7*s(45,59,x)[:,None])*(1.24+4.2*t**2)
    rgb=np.repeat(tint.ravel(),2)[:,None]*[.029,.014,.011]
    i=np.arange(len(pos)).reshape(len(x),n,2)
    f=quads(i[:,:-1,0],i[:,:-1,1],i[:,1:,0],i[:,1:,1])
    return pack('brows',pos,f,rgb,shapes)
def lashes():
    # 睫毛继承原生分束，睑缘随表情带动睫毛根。
    i=4;n=22
    v=points(i).reshape(-1,n,3)
    f=b.read(prims[i]['indices']).reshape(-1,3)
    origin=v[:,:2].mean(1)
    X,y,z=origin.T;x=abs(X);sig=np.sign(X)
    t=np.repeat(np.linspace(0,1,n//2),2)[None,:,None]
    v0=v.reshape(-1,n//2,2,3)
    axis=np.repeat(v0.mean(2),2,axis=1)
    local=axis-origin[:,None,:]
    upper=delta('eyeBlinkLeft',4).reshape(-1,n,3)[:,0,1]+delta('eyeBlinkRight',4).reshape(-1,n,3)[:,0,1]<-1.1
    anchor=origin.copy()
    anchor[:,1]+=np.where(upper,1.68,1.47)
    d,j=cKDTree(p).query(anchor,k=5)
    def shift(move):
        w=(d+.06)**-2;w/=w.sum(1,keepdims=True)
        return (move[j]*w[:,:,None]).sum(1)
    anchor+=shift(rest-p)
    pos=anchor[:,None,:]+local*np.where(upper,.365,.49)[:,None,None]
    pos[:,:,2]+=np.where(upper,.19,.49)[:,None]
    width=np.where(upper,.99,.49)
    c=(np.where(upper,1.26,2.67)[:,None,None]+t*t*4.1)*[.022,.011,.009]
    pos+=(v-axis)*width[:,None,None]*(1-.51*t*t)
    d,j=cKDTree(rest).query(anchor,k=4)
    w=(d+.1)**-2;w/=w.sum(1,keepdims=True)
    shapes={}
    for k,u in moves.items():
        if k=='Fit':
            val=pos-v
        else:
            dv=(u[j]*w[:,:,None]).sum(1)
            val=np.broadcast_to(dv[:,None,:],pos.shape).copy()
            # 眨眼时由上睑带动睫毛下转，根部保留原锚点。
            arc=np.where(upper,1.,-.16)[:,None]*t[:,:,0]
            strength=dict(Blink=1,Down=.52,Up=-.3).get(k,0)
            val[:,:,1]-=arc*2.88*strength
            val[:,:,2]-=arc*1.05*strength
        shapes[k]=val.reshape(-1,3)
    return pack('lashes',v.reshape(-1,3),f,c.reshape(-1,3),shapes)
def neck_weights():
    # 把 neck_02 及其全部子骨骼的影响相加，复用编辑器的下巴和颈部过渡。
    nodes=b.doc['nodes']
    joint=b.doc['skins'][0]['joints']
    root_id=next(i for i in joint if nodes[i]['name']=='neck_02')
    pending=[root_id]
    for i in pending:pending.extend(nodes[i].get('children',[]))
    inherit=np.isin(joint,pending)
    w=np.zeros(len(p))
    a=prims[0]['attributes']
    for k in range(4):
        joints=b.read(a['JOINTS_'+str(k)])[inv]
        group=b.read(a['WEIGHTS_'+str(k)])[inv]
        w+=(group*inherit[joints]).sum(axis=1)
    return np.clip(w,0.,1.)

def old_details():
    # 给对照列使用原生眉睫形态，避免只移动眼皮而让原生睫毛留在空中。
    for i,label in [(3,'brows'),(4,'lashes')]:
        def pair(name):return delta(name+'Left',i)+delta(name+'Right',i)
        values=[pair('eyeBlink'),pair('eyeLookUp')*.59,pair('eyeLookDown')*.52,
                pair('mouthSmile')*.31+pair('cheekSquint')*.16,pair('browDown')*.29+pair('eyeSquint')*.21,
                pair('browOuterUp')*.17+delta('browInnerUp',i)*.19,pair('cheekSquint')*.17]
        write('old-'+label+'.bin',np.stack(values)*.001)
def save():
    old_details()
    write('neck.bin',neck_weights())
    side_profile.report(rest)
    idx=np.flatnonzero(p[:,1]>1570)
    morph=dict(moves)
    for key in ['Blink','Up','Down','Smile','Focus','Lift','Ease']:
        morph['old'+key]={'Blink':blink,'Up':both('eyeLookUp')*.59,'Down':both('eyeLookDown')*.52}.get(key,moves[key])
    for key,d in morph.items():
        if key.startswith('old'):continue
        assert np.max(abs(d[p[:,1]<=1570]))==0
    write('index.bin',idx,'<u4')
    write('moves.bin',np.stack([v[idx] for v in morph.values()])*.001)
    write('skin.bin',colors())
    write('basis.bin',basis*.001)
    teeth=points(5)
    write('teeth.bin',np.column_stack([teeth,side_profile.fit(warp(teeth))-teeth])*.001)
    stats={}
    for name in names:
        d=delta(name);mag=np.linalg.norm(d,axis=1)
        stats[name]={'affected':int((mag>.001).sum()),'maxMm':round(float(mag.max()),3)}
    (out/'shape-audit.json').write_text(json.dumps(stats,indent=1),'utf8')
    config=dict(index=len(idx),keys=list(morph),pieces=dict(eyeL=eye(1),eyeR=eye(-1),brows=brows(),lashes=lashes()),caps=caps)
    (out/'model.json').write_text(json.dumps(config,indent=2),'utf8')
    print('局部点数',len(idx),'原生非空表情',sum(t['affected']>0 for t in stats.values()),'上限',rest[:,1].max())
if __name__=='__main__':
    if '--shade' in sys.argv:
        write('skin.bin',colors())
    else:save()
