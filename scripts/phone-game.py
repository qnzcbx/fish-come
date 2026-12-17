"""正式游戏里的真实输入、视口、姿态和连续动作采样。"""
import os,sys,time,math
os.environ['B_OUT']=os.getenv('PHONE_OUT','artifacts/02-B/game')
from b_common import p,go,save,finish,url,out,settle
report={'wall':[],'points':[]}
def check(expr):
    assert p.evaluate(expr),expr
def wait(expr):
    p.wait_for_function(expr,timeout=60000)
def phase(name):
    wait("W.state().phase==='"+name+"'")
def shot(name):
    p.screenshot(path=out/(name+'.png'),timeout=60000)
    print(name,flush=True)
def key(k,end):
    start=time.monotonic()
    p.keyboard.press(k)
    if end!='Idle':
        info=p.evaluate('[W.active(),document.querySelector(".notice").textContent]')
        assert info[0],info
    phase(end)
    report['wall'].append([k,end,round(time.monotonic()-start,3)])
def point(x,y):
    return p.evaluate('([x,y])=>project(x,y)',[x,y])
def tap(x,y,expr,touch=False,double=False):
    xy=point(x,y)
    before=p.evaluate('app.state.version')
    if touch:p.touchscreen.tap(*xy)
    elif double:p.mouse.dblclick(*xy)
    else:p.mouse.click(*xy)
    phase('InspectPhone')
    check(expr)
    check('app.state.version==='+str(before+1))
    report['points'].append([x,y,xy,expr])
def place(x,z,yaw=0):
    p.evaluate("([x,z,y])=>{Object.assign(cabin.walk.p,{x,z});cabin.inspect().cam.rotation.set(-.16,y,0,'YXZ')}",[x,z,yaw])
    settle()
def audit():
    row=p.evaluate("""()=>{
        let max=0,n=0
        const {cam,r}=cabin.inspect()
        for(let x=19;x<330;x+=31)for(let y=41;y<705;y+=46){
          const q=D.pick(cam,r.domElement,...project(x,y))
          if(!q)throw Error([x,y])
          max=Math.max(max,Math.hypot(q.x-x,q.y-y));n++
        }
        for(const [x,y] of [[1,1],[339,1],[339,719],[1,719],[170,25],[-30,360]])if(D.pick(cam,r.domElement,...project(x,y)))throw Error('边界误判')
        return [innerWidth,innerHeight,devicePixelRatio,n,max]
    }""")
    report.setdefault('projection',[]).append(row)
    assert row[-1]<.01,row
