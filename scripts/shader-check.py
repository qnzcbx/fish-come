"""只在空白 WebGL2 上下文重编译已记录的着色器，不影响应用自身。"""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path('artifacts/01-A-R1')
src=json.loads((out/'before-shaders.json').read_text())[0]['sources']
assert all('SHADER_NAME PMREMGGXConvolution' in s for s in src)
with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--enable-gpu','--use-angle=d3d11'])
 p=b.new_page()
 results=p.evaluate("""src=>{
 const gl=document.createElement("canvas").getContext("webgl2")
 const ext=gl.getExtension('WEBGL_debug_shaders')
 function compile(guard,variable){
  const program=gl.createProgram(),sources=[]
  for(let s of src){
   const fragment=s.includes('gl_FragColor')||s.includes('pc_fragColor')
   if(fragment){
     if(guard)s=s.replace('sqrt(lensq)','sqrt(max(1e-12,lensq))')
     if(variable)s=s.replace('float phi = 2.0 * PI * Xi.y;', 'float phi = 2.0 * PI * Xi.y + phase;').replace('vec3 importanceSampleGGX_VNDF(', 'uniform float phase; vec3 importanceSampleGGX_VNDF(')
   }
   const shader=gl.createShader(fragment?gl.FRAGMENT_SHADER:gl.VERTEX_SHADER)
   gl.shaderSource(shader,s);gl.compileShader(shader)
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
   gl.attachShader(program,shader)
   if(ext&&fragment)sources.push(ext.getTranslatedShaderSource(shader))
  }
  gl.linkProgram(program)
  const ok=gl.getProgramParameter(program,gl.LINK_STATUS)
  return {guard,variable,ok,log:gl.getProgramInfoLog(program),translated:!guard&&!variable?sources:[]}
 }
 return [compile(false,false),compile(true,false),compile(false,true),compile(true,true)]
}""",src)
 (out/'shader-probe.json').write_text(json.dumps(results,indent=2))
 for v in results:print(v['guard'],v['variable'],v['ok'],v['log'].count('X4008'),v['log'].count('X4122'))
 b.close()
