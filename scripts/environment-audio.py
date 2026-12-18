"""录制网页主混音，同时保存声源、遮挡和雷声延迟。"""
import os,sys,base64
os.environ['B_OUT']='artifacts/03-A/listen' if 'dry' in sys.argv else 'artifacts/03-B/listen'
from b_common import p,go,finish,save,out,url
log={}
try:
 go(url+'?q=low&hour=7')
 p.wait_for_function('window.cabin?.watch.life')
 assert p.evaluate('!cabin.watch.life.sound.mix')
 p.mouse.click(80,70)
 p.wait_for_function("cabin.watch.life.sound.stats().ambient?.loaded.length===6",timeout=45000)
 p.evaluate("""()=>{
 const {watch,env,walk}=cabin, {ctx,main}=watch.life.sound.mix
 const send=ctx.createMediaStreamDestination()
 main.connect(send)
 Object.assign(window,{ctx,send,env,walk})
 }""")
 p.keyboard.press('v')
 assert p.evaluate('cabin.watch.life.sound.stats().muted')
 p.keyboard.press('v');p.keyboard.press('-');p.keyboard.press('=')
 for name,h,k,l,r,d,secs in ([('closed',6.8,'clear',0,0,0,6),('left',6.8,'clear',1,0,0,6),('shore',14,'clear',0,0,1,6),('night',22,'clear',1,1,0,6)] if 'dry' in sys.argv else [('roof',12,'heavy',0,0,0,7),('window',12,'heavy',1,1,0,7),('door',15,'medium',0,0,1,6),('shore',14,'medium',0,0,1,7),('thunder',17,'storm',1,0,0,12),('after',18,'after',1,1,0,6)]):
    p.evaluate("""([h,k,l,r,d,name])=>{
     const {cam}=cabin.inspect()
     cabin.control.preset(0)
     env.preview(h,k);walk.use.openings(l,r,d)
     if(name==='shore'){cam.position.set(2,1,-2);cam.lookAt(2,0,-5)}
     if(name==='door'){cam.position.set(1.2,1.5,5.36);cam.lookAt(1.2,1,8)}
    }""",[h,k,l,r,d,name])
    p.wait_for_timeout(800)
    file=p.evaluate("""async ([secs,name])=>{
     const rec=new MediaRecorder(send.stream),chunks=[]
     rec.ondataavailable=e=>chunks.push(e.data)
     const done=new Promise(ok=>rec.onstop=ok)
     rec.start()
     if(name==='thunder')env.weather.lightning()
     await new Promise(ok=>setTimeout(ok,secs*1000))
     rec.stop();await done
     const f=new FileReader(),read=new Promise(ok=>f.onload=ok)
     f.readAsDataURL(new Blob(chunks));await read
     return f.result.split(',')[1]
    }""",[secs,name])
    (out/(name+'.webm')).write_bytes(base64.b64decode(file))
    log[name]=p.evaluate('cabin.watch.life.sound.stats()')
    a=log[name]['ambient']
    assert not a['failure']
    print(name,a['cutoff'],a['delay'],a['live'],flush=True)
    save('mix',log)
finally:finish()
