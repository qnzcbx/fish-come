// 只采样画布单个角色，不含截图、读取像素或等待下一帧的时间。
export async function bench(gr){
 const {render,base,bodies,sample}=gr
 const gl=render.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info')
 const timer=gl.getExtension('EXT_disjoint_timer_query_webgl2')
 const name=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'未知'
 const result={name,timer:!!timer,width:768,height:768,rows:[],asset:{}}
 const median=a=>a.length?+a.sort((a,b)=>a-b)[Math.floor(a.length/2)].toFixed(3):null
 const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
 const count=o=>[o.geometry.attributes.position.count,o.geometry.index.count/3]
 const head=b=>{
   const mesh=b.geo,verts=mesh.attributes.position,ix=mesh.index.array
   let v=0,f=0
   for(let i=0;i<verts.count;i++)if(verts.getY(i)>=1.595)v++
   for(let i=0;i<ix.length;i+=3)if(verts.getY(ix[i])>=1.595&&verts.getY(ix[i+1])>=1.595&&verts.getY(ix[i+2])>=1.595)f++
   const detail=[0,0]
   b.group.traverseVisible(o=>{if(o.isMesh&&!/短发|Hair/.test(o.name))count(o).forEach((x,i)=>detail[i]+=x)})
   return {skin:[v,f],detail}
 }
 for(const id of ['G1','GR'])for(const hair of [false,true])for(const part of ['头部','半身'])for(const play of [false,true]){
   const b=bodies[id]
   const options={...gr.s,part,hair,light:'参考柔光',preset:0,span:part==='头部'?.342:.894,center:part==='头部'?[0,1.713,.016]:[0,1.47,0]}
   const draw=o=>gr.draw(o,768,768,[id])
   draw(options)
   if(!result.asset[id])result.asset[id]=head(b)
   const mats=new Set(),maps=new Set()
   b.scene.traverseVisible(o=>{
      if(!o.isMesh)return
      mats.add(o.material)
      for(const m of Object.values(o.material))if(m?.isTexture)maps.add(m)
      if(/短发|Hair/.test(o.name))result.asset[id].hair=count(o)
   })
   const textures=[...maps].map(m=>[m.image.width,m.image.height,!!m.generateMipmaps])
   const mb=textures.reduce((n,[x,y,mip])=>n+x*y*4*(mip?4/3:1),0)/1048576
   for(let i=0;i<5;i++){await frame();draw(options)}
   const cpu=[],submit=[],queries=[],gpu=[]
   let clean=true
   for(let i=0;i<24;i++){
      await frame()
      const o=play?{...options,input:sample(4.01+i*.115)}:options
      const t=performance.now()
      base.show({pose:o.body,hair:true});b.update(o)
      cpu.push(performance.now()-t)
      if(timer){
        if(gl.getParameter(timer.GPU_DISJOINT_EXT))clean=false
        const q=gl.createQuery();queries.push(q);gl.beginQuery(timer.TIME_ELAPSED_EXT,q)
      }
      const start=performance.now()
      draw(o)
      submit.push(performance.now()-start)
      if(timer){
        gl.endQuery(timer.TIME_ELAPSED_EXT)
        // 限制在途帧数，帧调度、排队与读回均不进入计时。
        if(i%3===2){
          gl.flush()
          for(let j=0;j<80&&!gl.getQueryParameter(queries.at(-1),gl.QUERY_RESULT_AVAILABLE);j++)await frame()
        }
      }
   }
   if(timer){
      for(let i=0;i<36&&!gl.getQueryParameter(queries.at(-1),gl.QUERY_RESULT_AVAILABLE);i++)await frame()
      if(gl.getParameter(timer.GPU_DISJOINT_EXT))clean=false
      for(const q of queries){
         if(clean&&gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)){
           const t=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6
           if(t>0&&t<500)gpu.push(t)
         }
         gl.deleteQuery(q)
      }
   }
   result.rows.push({id,hair,part,play,cpu:median(cpu),submit:median(submit),gpu:median(gpu),samples:gpu.length,draws:render.info.render.calls,triangles:render.info.render.triangles,materials:mats.size,textures,mb:+mb.toFixed(2)})
 }
 return result
}