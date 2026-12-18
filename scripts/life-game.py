"""用真实鼠标和按键在正式控制器中完成正常时长的动作。"""
import os,sys
os.environ['B_OUT']=os.getenv('LIFE_OUT','artifacts/02-C-R2/')+('prod' if 'prod' in sys.argv else 'game')
from b_common import p,go,url,save,finish,shot,out,settle
log={'steps':[]}
def wait(s):
 p.wait_for_function(s,timeout=90000)
def phase(s):
 wait("W.state().phase==='"+s+"'")
 log['steps'].append(p.evaluate("({...L.state(),phase:W.state().phase,time:performance.now(),water:L.p.drink.state.snapshot(),radio:{...L.p.radio.data},page:L.p.paper.spread,sound:L.sound.stats()})"))
 print(s,flush=True)
def check(s):
 assert p.evaluate(s),s
def click(x,y):
 p.mouse.move(x,y);p.mouse.click(x,y)
def key(k):
 p.keyboard.press(k)
def capture(name):
 p.screenshot(path=out/(name+'.png'),timeout=90000)
try:
 if 'prod' in sys.argv:
    p.goto(url,timeout=120000)
    p.wait_for_selector("canvas[data-ready]",timeout=120000)
    p.wait_for_selector(".phone")
    check("!window.cabin")
    p.evaluate("window.actions=[];addEventListener('fish:interaction',e=>actions.push(e.detail))")
    click(1062,537)
    p.locator('.tea-actions button').first.wait_for(timeout=60000)
    capture('hold')
    p.locator('.tea-actions button').first.click()
    wait("actions.some(e=>e.action==='饮茶'&&e.stage==='complete')")
    p.locator('.tea-actions button').last.click()
    wait("actions.some(e=>e.id==='cup'&&e.action==='拿杯'&&e.stage==='complete')")
    for x,y,id in [(1184,478,'pot'),(839,533,'next'),(649,533,'prev')]:
        print(id,flush=True);click(x,y);wait("actions.some(e=>e.id==='"+id+"'&&e.stage==='complete')")
    capture('rest')
 else:
    log['gpu']=go()
    wait("window.cabin?.watch.life")
    p.evaluate("""()=>{Object.assign(window,{W:cabin.watch,L:cabin.watch.life,cam:cabin.inspect().cam,actions:[]});addEventListener('fish:interaction',e=>actions.push(e.detail))}""")
    click(1062,537);phase('Hold')
    key('v');check('L.sound.stats().muted');key('v');key('-');key('=')
    p.evaluate('window.heldEye=cam.position.clone()')
    key('w');p.mouse.move(509,390);p.mouse.down();p.mouse.move(774,257,steps=5);p.mouse.up()
    check('cam.position.distanceTo(heldEye)<.001')
    shot('window')
    key('e');phase('Sip');wait('L.state().sipping>.68');capture('sip');phase('Hold')
    check('Math.abs(L.p.drink.state.cup-147)<1e-5')
    p.locator('.tea-actions button').first.click();phase('Sip')
    wait('L.state().sipping>.42');key('b');phase('Lower');capture('return')
    phase('InspectPhone');check("!L.active()&&L.p.cup.parent===L.p.root");shot('phone')
    key('Escape');phase('Idle')
    click(1184,478);phase('Pour');key('Escape');phase('Lower');check('!L.p.drink.stream.visible');phase('Idle')
    key('n');settle()
    click(1184,478);phase('Pour');capture('night-pour');phase('Idle')
    p.mouse.move(1062,537);settle();key('e');phase('Hold');shot('night')
    p.evaluate("window.dispatchEvent(new Event('blur'))");phase('Idle')
    check("L.p.cup.parent===L.p.root")
    key('n');settle()
    click(839,533);phase('Turn');phase('Read');key('e');shot('reading');key('Escape');phase('Idle')
    click(649,533);phase('Turn');key('Escape');phase('Idle')
    check("L.p.paper.spread===0")
    click(1062,537);phase('Hold');key('f');phase('Idle');check('cabin.control.free&&L.p.cup.parent===L.p.root')
    key('r');settle()
    click(1062,537);phase('Hold');key('r');phase('Idle')
    check('!W.inspect().grip.held.parent&&L.p.cup.parent===L.p.root')
    shot('rest')
    p.mouse.move(720,188);key('e');wait("cabin.walk.state().posture==='standing'")
    def move(x,z,tx,ty,tz):
        p.evaluate("""a=>{Object.assign(cabin.walk.p,{x:a[0],z:a[1]});cam.position.set(a[0],1.65,a[1]);cam.lookAt(...a.slice(2))}""",[x,z,tx,ty,tz])
        settle()
    move(2.58,1.27,2.267,.81,.567)
    click(720,405);phase('Hold');shot('standing');key('Escape');phase('Idle')
    for id,z,y in [('power',4.043,.858),('volume',3.877,.91),('tune',4.209,.91),('power',4.043,.858)]:
        move(4.83,4.04,5.533,y,z)
        click(720,405);phase('Dial');capture(id);phase('Idle')
        assert log['steps'][-1]['id']==id
    check('!L.p.radio.data.on && L.p.radio.data.volume===4 && L.p.radio.data.channel===2')
 log['passed']=True
finally:
 if p.evaluate('!!window.actions'):log['events']=p.evaluate('actions')
 save('run',log)
 finish()
