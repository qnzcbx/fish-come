"""34e 原创短发。每条路径都是 Humanoit Hair Studio 可独立选取的发束，局部单位毫米。"""
from math import sin,cos,pi
import random

def design():
    locks=[]
    rng=random.Random(18534)
    r=rng.uniform
    def add(name,points,width,depth,weight=1.,variation=.53,stagger=11):
        assert len(locks)<128
        locks.append(dict(name=name,points=[[round(v,2) for v in pt] for pt in points],width=width,depth=depth,
                          weight=round(weight*width,3),variation=variation,stagger=stagger))
    # 后脑沿发旋下降。后中线略长，耳后底层向颈根收拢。
    for i in range(16):
        t=i/15*2-1
        a=t*1.21
        end=-109+37*abs(t)**3+r(-6,5)
        path=[]
        for j in range(7):
            q=j/6
            b=a+.35*(1-q)**2+.07*sin(6*q+4*t)
            h=59*(1-q)+end*q
            s=1-max(0,-h/107)**1.6*.29
            f=.82+.2*sin(min(q*4,pi*.55))
            path.append((79*f*s*sin(b),h,-99*f*s*cos(b)-4))
        add('后颈底层%02d'%i,path,16,7,.97,.46,13)
    for sign,side in [(-1,'右'),(1,'左')]:
        def local(title,P,*args):add(side+title,[(x*sign,y,z) for x,y,z in P],*args)
        # 鬓角和耳周短层，绕开耳轮。
        for i in range(3):
            t=i/2
            local('鬓角'+str(i),[(65,31,37+17*t),(75,18,39+17*t),(78,0,32+12*t),
                (76,-19,18+14*t),(71,-48+10*t+r(-4,4),14+t*15)],11,4,.82,.47,9)
        for i in range(6):
            t=i/5
            local('耳后'+str(i),[(68,51,9-65*t),(80,26,4-54*t),(81-9*t,5,-15-39*t),
                (76-10*t,-20,-34-30*t),(70-13*t,-45,-35-29*t),(57-16*t,-69-t*24+r(-6,6),-32-29*t)],15,6,.95,.57,12)
        for i in range(10):
            t=i/9
            a=-.29+1.46*t
            b=sin(a);c=cos(a)
            local('发旋'+str(i),[(-4*sign+3,94*c-3,-94*b),(21,113*c+3,-96*b-4),
                (44,108*c,-100*b-14),(58-19*b,85*c+r(-3,5),-93*b-31),
                (72-31*b,54*c,-81*b-41),(81-51*b,19-33*t,-68*b-40),
                (65-42*b,-31-28*t+r(-8,8),-39*b-51)],18,8,1.15,.62,14)
        # 两鬓上方长层斜越耳顶，发梢后掠，避免齐边。
        for i in range(9):
            u=i/8
            a=r(-4,4)
            local('侧扫'+str(i),[(27,69+19*u,63-53*u),(54,73+19*u,72-37*u),
                (76,61+20*u+a,61-35*u),(88,36+30*u,36-39*u),
                (90-8*u,23+25*u,15-48*u),(87-14*u,19+11*u,-11-47*u),
                (78-16*u,-4+7*u,-38-38*u),(69-15*u,-21-12*u,-50-33*u)],17,7,1,.73,14)
        # 分缝偏离中线，在眉尾附近分叉。
        for i in range(9):
            t=i/8
            shift=-5*sign
            wave=3*sin(t*11+sign)
            local('前额'+str(i),[(shift+4,53+30*t,84-35*t),(shift+15,77+22*t+wave,100-29*t),
                (32+22*t,69+12*t+wave,115-40*t),(29+42*t,41+18*t,118-54*t),
                (22+59*t,23+13*t,117-67*t),(12+69*t,5+13*t+wave,114-86*t),
                (9+66*t,-9+11*t+wave+sign*3,109-94*t)],14,6,.86,.64,12)
        for i in range(3):
            v=i/2
            local('额角碎发'+str(i),[(5,38,96),(16+13*v,52,107),(22+15*v,34,114-5*v),
                (19+16*v,9,116-7*v),(5+27*v,-8-5*v,111-4*v)],6,3,.56,.74,11)
        for i in range(6):
            t=i/5
            local('顶层波浪'+str(i),[(-5*sign,79+13*t,58-66*t),(11,104+11*t,72-68*t),
                (39,101+8*t,68-65*t),(63,83+11*t,77-67*t),
                (85,72,50-75*t),(91-5*t,44+r(-6,6),24-68*t),
                (85-13*t,24+r(-7,7),9-77*t)],13,6,.76,.75,13)
    # Studio 的肖像中心在本头型的眼线下方，局部轴高度按实际发际线校准。
    for lock in locks:
        title=lock['name']
        front='前额' in title or '碎发' in title
        if '碎发' in title:lock.update(weight=2.45,width=5,depth=2.7)
        if '鬓角' in title:lock.update(weight=5.5,width=8.6,depth=3.8)
        for i,P in enumerate(lock['points']):
            x,y,z=P
            t=i/(len(lock['points'])-1)
            P[0]=round(x*(1.028 if '鬓角' not in title else 1.01),1)
            P[1]=round(y+20+(7+6*t if front else 4 if y>56 else 0)+.055*max(y,0),1)
            P[2]=round(z-8+(.06*z if z>0 else .04*z),1)
            if '鬓角' in title:P[2]+=6
            if front and t>.45:
                P[0]+= -3.6 if x<0 else 3.6
        if front:lock['weight']*=.82
    # 枕骨中部交叠，发旋偏开中线，梳理方向由后向两侧分开。
    for i in range(10):
        t=i/9*2-1
        w=r(-6,7)
        add('枕骨交叉'+str(i),[(-9+15*t,110,-29+6*t),(2+24*t,126+w,-57),
          (10+37*t,99+w,-88),(3+42*t,71,-109+15*t*t),
          (-4+43*t,38,-119+21*t*t),(-7+37*t,6,-112+19*t*t),(30*t,-43+w,-101+12*t*t)],18,8,1.25,.65,14)
    for i in range(5):
        t=i/4*2-1
        add('中缝打底'+str(i),[(5+11*t,89,62),(13*t,121,49),(19*t,134,21),
              (19*t-4,132,-10),(18*t-6,124,-50),(23*t+2,88,-87)],14,6,1.05,.42,8)
    for i in range(5):
        t=i/4*2-1
        add('前发根'+str(i),[(-2+13*t,99,50),(10*t,112,73),(8*t-4,105,88),
             (7*t-5,85,105),(12*t-4,67,111),(19*t-4,49+6*abs(t),108)],13,6,1,.44,9)
    # 将鬓角接到耳轮上缘，碎层从外眼角上方向后延伸，避免鬓角独立悬空。
    for g in locks:
        tag=g['name']
        s=-1 if tag[0]=='右' else 1
        if '鬓角' in tag:
            a=int(tag[-1])/2
            g.update(points=[[s*x,y,z] for x,y,z in [(68,59,32+a*18),(78,41,36+a*15),(81,23,28+a*16),(80,5,22+a*13),(76,-16-a*6,20+a*9),(73,-29+a*3,19+a*6)]],width=13,depth=5,weight=9)
        if '侧扫' in tag:
            t=int(tag[-1])/8
            if t<.39:
                g.update(points=[[x*s,y,z] for x,y,z in [(45,75,60),(71,58+27*t,64),(83,30+42*t,46),
                  (84,19+31*t,23),(84,14+32*t,2),(80,9+41*t,-19),(74,-2+51*t,-40)]],width=18,depth=8,weight=19)
        if '发旋' in tag and tag[-1] in '4567':
            for v in g['points']:
                v[0]*=1.07
                v[1]+=4.5
        if '前额' in tag:
            t=int(tag[-1])/8
            g['width']=17
            for i,v in enumerate(g['points']):
                w=i/6
                v[1]-=(14+5*t)*w
                v[2]+=5*w-2
                v[0]+=s*(3*sin(pi*w)+7*(1-t)*w)
        if '前发根' in tag:
            t=int(tag[-1])/4*2-1
            g.update(points=[[4*t-3,102,51],[6*t-3,115,72],[11*t-3,109,90],
               [20*t-4,94,103],[25*t-4,78,105],[35*t-4,64-12*abs(t),99]],width=18,depth=7,weight=13)
        if '额角碎发' in tag:
            t=int(tag[-1])/2
            g.update(points=[[s*x,y,z] for x,y,z in [(3,65,80),(11+7*t,88,96),(23+t*16,82,108-8*t),
               (26+t*26,60,113-14*t),(20+t*25,35,113-14*t),(13+t*25,15+5*t,108-11*t)]],width=9,depth=4,weight=7)
        if '顶层波浪' in tag:
            for i,v in enumerate(g['points']):
                v[1]+=8*sin(i*.6)
        if '侧扫' in tag:
            i=int(tag[-1])
            if 1<=i<=6:
                t=(i-1)/5
                g.update(points=[[s*x,y,z] for x,y,z in [(35+7*t,83+10*t,60-33*t),
                 (58,78+26*t,75-30*t),(78,54+41*t,63-38*t),(87+3*t,39+34*t,43-32*t),
                 (89,30+37*t,23-38*t),(84+4*t,22+29*t,5-33*t),(81,13+22*t,-14-32*t)]],
                 width=21,depth=9,weight=20,variation=.65)
        if '前发根' in tag:
            for i,v in enumerate(g['points']):
                v[1]+=7*(i/5)**2
                v[0]*=1.16
            g['stagger']=7
        if '发旋' in tag and tag[-1] in '789':
            for v in g['points']:
                v[2]=max(v[2],-111+4*float(abs(v[0])>32))
        if '前额' in tag:
            for i,v in enumerate(g['points']):
                v[1]-=(2.6 if s<0 else 5.1)*(i/6)**3
                v[0]-=s*3.7*(i/6)**3
        if '额角碎发' in tag:
            for i,v in enumerate(g['points']):
                v[1]-=3*(i/5)**2
                v[0]-=s*6*(i/5)**2
        if '前额' in tag or '额角碎发' in tag:
            t=int(tag[-1])/(8 if '前额' in tag else 2)
            g['weight']*=.81
            g['variation']=.82
            g['stagger']=17
            for i,v in enumerate(g['points']):
                q=i/(len(g['points'])-1)
                v[0]+=s*(1-t)*(6*q+2*sin(q*pi))+3*sin(8*t+s)*q
                v[1]+=q*q*((7 if s<0 else 2)+4*sin(t*9+s))
        if '前发根' in tag:
            t=int(tag[-1])/4*2-1
            g['points'][-2]=[19*t-3,81,104]
            g['points'][-1]=[28*t-3,67-20*abs(t),96]
            g.update(width=18,depth=7,weight=10)
        if '发旋' in tag:
            for v in g['points']:
                v[2]=max(v[2],-115+.0035*v[0]**2)
            g['width']=21
        if '顶层波浪' in tag:
            for i,v in enumerate(g['points']):
                v[1]-=4*sin(i*.6)
                v[0]+=s*3*sin(i*.5)
            g.update(variation=.85,width=17,depth=8,stagger=15)
        if '中缝打底' in tag:
            for i,v in enumerate(g['points']):
                v[1]+=7*sin(i*.53)
        if '枕骨交叉' in tag:
            for v in g['points']:
                v[2]=max(v[2],-112+.0035*v[0]**2)
        if '额角碎发0' in tag:
            g.update(width=5,depth=3,weight=2.1)
            g['points'][-2]=[17*s,34,114]
            g['points'][-1]=[9*s+3,13 if s==1 else 22,109]
        if '顶层波浪2' in tag or '顶层波浪3' in tag:
            t=1 if '顶层波浪2' in tag else -1
            g.update(points=[[s*x,y,z] for x,y,z in [(9,97,43),(36,123,51+7*t),
                (67,107+4*t,49+8*t),(86,80+6*t,34+8*t),(91,61+7*t,13+11*t),
                (83,44+4*t,-13+8*t),(81,27,-33+6*t)]],width=22,depth=8,weight=16)
        if '前发根' in tag:
            t=int(tag[-1])/4*2-1
            g['points'][-1]=[29*t-3,72-23*abs(t),97]
        if '前额' in tag:
            g['points'][-1][0]+=s*2.3
        if '侧扫7' in tag:
            g.update(points=[[s*x,y,z] for x,y,z in [(45,85,7),(64,110,15),(78,96,6),
                (85,82,-9),(85,72,-24),(82,63,-39),(77,51,-49),(72,33,-59)]],width=30,depth=12,weight=24)
        # 由前后不同层交错跨过分缝。两侧前额的弧度与枕部旋向分开处理。
        if tag.endswith('顶层波浪4'):
            strand=[
                   (-4,105,38),(15,136,44),(36,131,39),(62,119,27),
                   (79,95,4),(91,75,-25),(86,51,-49),(74,34,-64)]
            g.update(points=[[s*x-3,y+2*s,z+4*s] for x,y,z in strand],
                     depth=10,width=24,weight=17,variation=.74)
        if tag.endswith('顶层波浪3'):
            # 把重复的额角层分到顶点，顺着分线的切向走向耳后。
            path=[(-3,108,17),(12,140,21),(36,144,21),(61,126,11),
                  (80,104,-7),(88,75,-34),(83,48,-53),(68,23,-68)]
            g.update(points=[[s*x-2,y+s,z+2*s] for x,y,z in path],width=28,weight=27,depth=10,variation=.67)
        if '发旋0' in tag:
            path=[(-1,113,12),(15,128,15),(36,126,13),(63,110,6),
                  (78,89,-16),(81,57,-33),(76,37,-53)]
            g.update(points=[[s*x-2,y+s,z+3*s] for x,y,z in path],width=32,weight=33,depth=11,variation=.64)
        if '中缝打底0' in tag or '中缝打底4' in tag:
            s=-1 if tag[-1]=='0' else 1
            path=[(16,105,44),(32,116,35),(40,115,10),(44,115,-18),
                  (50,109,-40),(55,84,-65),(59,58,-77)]
            g.update(points=[[s*x,y+s,z+4*s] for x,y,z in path],width=31,weight=23,depth=9,variation=.64)
        if '中缝打底' in tag and tag[-1] in '123':
            for i,v in enumerate(g['points']):
                v[0]+=4*sin(i*.95+int(tag[-1]))+2
                v[1]-=13*sin(i*.6)
        if '前发根' in tag:
            t=int(tag[-1])/4*2-1
            g['points'][-3]=[16*t-4,96,96]
            g['points'][-2]=[27*t-4,83,97]
            g['points'][-1]=[33*t-4,72-15*abs(t),92]
            g.update(width=15,depth=5,weight=9)
            if abs(t)>.9:
                g.update(points=[[-3+t*x,y,z] for x,y,z in [
                    (5,101,53),(10,114,74),(18,107,93),(28,92,103),
                    (35,80,105),(40,62,102),(37,46,99)]],width=23,depth=8,weight=22)
        if tag.endswith('前额1'):
            # 内圈刘海穿过额角与前发根的接口，末端收细并部分透出额头。
            g.update(points=[[s*x-3,y+2*s,z] for x,y,z in [
                (4,86,79),(14,111,91),(30,103,106),(37,82,113),
                (33,63,117),(26,44,118),(15,21+6*s,112)]],width=18,depth=7,weight=16,variation=.74)
        if tag=='中缝打底2':
            g.update(points=[[-3,108,-6],[8,135,-26],[20,135,-55],[36,110,-77],
                              [42,82,-99],[37,47,-107]],width=25,depth=8,weight=19)
        if '前额' in tag:
            a=int(tag[-1])
            for i,v in enumerate(g['points']):
                u=i/6
                v[0]+=s*(sin(5*u+a)*2.1+4.1*sin(u*pi))*(1-a/10)
                v[1]+=u*u*(.7+4*sin(8*a+s))
        if '枕骨交叉' in tag:
            for i,v in enumerate(g['points']):
                v[0]+=sin(i*.88+int(tag[-1])*.5)*6
                v[1]-=3*sin(i*.57+int(tag[-1]))
        if '后颈底层' in tag:
            for i,v in enumerate(g['points']):
                v[0]+=3.5*(i/6)**2*sin(4*int(tag[-2:]))
                v[1]+=(i/6)**2*(2+1.5*sin(2*int(tag[-2:])))
                v[2]+=5*(i/6)**3
    return dict(family='reference',name='G1 · 墨黑短发',seed=34185,color='#242125',rootColor='#131115',accent='#463936',
                width=47,gloss=40,tipFullness=42,strandDepth=70,frizz=7,locks=locks)
