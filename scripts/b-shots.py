"""实际场景与专项交互、贴地、生命周期验证。"""
from pathlib import Path
from b_common import p,go,pose,shot,settle,save,finish
log={'gpu':go()}
def press(key):
    p.keyboard.press(key)
    settle()
def wait(expr):
    p.wait_for_function('()=>'+expr,timeout=90000)
def aim(anchor):
    p.evaluate('a=>cabin.inspect().cam.lookAt(...a)',anchor)
def action(id):
    # 坐姿下把手被窗框遮挡，瞄准玻璃露出的部分。
    if id=='left':aim([.536,1.39,-.42] if p.evaluate('cabin.walk.state().values.window') else [.82,1.68,-.199])
    else:aim(p.evaluate('id=>cabin.walk.use.targets.find(t=>t.id===id).anchor',id))
    assert p.evaluate("cabin.walk.state().target")==id,p.evaluate('cabin.walk.state()')
    p.keyboard.press("e")
    wait('!cabin.walk.state().busy&&!cabin.walk.busy')
try:
    shot('window')
    press('p')
    shot('low')
    press('p')
    for i in range(3):
        press('r')
        p.locator('button.action').tap() if i==0 else p.keyboard.press('e')
        wait("cabin.walk.state().posture==='standing'")
        if i==0:
            aim([1.13,1.1,5])
            shot('interior')
            before=p.evaluate('cabin.camera()')
            press('f')
            p.keyboard.down('w')
            settle()
            p.keyboard.up('w')
            press('f')
            assert p.evaluate('cabin.camera()')==before
        action('chair')
        assert p.evaluate('cabin.walk.seated')
    for key in ['drawer','tackle','left']:
        action(key)
        action(key)
    log['actions']=p.evaluate('cabin.walk.use.events')
    press('r')
    press('m')
    log['pointerLock']=p.evaluate('!!document.pointerLockElement')
    press('h')
    assert p.evaluate('!document.pointerLockElement')
    press('h')
    press('f')
    for name,a in [
     ('steps',[3.5,1.18,8.28,1.12,.38,5.42,49]),
     ('trail',[-2.21,1.16,6.53,-1.28,.34,1.08,66]),
     ('roots',[-3.31,.39,4.47,-4.62,-.34,3.26,49]),
     ('leaves',[2.8,-.04,5.93,2.96,-.43,5.53,46]),
     ('bounds',[.5,1.18,6.87,4.65,.62,8.54,74]),
     ('east',[7.38,1.23,1.03,6.71,.62,6.72,63]),
     ('overview',[2.27,17,12,2.2,-.1,2.87,50]),
     ('bank',[2.45,.65,-4.4,.38,-.15,-2.43,50])]:
        pose(a);shot(name)
    wait('cabin.metrics().leaves.floated>0')
    coords=p.evaluate("""()=>{const {T,exterior}=cabin.inspect(),f=exterior.fall
        const idx=f.positions().findIndex(v=>v[0]===3)
        if(idx<0)return null
        const m=new T.Matrix4()
        f.active.getMatrixAt(idx,m);return m.elements.slice(12,15)
    }""")
    if coords:
        x,y,z=coords
        pose([x+.23,y+.28,z+.31,x,y,z,36])
        shot('afloat')
    assert coords
    placement=p.evaluate("""()=>{
        const {T,exterior}=cabin.inspect(),m=new T.Matrix4(),l=exterior.fall.still
        for(let i=0;i<l.count;i++){
          l.getMatrixAt(i,m)
          const [x,y,z]=m.elements.slice(12,15)
          if(x>1.9&&x<5.6&&z>5.34&&z<5.89)return [x,y,z]
        }
    }""")
    if placement:
        x,y,z=placement
        pose([x+.14,y+.18,z+.29,x,y,z,39])
        shot('leaf-detail')
    press('n')
    pose([3.72,1.29,8.41,1.33,.84,5.46,59])
    shot('outside-night')
    press('o')
    pose([2.59,1.12,7.74,1.09,.87,4.54,53])
    shot('moon-door')
    press('o')
    press('n')
    press('r')
    press('e')
    wait('!cabin.walk.busy')
    press('f')
    press('c')
    pose([2.9,5.2,9.1,1.7,.7,4.13,55])
    shot('debug')
    pose([2,21,3.41,2,0,3.4,38])
    shot('debug-top')
    press('c')
    log['leafCheck']=p.evaluate("""()=>{
        const {exterior,T}=cabin.inspect(),{ground}=cabin.site,f=exterior.fall,m=new T.Matrix4(),v=new T.Vector3(),a=f.still.geometry.attributes.position;
        let low=1,high=0;
        for(let i=0;i<f.still.count;i++){
            f.still.getMatrixAt(i,m);let min=Infinity
            for(let j=0;j<a.count;j++){v.fromBufferAttribute(a,j).applyMatrix4(m);min=Math.min(min,v.y-ground(v.x,v.z))}
            low=Math.min(low,min);high=Math.max(high,min)
        }
        const initial=f.stats()
        f.toggle();for(let j=0;j<200;j++)f.update(.05,j*.05)
        const paused=f.stats()
        f.toggle()
        let peak=0
        for(let j=0;j<5000;j++){f.update(.05,j*.05);peak=Math.max(peak,f.active.count)}
        return {low,high,initial,paused,peak,final:f.stats()}
    }""")
    a=log['leafCheck']
    assert 0<a['low']<a['high']<.001 and a['initial']['born']==a['paused']['born'] and a['peak']<=24
    assert a['final']['expired'] and a['final']['landed'] and a['final']['floated']
    log['passed']=True
finally:
    save('shots',log)
    finish()
