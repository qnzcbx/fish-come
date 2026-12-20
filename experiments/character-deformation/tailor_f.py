"""独立裁片装配。原 E 衣片只读，F 采用自身蒙皮和关节。"""
from collections import defaultdict
from math import exp
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform

def ease(x,a,b):
    u=min(1,max(0,(x-a)/(b-a)))
    return u*u*(3-2*u)

def pattern(obj):
    # 双层裁片两面共享纸样坐标，u 从前领沿折线走到后中，t 从折边走向外缘。
    uv=obj.data.uv_layers[0].data
    result=[None]*len(obj.data.vertices)
    for loop in obj.data.loops:
        a,b=uv[loop.index].uv
        # E 后中的跨缝插值会把 -1.16 到 +1.20 之间的一列折回前领。先展开弧长。
        if obj.data.vertices[loop.vertex_index].co.y>0 and abs(a)<.10:
            a=1.2-abs(a)
        result[loop.vertex_index]=Vector((abs(a)/1.2, b/(.245 if obj.name=="ShirtCollar" else .16)))
    return result

def surface(obj):
    obj.data.calc_loop_triangles()
    points=[v.co.copy() for v in obj.data.vertices]
    faces=[tuple(f.vertices) for f in obj.data.loop_triangles]
    tree=BVHTree.FromPolygons(points,faces,all_triangles=True)
    def closest(p):
        hit,_,index,dist=tree.find_nearest(p)
        face=faces[index]
        a,b,c=(points[j] for j in face)
        ratios=barycentric_transform(hit,a,b,c,Vector((1,0,0)),Vector((0,1,0)),Vector((0,0,1)))
        return hit,dist,tuple(zip(face,ratios))
    return closest

