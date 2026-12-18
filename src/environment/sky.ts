import * as T from "three";
import type { Environment } from "./index";
export function atmosphere(e: Environment, noise: T.Texture) {
  const a = e.sky;
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      zenith: { value: a.zenith },
      horizon: { value: a.horizon },
      sunDir: { value: a.sun },
      moonDir: { value: a.moon },
      n: { value: noise },
      air: { value: new T.Vector4() },
      glow: { value: new T.Vector2() },
    },
    vertexShader: `varying vec3 v;void main(){v=position-cameraPosition;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
 varying vec3 v;
 uniform vec3 sunDir,moonDir,zenith,horizon;
 uniform vec4 air;uniform vec2 glow;uniform sampler2D n;
 float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 void main(){
 vec3 d=normalize(v);float y=max(.0,d.y);
 vec2 p=d.xz/(y+.115);
 vec2 a=p*.065+air.xy,b=p*.12+air.xy*1.76;
 float u=texture2D(n,a).r*.72+texture2D(n,a*2.31).r*.28;
 float f=texture2D(n,b).r*.61+texture2D(n,b*2.31).r*.26+texture2D(n,b*5.9).r*.13;
 float dark=air.z,cover=air.w;
 float density=smoothstep(.601-.27*cover,.73-.27*cover,f);
 float veil=smoothstep(.55-.18*cover,.72-.18*cover,u);
 float light=max(0.,dot(d,sunDir)),luna=max(0.,dot(d,moonDir));
 vec3 c=mix(horizon,zenith,smoothstep(.0,.42,y));
 float amber=exp(-abs(sunDir.y)*5.);
 c*=1.07+.61*(1.-dark);
 c+=mix(vec3(1.,.8,.56),vec3(1.,.29,.054),amber)*(pow(light,17.)*.67+pow(light,380.)*2.5+smoothstep(.99992,.99998,light)*14.)*(1.-dark);
 c+=vec3(.58,.74,1.)*dark*(.16*pow(luna,190.)+2.3*smoothstep(.99995,.999975,luna));
 vec2 star=d.xz/(.8+y)*280.;
 float sparkle=step(.993,hash(floor(star)))*(1.-smoothstep(.03,.33,length(fract(star)-.5)));
 c+=vec3(.56,.68,1.)*sparkle*dark*smoothstep(.015,.22,y);
 vec3 cloud=mix(vec3(1.48,1.52,1.56),vec3(.205,.241,.28),cover);
 cloud=mix(cloud,mix(zenith,horizon,.56),dark);
 cloud*=.62+.54*smoothstep(.34,.61,f)+.31*veil;
 cloud+=vec3(1.,.49,.22)*amber*(.35+.93*light)*(1.-cover)*(1.-dark);
 c=mix(c,cloud,clamp(.38*veil+.91*density+.41*cover,0.,1.));
 c=mix(c,horizon,glow.x*(1.-smoothstep(.0,.4,y))*.56);
 gl_FragColor=vec4(c+glow.y*vec3(.62,.75,1.)*(.44+u),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  return {
    mat,
    update() {
      mat.uniforms.air.value.set(
        -e.weather.offset.x * 0.00036,
        -e.weather.offset.y * 0.00036,
        a.dark,
        a.cloud,
      );
      mat.uniforms.glow.value.set(a.mist, a.flash);
    },
  };
}