try:
    report['gpu']=go(url)
    p.wait_for_selector('.phone')
    p.evaluate("""()=>{
      window.W=cabin.watch;window.M=W.inspect();window.D=M.device;window.app=D.ui.app
      const {cam,T}=cabin.inspect()
      window.eye=cabin.camera();window.events=[]
      addEventListener('fish:interaction',e=>events.push(e.detail))
      window.project=(x,y)=>{
        const v=D.screen.localToWorld(new T.Vector3((x/340-.5)*67,(.5-y/720)*142,0)).project(cam)
        return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2]
      }
    }""")
    if 'sequence' in sys.argv:
        # 接管步长，让每个采样点都有完整的一帧主场景绘制。
        p.evaluate("""()=>{
          window.step=W.tick;W.tick=()=>{}
          window.record=()=>{
            const {cam,T}=cabin.inspect(),box=new T.Box3(),v=new T.Vector3()
            cam.updateMatrixWorld(true)
            for(const a of [M.arm,M.grip.hand]){
              if(!a.root.parent?.parent)continue
              for(const o of [a.skin,a.root.getObjectByName('rolled-linen')])
                for(let i=0;i<o.geometry.attributes.position.count;i++)box.expandByPoint(o.getVertexPosition(i,v).applyMatrix4(o.matrixWorld))
              box.union(new T.Box3().setFromObject(a===M.arm?M.piece.root:D.root,true))
            }
            return {state:W.state(),left:M.arm.root.visible,right:M.grip.held.visible,deskGap:box.isEmpty()?null:box.min.z-.89}
          }
        }""")
        report['sequence']=[]
        def frame(dt):
            row=p.evaluate("""async dt=>{
              step(dt,false)
              const f=cabin.metrics().frames
              while(cabin.metrics().completed<=f)await new Promise(requestAnimationFrame)
              return record()
            }""",dt)
            shot('step%02d'%len(report['sequence']))
            report['sequence'].append(row)
            assert row['deskGap']==None or row['deskGap']>0,row
            if row['state']['phase']!='TouchPhone':assert not(row['left'] and row['right'])
        p.keyboard.press('t');frame(.87)
        p.keyboard.press('b')
        for i in range(9):frame(.08001)
        for i in range(12):frame(.07834)
        for x,y,d in [(254,481,.34),(170,678,.54)]:
            p.mouse.click(*point(x,y))
            for i in range(8):frame(d/8+.00001)
        p.keyboard.press('b')
        for i in range(9):frame(.08001)
        check("!W.active()&&app.state.page==='home'")
        p.evaluate('W.tick=step')
    else:
        p.locator('.phone').click();phase('InspectPhone')
        shot('home');audit()
        p.mouse.dblclick(211,334)
        p.mouse.move(360,407);p.mouse.down();p.mouse.move(505,544,steps=4);p.mouse.up()
        p.keyboard.press('e');p.keyboard.press('m')
        check("JSON.stringify(eye)===JSON.stringify(cabin.camera())&&cabin.walk.seated&&!document.pointerLockElement&&events.every(e=>e.id==='phone')")
        tap(254,481,"app.state.page==='shop'",double=True)
        shot('bait')
        tap(148,135,"app.state.category===1")
        shot('gear')
        tap(140,223,"app.state.detail==='1-0'")
        shot('product')
        tap(43,76,"!app.state.detail")
        tap(254,135,"app.state.category===2")
        shot('life')
        p.mouse.move(*point(161,333));p.mouse.wheel(0,150)
        wait("app.state.offset>50")
        shot('scroll')
        tap(170,678,"app.state.page==='home'")
        tap(93,481,"app.state.page==='inbox'&&app.unread()===2",True)
        shot('inbox')
        tap(140,165,"app.unread()===1&&app.state.detail==='local-0'")
        shot('message')
        tap(40,75,"!app.state.detail")
        tap(139,284,"app.unread()===0&&document.querySelector('.phone').dataset.unread==='false'")
        tap(43,76,"!app.state.detail")
        shot('read')
        cdp=p.context.new_cdp_session(p)
        for y in [478,460,403,350,290]:
            x1,y1=point(177,y)
            cdp.send('Input.dispatchTouchEvent',dict(type='touchStart' if y==478 else 'touchMove',touchPoints=[dict(x=x1,y=y1)]))
        cdp.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
        check("app.state.offset>70&&!app.state.detail")
        p.evaluate("app.clear()");settle();shot('empty')
        p.evaluate("app.add({id:'test',source:'小屋',title:'窗边',body:'测试',time:app.now(),read:false})")
        check("app.unread()===1&&document.querySelector('.phone').dataset.unread==='true'")
        tap(169,678,"app.state.page==='home'")
        report['time']=p.evaluate("""()=>{
          const tick=new Date(2026,9,5,9,41,30).getTime(),{piece}=M
          piece.clock.setSource(()=>tick);D.update(false)
          return [piece.clock.now(),app.now(),D.ui.stats().minute,piece.hands.map(h=>h.rotation.z)]
        }""")
        a,b,m,angles=report['time']
        assert a==b and a//60000==m and abs(math.cos(angles[1])-math.cos(math.tau*41.5/60))<1e-6
        for w,h,dpr in [(390,844,2),(960,540,1.5)]:
            cdp.send('Emulation.setDeviceMetricsOverride',dict(width=w,height=h,deviceScaleFactor=dpr,mobile=False))
            settle();audit();shot('view-'+str(w))
            tap(254,481,"app.state.page==='shop'",True)
            tap(170,678,"app.state.page==='home'",True)
        cdp.send('Emulation.clearDeviceMetricsOverride')
        settle()
        p.keyboard.press('n');settle();shot('night');p.keyboard.press('n')
        key('t','InspectWatch');shot('watch')
        key('b','InspectPhone');shot('shared')
        p.evaluate('M.piece.clock.setSource(Date.now)')
        key('Escape','Idle');shot('rest')
        p.keyboard.press('b');p.keyboard.press('b');key('b','InspectPhone')
        p.evaluate("dispatchEvent(new Event('blur'))");phase('Idle')
        p.keyboard.press('b');key('f','Idle');check('cabin.control.free')
        p.keyboard.press('f')
        p.keyboard.press('b');key('r','Idle')
        p.keyboard.press('e');wait("cabin.walk.state().posture==='standing'")
        key('b','InspectPhone');shot('standing');key('b','Idle')
        place(2.8,.30);p.keyboard.press('b')
        check("!W.active()&&!!document.querySelector('.notice').textContent")
        place(1.2,6.62,math.pi)
        key('b','InspectPhone');shot('outside');key('b','Idle')
        place(2.02,-1.87)
        key('b','InspectPhone');shot('shore')
        p.keyboard.press('n');settle();shot('moon')
        key('r','Idle')
    report['events']=p.evaluate("events")
    report['passed']=True
finally:
    save('sequence' if 'sequence' in sys.argv else 'game',report)
    finish()

