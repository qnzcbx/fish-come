"""用实验室真实控件拍摄标本并作单手蒙皮对照。"""
import os,sys,statistics
os.environ['B_OUT']='artifacts/02-A/lab'
from b_common import p,out,url,save,finish,gpu
data={}
prod='prod' in sys.argv
def wait():
    p.wait_for_function("n=>+document.querySelector('canvas').dataset.frame>n+2",arg=p.evaluate("+document.querySelector('canvas').dataset.frame||0"),timeout=60000)
def capture(name):
    wait()
    p.screenshot(path=out/(name+'.png'),timeout=90000)
    data[name]=p.locator('#info').text_content()
    print(name,data[name],flush=True)
def select(id,index):
    p.locator('#'+id).select_option(index=index)
def view(n):
    p.locator('#angles button').nth(n).click()
def progress(t):
    p.locator('#time').evaluate("(el,t)=>{el.value=t;el.dispatchEvent(new Event('input'))}",t)
try:
    p.goto(('http://127.0.0.1:5295/' if prod else url)+'hands-lab.html',wait_until='networkidle')
    wait()
    data['gpu']=p.evaluate("""()=>{const gl=document.querySelector('canvas').getContext('webgl2');return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}""")
    if prod:
        assert not p.evaluate("!!window.lab")
        view(4);capture('production-lab')
        p.goto('http://127.0.0.1:5295/',wait_until='networkidle')
        p.wait_for_selector('canvas[data-ready=true]')
        assert not p.evaluate('!!window.cabin')
        p.locator('.watch').click()
        p.wait_for_function("document.querySelector('.watch').ariaPressed==='true'&&document.querySelector('.action').hidden")
        p.wait_for_timeout(3500)
        p.screenshot(path=out/'production-game.png')
        p.keyboard.press('t')
        p.wait_for_function("!document.querySelector('.action').hidden")
        data['released']=True
    else:
        capture('dorsal')
        select('asset',1);capture('fps')
        select('pose',2);view(1);capture('fps-fist')
        select('asset',0);capture('fist')
        progress(500);capture('curl')
        select('pose',0);progress(1000);capture('palm')
        view(2);capture('side')
        select('pose',6);capture('pinch')
        select('pose',7);view(1);capture('grip')
        select('pose',5);capture('opposition')
        select('pose',1);view(0);capture('open')
        p.locator('#right').click();capture('right')
        p.locator('#left').click()
        select('joint',13);capture('weight')
        p.locator('#angle').evaluate("el=>{el.value=24;el.dispatchEvent(new Event('input'))}")
        capture('joint')
        p.locator('#angle').evaluate("el=>{el.value=0;el.dispatchEvent(new Event('input'))}")
        p.locator('#weight').click()
        select('pose',3);view(2);capture('flex')
        select('pose',4);view(3);capture('pronation')
        progress(0);capture('supination')
        p.locator('#play').click();p.wait_for_timeout(480)
        p.locator('#play').click()
        assert 0<int(p.locator('#time').input_value())<1000
        select('pose',0);progress(1000)
        p.locator('#bones').click();capture('skeleton')
        p.locator('#bones').click()
        for n,name in [(5,'cuff'),(6,'strap'),(7,'dial'),(8,'buckle'),(9,'crown'),(4,'wrist')]:
            view(n);capture(name)
        select('light',1);capture('backlit')
        select('light',2);capture('warm')
        p.mouse.move(535,342);p.mouse.down();p.mouse.move(650,405,steps=10);p.mouse.up()
        p.mouse.wheel(0,-125);capture('orbit')
        select('light',0);view(0)
        # 用同一绑定姿态对照有无顶点蒙皮。保留相同材质、相机和光照。
        data['gpuTimes']=p.evaluate("""async()=>{
        const {renderer:r,arm:a,scene,cam}=lab,gl=r.getContext()
        const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
        if(!ext)return null
        const next=()=>new Promise(resolve=>requestAnimationFrame(resolve))
        const mesh=a.skin,Static=Object.getPrototypeOf(mesh.constructor),plain=new Static(mesh.geometry,mesh.material)
        plain.receiveShadow=true
        a.root.add(plain)
        a.upper.position.copy(a.upper.userData.bind)
        a.bones.forEach(b=>b.quaternion.identity())
        const sleeve=a.root.getObjectByName('rolled-linen')
        sleeve.visible=false
        const times=[[],[]]
        for(let i=0;i<30;i++){
          const variant=[0,1,1,0][i%4]
          plain.visible=variant===0;mesh.visible=!plain.visible
          await next()
          const q=gl.createQuery()
          gl.beginQuery(ext.TIME_ELAPSED_EXT,q);r.render(scene,cam);gl.endQuery(ext.TIME_ELAPSED_EXT)
          while(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))await next()
          if(!gl.getParameter(ext.GPU_DISJOINT_EXT)&&i>=6)times[variant].push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6)
          gl.deleteQuery(q)
        }
        return times}""")
        if data['gpuTimes']:print([statistics.median(g) for g in data['gpuTimes']])
    data['ok']=True
finally:
    save('production' if prod else 'samples-'+gpu,data)
    finish()
