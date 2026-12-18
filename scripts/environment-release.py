"""排查卸载时仍有 WebGL 释放监听器的资源，区分项目与渲染器内部缓存。"""
import os
os.environ['B_OUT']='artifacts/03-B'
from b_common import p,url,save,finish
log={}
try:
 p.route('**/mount-test.html*',lambda r:r.fulfill(status=200,content_type='text/html',body='<canvas></canvas><div class="tea-actions"><button></button><button></button></div>'))
 p.goto(url+'mount-test.html?weather=heavy')
 log['details']=p.evaluate("""async()=>{
 const {start}=await import('/src/core.ts')
 const path=performance.getEntriesByType("resource").find(v=>v.name.includes("/three.js?")).name
 const T=await import(path),cache=new Map()
 const proto=T.EventDispatcher.prototype,add=proto.addEventListener
 proto.addEventListener=function(k,f){
 if(k==='dispose'&&(this.isTexture||this.isBufferGeometry||this.isRenderTarget))cache.set(this,new Error().stack.split('\\n').slice(2,6))
 return add.call(this,k,f)
 }
 const make=()=>document.createElement('button'),v=document.querySelector('canvas')
 // 追踪真实纹理句柄，包括 Three.js 统计之外的默认纹理。
 const gl=v.getContext('webgl2',{antialias:true}),handles=new Map()
 const create=gl.createTexture.bind(gl),drop=gl.deleteTexture.bind(gl)
 gl.createTexture=()=>{const texture=create();handles.set(texture,new Error().stack.split('\\n').slice(2,5));return texture}
 gl.deleteTexture=texture=>{handles.delete(texture);return drop(texture)}
 let failure=''
 const stop=start(v,make(),make(),make(),make(),make(),make(),e=>failure=e)
 while(!window.cabin?.watch.life||cabin.metrics().completed<10){
 if(failure)throw Error(failure)
 await new Promise(ok=>requestAnimationFrame(ok))
 }
 let {r}=cabin.inspect()
 const before={...r.info.memory}
 stop()
 await new Promise(ok=>setTimeout(ok,500))
 const remaining=[]
 for(const [m,trace] of cache){
 const listeners=m._listeners?.dispose?.map(x=>x.name)
 if(listeners?.length)remaining.push([m.name,m.type,m.image?.src?.slice(0,100),m.image?.width,m.attributes?.position?.count,listeners,trace])
 }
 return {before,after:r.info.memory,remaining,textures:[...handles.values()]}
 }""")
 print(log["details"]["after"],len(log["details"]["textures"]))
 assert not any(log["details"]["after"].values())
 assert all("WebGLState" in str(s) for s in log["details"]["textures"])
finally:
 save('release',log)
 finish()
