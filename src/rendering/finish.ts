import { measure } from "../startup/trace";
import { rainGlass } from "../environment/glass";
import * as T from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
// 高画质解析线性 HDR 与深度。轻量档仅在靠近潮湿玻璃时启用无多采样的解析。
export function finish(
  r: T.WebGLRenderer,
  cam: T.PerspectiveCamera,
  env: import("../environment").Environment,
) {
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    samples: 4,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  });
  const size = new T.Vector2();
  const planes = [new T.Matrix4(), new T.Matrix4(), new T.Matrix4()];
  const uniforms = {
    pane: { value: planes },
    eye: { value: cam.matrixWorld },
    beads: { value: new T.Vector4() },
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
 ${rainGlass}
 vec3 pt(vec2 uv){
 float d=texture2D(depth,uv).x;
 float z=near*far/(far+d*(near-far));
 return vec3((2.*uv-1.)/lens,-1.)*z;
 }
 void main(){
 vec3 c=texture2D(frame,v).rgb,p=pt(v);
 vec2 px=1./size;
 if(beads.y>.003)c=onGlass(c,p);
 if(beads.w>.5&&p.z> -10.){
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
 float edge=dot(v-.5,v-.5);if(beads.w>.5)c*=1.052-.56*edge;
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  let first = true;
  const panes: T.Mesh[] = [];
  const quad = new FullScreenQuad(effect);
  return {
    bind(scene: T.Scene, glass: T.Material) {
      scene.traverse((o) => {
        if (!(o instanceof T.Mesh) || o.material !== glass) return;
        if (o.parent?.name === "casement") {
          if (Math.abs(o.position.y - 0.89) < 0.07)
            panes[o.position.x > 0 ? 1 : 2] = o;
        } else panes[0] = o;
      });
    },
    draw(scene: T.Scene, high = true) {
      if (target.samples !== (high ? 4 : 0)) {
        target.dispose();
        target.samples = high ? 4 : 0;
      }
      uniforms.beads.value.set(
        env.time,
        env.weather.glass,
        1 - 0.91 * env.sky.dark,
        Number(high),
      );
      r.getDrawingBufferSize(size);
      target.setSize(size.x, size.y);
      uniforms.lens.value.set(
        cam.projectionMatrix.elements[0],
        cam.projectionMatrix.elements[5],
      );
      r.setRenderTarget(target);
      if (first) measure("main", () => r.render(scene, cam));
      else r.render(scene, cam);
      for (let i = 0; i < panes.length; i++) {
        const o = panes[i];
        planes[i].copy(o.matrixWorld);
        // 侧窗中间玻璃中心为 0.9，整扇可见区域中心为 0.89。
        if (i > 0) planes[i].elements[13] -= o.position.y - 0.89;
        planes[i].invert();
      }
      r.setRenderTarget(null);
      if (first) measure("post", () => quad.render(r));
      else quad.render(r);
      first = false;
    },
    dispose() {
      target.dispose();
      quad.dispose();
      effect.dispose();
    },
  };
}
