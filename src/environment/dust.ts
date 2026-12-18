import * as T from "three";
import type { Environment } from "./index";
import { random } from "../model";

// 两组点共享一个绘制批次，窗前微尘只在日照区域出现，夜间光点局限于水岸。
export function dust(scene: T.Scene, e: Environment) {
  const g = new T.BufferGeometry(),
    p = [],
    r = random(853);
  for (let i = 0; i < 152; i++) {
    if (i < 132)
      p.push(0.71 + 2.48 * r(), 0.93 + r() * 1.15, 0.13 + 1.13 * r());
    else p.push(-4 + r() * 13, -0.42 + r() * 0.47, -2.54 + r() * 0.52);
  }
  g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  const a = new T.Vector4();
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { a: { value: a } },
    vertexShader: `
 uniform vec4 a;varying vec4 ink;
 void main(){
 vec3 p=position;float i=float(gl_VertexID),v=sin(i*32.11);
 float t=i+a.x*(.48+.23*v);
 bool bug=p.y<0.;
 p+=vec3(cos(t),sin(t*.73),cos(t*.4))*(bug?.17:.064+a.w*.13);
 if(bug)p.y+=.1;else p.z+=a.w*.18;
 vec4 pos=modelViewMatrix*vec4(p,1.);
 gl_Position=projectionMatrix*pos;
 gl_PointSize=bug?clamp(22./max(.1,-pos.z),2.,10.):clamp(2.9/max(.1,-pos.z),1.,3.);
 float beam=smoothstep(.48,1.,sin(p.x*5.+p.z*2.-p.y*3.+a.x*.18));
 ink=bug?vec4(.86,1.,.34,a.z*pow(max(0.,sin(t*2.6)),8.)):vec4(1.,.83,.58,.24*beam*a.y);
 }`,
    fragmentShader: `varying vec4 ink;void main(){float f=1.-smoothstep(.05,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(ink.rgb,ink.a*f*f);}`,
  });
  const points = new T.Points(g, m);
  points.name = "窗前微尘与岸草萤光";
  scene.add(points);
  return {
    update(open: number) {
      a.set(
        e.time,
        Math.max(0, 1 - e.sky.dark * 2) * e.sky.direct * 0.25,
        e.sky.dark * (1 - e.weather.rain),
        open,
      );
      points.visible = a.y > 0.06 || a.z > 0.42;
    },
    dispose() {
      points.removeFromParent();
      g.dispose();
      m.dispose();
    },
  };
}
