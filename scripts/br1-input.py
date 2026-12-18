"""普通鼠标、指针锁定、键盘和触屏复用一组物件。测试只用实际输入触发动作。"""
import os
os.environ.setdefault('B_OUT','artifacts/01-B-R1')
from b_common import p,go,settle,shot,pose,save,finish
log={'gpu':go(),'checks':[]}
def note(name):
    log['checks'].append(name)
    print(name,flush=True)
    save('input',log)
def wait(expr):
    p.wait_for_function('()=>'+expr,timeout=15000)
def aim(*xyz):
    p.evaluate('v=>cabin.inspect().cam.lookAt(...v)',xyz)
    settle()
def events():
    return p.evaluate('window.actions')
def target(x,y):
    return p.evaluate('([x,y])=>cabin.walk.focus(new (cabin.inspect().T.Vector2)(x/720-1,1-y/405))?.id',[x,y])
def hover(x,y,id):
    p.mouse.move(x,y)
    settle()
    assert target(x,y)==id,(x,y,id,target(x,y))
    assert p.evaluate('cabin.walk.state().target')==id
    assert p.evaluate('getComputedStyle(document.querySelector("canvas")).cursor')=='pointer'
def action(id,mode='key',x=720,y=405,repeat=False):
    n=len(events())
    if mode=='mouse':
        hover(x,y,id)
        p.mouse.click(x,y)
    elif mode=='touch':
        p.touchscreen.tap(x,y)
    elif mode=='lock':
        p.mouse.down()
        p.mouse.up()
    else:p.keyboard.press('e')
    wait('actions.length>'+str(n))
    if repeat:
        p.mouse.click(x,y)
        p.keyboard.press('e')
    wait('!cabin.walk.state().busy&&!cabin.walk.busy')
    settle()
    new=events()[n:]
    assert [(a['id'],a['stage']) for a in new]==[(id,'start'),(id,'complete')],new
    note([mode,id,new[0]['action'],x,y])
def reject(x,y):
    n=len(events())
    assert target(x,y) is None, (target(x,y),x,y)
    p.mouse.click(x,y)
    p.wait_for_timeout(380)
    assert len(events())==n
def origin():
    p.mouse.move(712,200)
    p.keyboard.press('r')
    settle()
def position(x,z):
    p.evaluate('([x,z])=>Object.assign(cabin.walk.p,{x,z})',[x,z])
    settle()
try:
    p.evaluate("window.actions=[];addEventListener('fish:interaction',e=>actions.push(e.detail))")
    hover(287,284,'lamp')
    shot('hover')
    action('lamp','mouse',287,284)
    assert not p.evaluate("cabin.metrics().on")
    shot('off')
    action('lamp','touch',248,480)
    assert p.evaluate("cabin.metrics().on")
    hover(693,536,'prev')
    hover(1062,537,'cup')
    reject(326,427)
    note('手记和茶杯可选，相框不触发')
    action('tackle','mouse',405,475,True)
    assert p.evaluate('cabin.walk.state().values.tackle===1')
    shot('tackle')
    action('tackle','mouse',405,497)
    n=len(events())
    p.mouse.move(287,284)
    p.mouse.down()
    p.mouse.move(399,306,steps=6)
    p.mouse.up()
    p.wait_for_timeout(410)
    assert len(events())==n
    origin()
    client=p.context.new_cdp_session(p)
    before=p.evaluate('cabin.camera()')
    for kind,points in [('touchStart',[(287,284)]),('touchMove',[(367,286)]),('touchEnd',[])]:
        client.send('Input.dispatchTouchEvent',dict(type=kind,touchPoints=[dict(x=x,y=y,id=1) for x,y in points]))
    p.wait_for_timeout(400)
    assert p.evaluate('cabin.camera()')!=before and len(events())==n
    note('鼠标和触屏拖动均未触发台灯')
    origin()
    p.mouse.dblclick(287,284,delay=35)
    wait('!!document.pointerLockElement')
    p.wait_for_timeout(400)
    assert len(events())==n
    aim(1.32,1.05,.31)
    assert target(720,405)=='lamp'
    shot('lock')
    action('lamp','lock')
    p.keyboard.press('m')
    wait('!document.pointerLockElement')
    p.keyboard.press('l')
    assert p.evaluate("cabin.metrics().on")
    note('双击只锁定，准星左键关灯，退出后 L 同步开灯')
    origin()
    aim(1.9,.64,.87)
    action('drawer','mouse')
    shot('drawer')
    aim(1.9,.64,1.185)
    action('drawer')
    origin()
    aim(.976,1.66,-.156)
    reject(720,405)
    note('坐姿窗框挡住把手')
    aim(.82,1.68,-.199)
    action('left','mouse')
    shot('sash')
    aim(.536,1.39,-.42)
    action('left')
    origin()
    aim(2.98,1.78,-.2)
    action('right','mouse')
    aim(3.21,1.39,-.54)
    action('right')
    origin()
    # 固定玻璃、厚桌板、闭门以及墙体。用独立的实物射线比较遮挡前后的对象。
    cases=[
      ('桌板挡抽屉',[1.9,1.163,1.418,1.9,.603,.5,51],'drawer'),
      ('玻璃挡台灯',[1.66,1.27,-.67,1.32,1.05,.314,51],'lamp'),
      ('门框侧墙挡门',[2.14,1.21,5.72,.72,1.18,4.47,51],'door'),
      ('超距台灯',[2.2,1.65,3.8,1.32,1.05,.314,51],'lamp')]
    for name,coords,id in cases:
        p.evaluate('v=>cabin.view(0,false,true,v)',id=='door')
        pose(coords)
        settle()
        raw=p.evaluate("""id=>{const {cam,T,scene}=cabin.inspect(),ray=new T.Raycaster();
        ray.setFromCamera(new T.Vector2(),cam);return ray.intersectObject(scene.getObjectByName(id)).map(x=>x.distance)}""",id)
        assert raw,(id,coords)
        actual=target(720,405)
        assert actual!=id,(name,actual)
        if actual is None:reject(720,405)
        note([name,raw[0],actual])
    p.evaluate('cabin.view(0)')
    origin()
    for i in range(2):
        action('chair')
        aim(1.9,.823,1.486)
        shot('chair') if i==0 else None
        action('chair','mouse')
        assert p.evaluate("cabin.walk.seated")
    origin()
    action('chair')
    position(1.10,1.24)
    aim(.976,1.66,-.156)
    hover(720,405,'left')
    shot('handle')
    action('left','mouse')
    origin()
    aim(.536,1.39,-.42)
    action('left')
    origin()
    aim(1.9,.45,1.26)
    action('chair','mouse')
    position(1.17,3.55)
    aim(1.32,1.16,5.02)
    action('door','mouse',repeat=True)
    shot('open')
    aim(.75,1.18,4.28)
    action('door')
    assert p.evaluate('cabin.walk.state().values.door===0')
    p.keyboard.press('r')
    p.keyboard.press('f')
    p.keyboard.press('c')
    pose([2.96,2.05,2.76,1.75,.98,.54,65])
    shot('picking')
    pose([2.9,20,3.3,2,0,3.29,40])
    shot('boundary')
    log['passed']=True
finally:
    log['actions']=events()
    log['state']=p.evaluate('cabin.walk.state()')
    save('input',log)
    finish()
