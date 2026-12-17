import * as T from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
// One linear HDR pass. Reconstruct view-space distances before darkening corners.
// Separate quality mode bypasses both the multisample target and the depth taps.
export function finish(r: T.WebGLRenderer, cam: T.PerspectiveCamera) {
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    samples: 4,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  });
  const size = new T.Vector2();
  const uniforms = {
    frame: { value: target.texture },
    depth: { value: target.depthTexture },
    size: { value: size },
    lens: { value: new T.Vector2() },
    near: { value: cam.near },
    far: { value: cam.far },
  };
  const effect = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 v;
 uniform sampler2D frame,depth; uniform vec2 size,lens;uniform float near,far;
 vec3 pt(vec2 uv){
 float d=texture2D(depth,uv).x;
 float z=near*far/(far+d*(near-far));
 return vec3((2.*uv-1.)/lens,-1.)*z;
 }
 void main(){
 vec3 c=texture2D(frame,v).rgb,p=pt(v);
 vec2 px=1./size;
 if(p.z> -10.){
 vec3 dx1=pt(v+vec2(px.x,0))-p,dx2=p-pt(v-vec2(px.x,0));
 vec3 dy1=pt(v+vec2(0,px.y))-p,dy2=p-pt(v-vec2(0,px.y));
 vec3 n=normalize(cross(abs(dx1.z)<abs(dx2.z)?dx1:dx2,abs(dy1.z)<abs(dy2.z)?dy1:dy2));
 float sum=0.;
 float phi=6.283*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
 float rad=clamp(-p.z*.093,.047,.31);
 for(int i=0;i<24;i++){
 float t=(float(i)+.5)/24.;
 float a=phi+float(i)*2.4;
 vec2 stepUV=vec2(cos(a),sin(a))*lens*.5*rad*(.017+t*t)/(-p.z);
 vec3 diff=pt(v+stepUV)-p;
 float dist=max(length(diff),.0001);
 sum+=max(0.,dot(n,diff)/dist-.115)*(1.-smoothstep(.4*rad,rad*1.5,dist));
 }
 c*=max(.27,1.-sum*.092);
 }
 float edge=dot(v-.5,v-.5);c*=1.052-.56*edge;
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  const quad = new FullScreenQuad(effect);
  return {
    draw(scene: T.Scene) {
      r.getDrawingBufferSize(size);
      target.setSize(size.x, size.y);
      uniforms.lens.value.set(
        cam.projectionMatrix.elements[0],
        cam.projectionMatrix.elements[5],
      );
      r.setRenderTarget(target);
      r.render(scene, cam);
      r.setRenderTarget(null);
      quad.render(r);
    },
    dispose() {
      target.dispose();
      quad.dispose();
      effect.dispose();
    },
  };
}