def fit(path,rig,body,collection):
    with bpy.data.libraries.load(str(path),link=False) as (src,dst):
        dst.objects=[name for name in src.objects if name.startswith(("Shirt","Shoe","Pants")) and name!="ShirtNeck"]
    pieces=list(dst.objects)
    old=next(o for o in pieces if o.name=="Shirt").find_armature()
    def pos(arm,name):return arm.data.bones[name].head_local.copy()
    def target(name):return pos(rig,name)
    def previous(name):return pos(old,name)
    upper=target("upperarm_l")
    hip=target("thigh_l")
    patella=target("calf_l")
    ankle=target("foot_l")
    su=previous("UpperL")
    sh=previous("ThighL")
    sk=previous("ShinL")
    sa=previous("FootL")
    neck=target("neck_01")
    # 分别拟合两段袖管。袖口过肘后按前臂轴重新定向，腰身独立于手臂长度。
    def segment(a,b,c,d):
        x=b-a
        rot=x.rotation_difference(d-c)
        def apply(p):
            t=(p-a).dot(x)/x.length_squared
            return c+(d-c)*t+rot@((p-a-x*t)*1.03)
        return apply
    elbow=previous("ForeL")
    high=segment(su,elbow,upper,target("lowerarm_l"))
    low=segment(elbow,previous("HandL"),target("lowerarm_l"),target("hand_l"))
    # 用 E 肩点作纸样原点，在 F 的胸背、后颈、肩端之间连续放量。
    def cut(v, name, uv=None):
        x=abs(v.x)
        h=v.z-su.z+1.515
        depth=-v.y
        front=ease(depth,-.045,.065)
        strength=ease(h,1.30,1.405)*(1-ease(x,.105,.168))
        if strength<=0:return None,0
        # 原纸样上的门襟、领口和肩线共享一张连续的变换，避免被胸肌表面逐点拉扁。
        neckband=ease(h,1.513,1.59)
        shift=.018*neckband
        back=(.026+.008*ease(h,1.435,1.525))*(1-ease(h,1.56,1.61)*.42)
        z=upper.z+(h-1.515)+.011*neckband
        d=depth*1.024-upper.y*.65-back*(1-front)-shift*front
        d+=front*(.004+.007*ease(x,.022,.10))*(1-ease(h,1.48,1.56))
        shoulder=ease(x,.037,.102)*ease(h,1.43,1.545)
        yoke=shoulder*(1-front)
        d-=yoke*.016
        d+=.032*(1-ease(x,.006,.072))*ease(h,1.50,1.590)*(1-front)
        z+=shoulder*(.006+.010*(1-front))
        # 将翻领、领座、包边及领扣视为独立叠层。外层随衣身曲面向上翻折。
        leaf=name=="ShirtCollar" or (name=="ShirtSeams" and uv is not None)
        stand=name=="ShirtStand" or (name in ("ShirtButtons","ShirtSeams") and not leaf and h>1.51)
        if leaf or stand:
            side=ease(x,.043,.083)*(1-ease(abs(depth-.01),.012,.09))
            lift=.008 if leaf else .003
            if name=="ShirtStand":lift+=.005*(1-ease(uv.y,0,.78))
            lift+=.003*ease(h,1.5,1.55)
            d+=lift*(2*front-1)*(1-.52*side)
            x+=lift*.48*side
            z+=lift*(.20+.51*side)
            if uv is not None:
                # 后颈向内收，左右领座在后中线共用同一位置。
                u,t=uv
                rim=1-ease(t,.0,1.)
                d+=rim*ease(u,.37,.70)*(.019-.011*ease(u,.75,.99))
                back_arc=exp(-((u-.684)/.147)**2)
                d+=back_arc*(.011 if leaf else .011*rim)
                x-=rim*.003*ease(u,.3,.55)*(1-ease(u,.70,.91))
                z-=rim*ease(u,.27,.49)*(.005-.005*ease(u,.55,.84))
        panel=Vector((x*1.044,-d,z))
        if leaf and edge:
            # 外沿向已拟合的衣身落下。跨双层及明线共享平滑的位移，保留裁片的薄厚。
            u,t=uv
            samples=[(delta,exp(-((s-u)/.047)**2)) for s,delta in edge if abs(s-u)<.14]
            drop=sum((delta*f for delta,f in samples),Vector())*(ease(t,.10,1)/sum(f for _,f in samples))
            drop.x*=ease(x,0,.012)
            panel+=drop
        return panel,strength
    def warp(v,weights,pants,shoe):
        x,y,z=abs(v.x),v.y,v.z
        p=Vector((x,y,z))
        if shoe:
            # 原鞋楦脚尖朝前。沿 F 足跟至跖骨的斜轴排楦，鞋底跟随踝，单独补正脚背和鞋头。
            along=(sa.y-p.y)*1.035
            p.x=ankle.x+(p.x-sa.x)*1.060+.002+.224*min(.151,max(-.03,along))
            p.y=ankle.y-along-.013
            p.z+=ankle.z-.092+.005*ease(along,.10,.17)
        elif pants:
            if z<sk.z:
                t=(z-sa.z)/(sk.z-sa.z)
                start=sa.lerp(sk,t)
                end=ankle.lerp(patella,t)
            else:
                t=min(1,(z-sk.z)/(sh.z-sk.z))
                start=sk.lerp(sh,t)
                end=patella.lerp(hip,t)
            alpha=1-ease(z,sh.z-.19,sh.z+.05)
            p.x=(end.x+(x-start.x)*1.035)*alpha+x*1.037*(1-alpha)
            p.y=end.y+(y-start.y)*1.038
            p.z=end.z+max(0,z-sh.z)
        else:
            t=min(1,max(0,(z-sh.z)/(su.z-sh.z)))
            p.x*=1.044
            p.y=y*1.024+hip.y*(1-t)+upper.y*t*.65
            p.z+=hip.z-sh.z+(upper.z-su.z-hip.z+sh.z)*t
            # 下摆收在腰带外侧，落座时避免衣角从两腿之间垂落。
            hem=1-ease(z,sh.z-.07,sh.z+.19)
            p.z+=.119*hem
            p.x*=1+.012*hem
            p.y*=1+.033*hem
            n=ease(z,su.z-.078,su.z+.07)*(1-ease(x,.07,.155))
            p.y+=(neck.y+.023)*n
            arm=sum(w for name,w in weights if name.startswith(("Humerus","Upper","Fore","Elbow","Roll")))
            if arm>0:
                src=Vector((x,y,z))
                sleeve=high(src).lerp(low(src),ease(z,elbow.z+.075,elbow.z-.08))
                p=p.lerp(sleeve,arm)
        if v.x<0:p.x=-p.x
        return p

    verts=[v.co.copy() for v in body.data.vertices]
    faces=[tuple(poly.vertices) for poly in body.data.polygons]
    bvh=BVHTree.FromPolygons(verts,faces,all_triangles=True)
    skin=[]
    for v in body.data.vertices:
        skin.append([(body.vertex_groups[g.group].name,g.weight) for g in v.groups if g.weight>0])
    leaf=next(o for o in pieces if o.name=="ShirtCollar")
    stand=next(o for o in pieces if o.name=="ShirtStand")
    folded=surface(leaf)
    leaf_uv=pattern(leaf)
    stand_uv=pattern(stand)
    edge=[]
    for o in sorted(pieces,key=lambda ob:ob.name!="Shirt"):
        collection.objects.link(o)
        o.parent=rig
        o.matrix_parent_inverse.identity()
        o.matrix_basis.identity()
        o.shape_key_clear()
        o.modifiers.clear()
        shoe=o.name.startswith("Shoe")
        pants=o.name.startswith("Pants")
        names=[g.name for g in o.vertex_groups]
        layers=[]
        for v in o.data.vertices:
            w=[(names[g.group],g.weight) for g in v.groups]
            p=warp(v.co,w,pants,shoe)
            blend=0
            uv=None
            if not pants and not shoe:
                if o==leaf:uv=leaf_uv[v.index]
                if o==stand:uv=stand_uv[v.index]
                if o.name=="ShirtSeams" and v.co.z>su.z-.022:
                    _,dist,corner=folded(v.co)
                    if dist<.003:uv=sum((leaf_uv[j]*r for j,r in corner),Vector((0,0)))
                panel,blend=cut(v.co,o.name,uv)
                if panel:
                    if v.co.x<0:panel.x=-panel.x
                    p=p.lerp(panel,blend)
            if shoe:
                if p.z>.008 and ("Leather" in o.name or "Laces" in o.name or "Welt" in o.name):
                    hit,normal,face,dist=bvh.find_nearest(p)
                    gap=(p-hit).dot(normal)
                    if gap<.005:p+=normal*min(.012,.005-gap)
                layers.append([("foot_"+o.name[-1].lower(),1)])
            else:
                hit,normal,face,dist=bvh.find_nearest(p)
                gap=(p-hit).dot(normal)
                # 按有向距离补松量。保留原始厚度、翻领、纽扣、缝线和局部褶皱。
                pad=.010 if pants else .014
                if "Seams" in o.name or "Buttons" in o.name:pad+=.003
                if gap<pad:
                    # 裆缝两侧不能各自向中线重复推挤，保留原裁片的深度次序。
                    push=normal*min(.038,pad-gap)
                    if pants:
                        push.x*=ease(abs(p.x),0,.048)
                    # 翻领和门襟保持厚度，衣身仅在肩峰与肩胛处补足最小余量。
                    reserve=0 if not blend else ease(abs(v.co.x),.050,.093)*ease(v.co.z-su.z,-.140,-.034)
                    if o.name!="Shirt":reserve=0
                    p+=push*(1-blend*(1-reserve))
                a,b,c=faces[face]
                ratios=barycentric_transform(hit,verts[a],verts[b],verts[c],Vector((1,0,0)),Vector((0,1,0)),Vector((0,0,1)))
                row=defaultdict(float)
                for k,t in zip((a,b,c),ratios):
                    for g,u in skin[k]:row[g]+=max(0,t)*u
                if blend:
                    # 衣襟与翻领由胸椎承托，越接近肩端越多跟随锁骨。颈部只带动折线的内侧。
                    x=abs(v.co.x)
                    h=v.co.z-su.z+1.515
                    side="l" if v.co.x>0 else "r"
                    if o.name=="Shirt":
                        blend*=1-ease(x,.055,.139)*ease(h,1.358,1.49)
                    cl=.39*ease(x,.048,.158)*ease(h,1.35,1.51)
                    neckload=.05*ease(h,1.56,1.605)
                    for b in row:row[b]*=1-blend
                    row["spine_04"]+=blend*(1-cl-neckload)
                    row["clavicle_"+side]+=blend*cl
                    row["neck_01"]+=blend*neckload
                if uv is not None and o!=stand and uv.y>.45:
                    # 领尖用下方衣身的重心插值权重，随胸肩运动而不反向钻过布面。
                    _,_,corners=shirt(p)
                    follow=ease(uv.y,.45,.95)
                    for b in row:row[b]*=1-follow
                    for j,t in corners:
                        for g,u in cloth[j]:row[g]+=max(0,t)*u*follow
                layers.append(sorted(row.items(),key=lambda kv:-kv[1])[:12])
            v.co=p
        o.vertex_groups.clear()
        groups={}
        for i,row in enumerate(layers):
            total=sum(w for _,w in row)
            for name,w in row:
                if w<1e-7:continue
                if name not in groups:groups[name]=o.vertex_groups.new(name=name)
                groups[name].add([i],w/total,"REPLACE")
        o.modifiers.new("F · 蒙皮","ARMATURE").object=rig
        o.data.update()
        if o.name=="Shirt":
            shirt=surface(o)
            cloth=layers
            near=[]
            for v,uv in zip(leaf.data.vertices,leaf_uv):
                if uv.y<.995:continue
                panel,_=cut(v.co,leaf.name,uv)
                hit,dist,_=shirt(panel)
                near.append((uv.x,(hit-panel)*max(0,1-.0042/max(dist,1e-6))))
            edge=near
        o.hide_set(True)
    # 保留袖窿距离，按新领片的真实位置烘焙过肩与胸前的遮蔽。
    shirt_mesh=next(o.data for o in pieces if o.name=="Shirt")
    shadow=surface(leaf)
    shade={}
    for v in shirt_mesh.vertices:
        if v.co.z>upper.z-.12 and abs(v.co.x)<.162:
            dist=shadow(v.co)[1]
            shade[v.index]=exp(-((dist/.012)**2))
    data=shirt_mesh.uv_layers[1].data
    for loop in shirt_mesh.loops:
        data[loop.index].uv.y=1-shade.get(loop.vertex_index,0)
    return pieces
