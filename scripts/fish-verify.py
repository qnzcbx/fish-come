"""在独立 WebGL2 上下文中读取实际顶点着色器的口、尾位置，核对世界坐标。"""

from fish_common import *

try:
    js("lab.manual(true)")
    result = js("""async()=>{
      const g=document.createElement('canvas').getContext('webgl2'),program=g.createProgram()
      function attach(type,s){
        const shader=g.createShader(type)
        g.shaderSource(shader,s);g.compileShader(shader)
        if(!g.getShaderParameter(shader,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(shader))
        g.attachShader(program,shader)
      }
      attach(g.VERTEX_SHADER,`#version 300 es
      precision highp float;
      #define attribute in
      #define varying out
      in vec3 position,normal;
      in vec2 uv;
      in mat4 instanceMatrix;
      const mat4 modelViewMatrix=mat4(1.),projectionMatrix=mat4(1.);
      const mat3 normalMatrix=mat3(1.);
      out vec3 probe;
      `+lab.groups[0].batch.mesh.material[0].vertexShader.replace('view=-mv.xyz;', 'view=-mv.xyz;probe=mv.xyz;'))
      attach(g.FRAGMENT_SHADER,'#version 300 es\\nprecision highp float;out vec4 c;void main(){c=vec4(1.);}')
      g.transformFeedbackVaryings(program,['probe'],g.INTERLEAVED_ATTRIBS)
      g.linkProgram(program)
      if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(program))
      g.useProgram(program)
      const tex=g.createTexture(),buf=g.createBuffer(),arr=new Float32Array(3)
      g.bindTexture(g.TEXTURE_2D,tex)
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.NEAREST)
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.NEAREST)
      g.bindBuffer(g.TRANSFORM_FEEDBACK_BUFFER,buf)
      g.bufferData(g.TRANSFORM_FEEDBACK_BUFFER,12,g.STREAM_READ)
      g.bindBufferBase(g.TRANSFORM_FEEDBACK_BUFFER,0,buf)
      g.enable(g.RASTERIZER_DISCARD)
      const loc=g.getAttribLocation(program,'instanceMatrix')
      const report=[]
      for(let k=0;k<5;k++){
        await pick('strip',k)
        const seed=JSON.stringify(lab.actors[0].fish)
        for(let d=0;d<3;d++){
          const last=lab.actors[0].state.phase
          await pick('lod',d+1)
          const f=lab.actors[0],asset=lab.groups[0].batch.lease.asset,m=asset.marks,attrs=asset.geometry.attributes
          if(seed!==JSON.stringify(f.fish)||last!==f.state.phase)throw Error('换档跳变')
          const ids=[m.nose,...m.tail].map(p=>{
            const a=attrs.position
            for(let i=0;i<a.count;i++)if(a.getX(i)===p[0]&&a.getY(i)===p[1]&&a.getZ(i)===p[2]&&[0,3].includes(attrs.fin.getX(i)))return i
            throw Error('找不到锚点')
          })
          function read(i){
            for(const name of ['position','fin','hinge']){
              const a=attrs[name],loc=g.getAttribLocation(program,name)
              g.vertexAttrib4f(loc,a.getX(i),a.getY(i),a.getZ(i),a.itemSize===4?a.getW(i):1)
            }
            g.beginTransformFeedback(g.POINTS);g.drawArrays(g.POINTS,0,1);g.endTransformFeedback()
            g.getBufferSubData(g.TRANSFORM_FEEDBACK_BUFFER,0,arr)
            return f.pos.clone().fromArray(arr)
          }
          f.place(2,.3,-1.7,.75)
          let mouth=0,tail=0
          for(let i=0;i<14;i++){
            await pick('motions',i)
            f.advance(.373,true,d===2)
            const restored=f.constructor.restore(JSON.parse(JSON.stringify(f.save())))
            if(!restored.row.every((v,i)=>v===f.row[i]))throw Error('恢复不一致')
            g.texImage2D(g.TEXTURE_2D,0,g.RGBA32F,37,1,0,g.RGBA,g.FLOAT,f.row)
            for(let j=0;j<4;j++)g.vertexAttrib4fv(loc+j,f.matrix.elements.slice(j*4,j*4+4))
            const a=f.anchors(m)
            mouth=Math.max(mouth,read(ids[0]).distanceTo(a.mouth))
            const end=ids.slice(1).reduce((v,id,j)=>v.addScaledVector(read(id),m.weights[j]),f.pos.clone().setScalar(0))
            tail=Math.max(tail,end.distanceTo(a.tail))
          }
          if(g.getError())throw Error('反馈读取失败')
          report.push({name:f.fish.id,d,mouth,tail})
        }
      }
      return report
    }""")
    save("anchors", result)
    print(max(r["mouth"] for r in result), max(r["tail"] for r in result))
    assert all(max(r["mouth"], r["tail"]) < 1e-5 for r in result)
    details = js("""async()=>{
      await pick('modes',1);lab.simulate(.4)
      if(JSON.stringify(lab.actors[0].state)!==JSON.stringify(lab.actors[1].state))throw Error('不同步')
      const pool=new lab.pool.constructor(),ctl=new AbortController()
      const pending=pool.acquire('magoi',0,false,ctl.signal).catch(e=>e.name)
      const other=pool.acquire('magoi',0)
      ctl.abort()
      const item=await other
      if(await pending!=='AbortError'||pool.counts.loads!==4)throw Error('并发取消')
      item.release();item.release()
      const release=await pool.preload('pond')
      const n=pool.counts
      release()
      if(n.items!==8||pool.counts.items)throw Error('预加载释放')
      const fetch0=window.fetch
      window.fetch=async()=>new Response('',{status:503})
      const fail=await pool.acquire('dojou',1).then(()=>false,()=>true)
      window.fetch=fetch0
      if(!fail||pool.counts.items)throw Error('失败回收')
      await pool.acquire('dojou',1);pool.dispose()
      await pick('modes',3);await pick('count',5);await pick('mix',1);await pick('lod',0)
      lab.draw();lab.dispose()
      return {...lab.r.info.memory,...lab.pool.counts,other:pool.counts}
    }""")
    print(details)
    save("lifecycle", details)
    assert (
        not any(details[k] for k in ["items", "textures", "geometries"])
        and not details["other"]["items"]
    )
finally:
    done()
