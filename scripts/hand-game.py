"""在正式渲染循环取样。逐帧回放只接管动作步长，摄像机和场景照常绘制。"""
import os,sys
os.environ['B_OUT']=os.getenv('HAND_OUT','artifacts/02-A')+'/game'
from b_common import p,go,settle,shot,save,finish,url
report={}
def wait(expr):
    p.wait_for_function(expr,timeout=65000)
def phase(s):
    wait("cabin.watch.state().phase==='"+s+"'")
def toggle():
    p.keyboard.press('t')
    s=p.evaluate('[cabin.watch.state().phase,document.querySelector(".notice").textContent]')
    assert s[0]!='Idle',s
def check(x):
    assert p.evaluate(x),x
def stat():
    settle()
    return p.evaluate('''()=>{const {r}=cabin.inspect();return {frame:cabin.metrics(),action:cabin.watch.state(),programs:r.info.programs.length,lost:r.getContext().isContextLost()}}''')
def place(x,z,pitch=-.16,yaw=0):
    p.evaluate("""([x,z,pitch,yaw])=>{Object.assign(cabin.walk.p,{x,z});cabin.inspect().cam.rotation.set(pitch,yaw,0,'YXZ')}""",[x,z,pitch,yaw])
    settle()

try:
    report['gpu']=go(url)
    p.wait_for_selector('.watch')
    p.evaluate("""()=>{window.events=[];window.addEventListener('fish:interaction',e=>{if(e.detail.id==='watch')events.push(e.detail)})
    window.eye=cabin.camera();window.W=cabin.watch;window.M=W.inspect()
    window.modelStats=()=>{const {arm,piece}=M;const mats=new Set(),tex=new Set()
    let bytes=0;const groups={}
    for(const [k,g] of Object.entries({skin:arm.skin,sleeve:arm.root.getObjectByName("rolled-linen"),watch:piece.root})){
    const info=groups[k]={calls:0,triangles:0}
    g.traverse(o=>{if(!o.isMesh)return;info.calls++;mats.add(o.material)
    info.triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3
    bytes+=o.geometry.index?.array.byteLength||0;for(const a of Object.values(o.geometry.attributes))bytes+=a.array.byteLength
    for(const t of Object.values(o.material))if(t?.isTexture)tex.add(t)
    })}
    return {groups,bytes,mats:mats.size,bones:arm.bones.map(b=>b.name),tex:[...tex].map(t=>[t.image.width,t.image.height])}}
    }""")
    report['model']=p.evaluate("modelStats()")
    report['idle']=stat()
    p.locator('.watch').click()
    phase('InspectWatch')
    report['raised']=stat()
    shot('seat')
    p.mouse.move(206,304)
    p.mouse.down();p.mouse.move(449,414,steps=6);p.mouse.up()
    p.keyboard.press('e')
    check("JSON.stringify(eye)===JSON.stringify(cabin.camera())&&cabin.walk.seated")
    p.keyboard.press('n')
    shot('night')
    p.keyboard.press('l')
    check('!cabin.metrics().on')
    shot('lamp-off')
    p.keyboard.press('l')
    p.set_viewport_size({'width':390,'height':844})
    shot('portrait')
    p.set_viewport_size({'width':1440,'height':810})
    p.keyboard.press('n')
    p.locator('.watch').click()
    phase('Idle')
    check("JSON.stringify(eye)===JSON.stringify(cabin.camera())")
    shot('rest')
    # 检验跨分、跨十二点和挂起后跳时，直接读取三个指针节点的朝向。
    report['clock']=p.evaluate("""()=>{
     const {piece}=M
     const rows=[]
     let previous
     for(const [h,m,s,ms] of [[11,59,59,999],[12,0,0,0],[12,0,0,1],[19,44,36,800],[23,59,59,999],[0,0,0,0],[10,8,31,0]]){
       const date=new Date(2026,4,9,h,m,s,ms)
       piece.clock.setSource(()=>date.getTime())
       const angles=piece.hands.map(o=>o.rotation.z)
       const error=angles.map((z,i)=>Math.abs(Math.sin((z+2*Math.PI*((h*3600+m*60+s+ms*.001)/[43200,3600,60][i]))/2)))
       if(Math.max(...error)>1e-8||previous&&(h===12||h===0)&&Math.abs(angles[2]-previous[2])>.001)throw Error('clock')
       rows.push({h,m,s,ms,angles,error});previous=angles
     }
     return rows
    }""")
    toggle();p.keyboard.press('Escape');phase('Idle')
    p.keyboard.press('t');p.keyboard.press('t');p.keyboard.press('t')
    phase('InspectWatch')
    shot('fixed')
    p.keyboard.press('Escape');phase('Idle')
    p.keyboard.press('e')
    wait("cabin.walk.state().posture==='standing'")
    toggle();phase('InspectWatch')
    shot('standing')
    toggle();phase('Idle')
    place(2.8,.30)
    p.keyboard.press('t')
    check("!W.active()&&!!document.querySelector('.notice').textContent")
    report['wall']=p.locator('.notice').text_content()
    place(2.02,-1.87)
    p.keyboard.down('d')
    wait("cabin.walk.state().speed>.1")
    toggle()
    p.keyboard.up('d')
    phase('InspectWatch')
    check("cabin.walk.state().speed===0")
    shot('shore')
    p.keyboard.press('n')
    shot('moon')
    p.keyboard.press('n')
    p.keyboard.press('p')
    shot('low')
    report['low']=stat()
    p.keyboard.press('p')
    p.keyboard.press('r');phase('Idle')
    report['events']=p.evaluate('events')
    if 'sequence' in sys.argv:
        # 33 个真实渲染帧，记录动作从抬起到放下，每帧算一次蒙皮后的桌边净空。
        p.evaluate("""()=>{window.step=W.tick;W.tick=()=>{};window.poseStats=()=>{
        const {arm,piece}=M,{T,cam}=cabin.inspect()
        const v=new T.Vector3(),box=new T.Box3()
        cam.updateMatrixWorld(true)
        for(const o of [arm.skin,arm.root.getObjectByName('rolled-linen')]){
          for(let i=0;i<o.geometry.attributes.position.count;i++)box.expandByPoint(o.getVertexPosition(i,v).applyMatrix4(o.matrixWorld))
        }
        box.union(new T.Box3().setFromObject(piece.root,true))
        return {phase:W.state().phase,progress:W.state().progress,min:box.min.toArray(),max:box.max.toArray(),deskGap:box.min.z-.89,
        dial:piece.root.localToWorld(v.set(0,0,26)).project(cam).toArray(),socket:piece.root.position.toArray()}
        }}""")
        report['sequence']=[]
        shot('step00')
        toggle()
        for i in range(1,33):
            if i==17:toggle()
            p.evaluate('i=>step((i<=16?.86:.72)/16+1e-8,false)',i)
            shot('step%02d'%i)
            if i<32:report['sequence'].append(p.evaluate("poseStats()"))
        p.evaluate("W.tick=step;M.piece.clock.setSource(Date.now)")
        phase('Idle')
        assert min(row['deskGap'] for row in report['sequence'])>0
    report['final']=stat()
    report['ok']=True
finally:
    save('results',report)
    finish()
