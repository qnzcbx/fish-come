import * as T from "three";
import type { Environment } from "./index";
import { random } from "../model";
import { floor, rocks, roots } from "../walk/site";

// 世界坐标里的固定采样域覆盖院子和池塘。相机只改变可见度，不参与落点计算。
export function precipitation(scene: T.Scene, e: Environment) {
  const r = random(973),
    w = e.weather;
  const air = new T.Vector4(),
    light = new T.Vector4();
  const uniforms = {
    air: { value: air },
    light: { value: light },
    breeze: { value: w.vector },
    drift: { value: w.offset },
  };
  const vertex = `
 uniform vec4 air,light;uniform vec2 breeze,drift;
 attribute vec4 seed;
 varying vec4 ink;
 void main(){
 float age=air.x;
 vec3 p=position;
 float tail=float(gl_VertexID%2);
 float amount=air.y;
 #ifdef DRIPS
  float progress=fract(age*seed.w+seed.x);
  float rate=seed.y<.5?air.z:air.w;
  float duration;
  float depth=p.y-seed.z;
  duration=min(.98,sqrt(2.*depth/9.81)*seed.w);
  float u=min(1.,progress/duration);
  float d=u*u*depth;
  p.y-=d;
  p.xz+=.009*breeze*u;
  p.y+=min(d,tail*(.018+.055*u+step(.72,rate)*.28*step(seed.y,.125)));
  amount=step(progress,duration)*smoothstep(.004,.28,rate)*smoothstep(seed.x*.78,seed.x*.78+.12,rate)*.67;
 #elif defined(SPLASH)
  float u=fract(age*seed.w+seed.x);
  p.xz+=vec2(cos(seed.y),sin(seed.y))*u*.067;
  p.y+=.002+(.045+.05*seed.z)*4.*u*(1.-u);
  gl_PointSize=clamp(3.8/length(p-cameraPosition),1.,3.);
  amount*=.53*(1.-u);
 #else
  float h=mod(p.y-age*(4.1+seed.y*3.1),10.);
  p.y=h-.61;
  p.xz=mod(p.xz+.59*drift,vec2(42.,54.))-vec2(18.,34.);
  float distanceToEye=length(p-cameraPosition);
  float farFade=1.-smoothstep(13.,23.,distanceToEye);
  float len=(.052+.116*seed.z)*(.6+amount*.64);
  // 屋顶斜面与门廊小雨棚下都排除。斜雨越过屋檐后仍保留整段遮挡。
  vec2 roof=abs(p.xz-vec2(3.,2.5));
  if((roof.x<3.65&&roof.y<3.12&&p.y<4.88-.51*roof.y)||
    (abs(p.x-1.1)<.87&&abs(p.z-5.6)<.51&&p.y<2.66)){
    gl_Position=vec4(3.,3.,3.,1.);ink=vec4(0.);return;
  }
  p+=tail*vec3(-.085*breeze.x,1.,-.085*breeze.y)*len;
  amount=(.055+.183*seed.x)*(.46+amount*.7)*farFade*smoothstep(.16,.83,distanceToEye);
 #endif
 ink=vec4(light.rgb,amount*light.w);
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`;
  function batch(
    name: string,
    mode: string,
    n: number,
    generate: () => number[],
  ) {
    const points = mode === "SPLASH",
      copies = points ? 1 : 2;
    const v = new Float32Array(3 * n * copies),
      s = new Float32Array(4 * n * copies);
    for (let i = 0; i < n; i++) {
      const a = generate();
      for (let j = 0; j < (points ? 1 : 2); j++) {
        const offset = i * copies + j;
        for (let k = 0; k < 3; k++) v[3 * offset + k] = a[k];
        for (let k = 0; k < 4; k++) s[4 * offset + k] = a[3 + k];
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(v, 3));
    g.setAttribute("seed", new T.BufferAttribute(s, 4));
    const mat = new T.ShaderMaterial({
      uniforms,
      defines: mode ? { [mode]: 1 } : {},
      transparent: true,
      depthWrite: false,
      vertexShader: vertex,
      fragmentShader: `
 varying vec4 ink;
 void main(){
 gl_FragColor=ink;
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
    });
    const o = points ? new T.Points(g, mat) : new T.LineSegments(g, mat);
    o.name = name;
    o.frustumCulled = false;
    o.renderOrder = 1;
    scene.add(o);
    return o;
  }
  const rain = batch("雨幕", "", 54000, () => [
    r() * 42,
    r() * 10,
    r() * 54,
    r(),
    r(),
    r(),
    0,
  ]);
  const drops = batch("檐滴与叶尖", "DRIPS", 260, () => {
    const tree = r() < 0.33,
      side = r() < 0.5 ? -1 : 1,
      root = roots[Math.floor(r() * roots.length)];
    let x = 3 + (r() - 0.5) * 7.14,
      z = 2.5 + side * 3.087,
      y = 3.02;
    if (tree) {
      x = root[0] + r() - 0.5;
      z = root[1] + r() - 0.5;
      y = 1.85 + r() * 1.48;
    } else if (side === 1 && Math.abs(x - 1.1) < 0.84) {
      z = 6.01;
      y = 2.27;
    }
    return [
      x,
      y,
      z,
      r(),
      tree ? 0.75 : r() * 0.49,
      Math.max(-0.61, floor(x, z)),
      0.21 + 0.73 * r(),
    ];
  });
  const spray = batch("雨脚", "SPLASH", 1050, () => {
    let x = -5 + 14 * r(),
      z = -2.45 + 12 * r();
    if (Math.abs(x - 3) < 3.64 && Math.abs(z - 2.5) < 3.1)
      z = -0.63 - r() * 1.73;
    if (r() < 0.18) {
      x = 0.49 + 1.22 * r();
      z = 6.025 + 0.134 * r();
    }
    let y = floor(x, z);
    if (r() < 0.14) {
      const rock = rocks[Math.floor(r() * rocks.length)];
      x = rock.x;
      z = rock.z;
      y = floor(x, z) + rock.h - 0.086;
    }
    return [x, y, z, r(), 6.28 * r(), r(), 1.7 + r() * 2.3];
  });
  return {
    update(high: boolean) {
      air.set(e.time, w.rain, w.drain, w.wet * 0.35);
      const v = 1 - 0.76 * e.sky.dark + e.sky.flash;
      light.set(0.65 * v, 0.79 * v, 0.9 * v, high ? 1 : 0.76);
      rain.visible = w.rain > 0.003;
      drops.visible = w.drain > 0.005 || w.wet > 0.045;
      spray.visible = w.rain > 0.05;
      rain.geometry.setDrawRange(
        0,
        2 * Math.floor((high ? 54000 : 31000) * Math.pow(w.rain, 0.76)),
      );
      spray.geometry.setDrawRange(0, Math.floor((high ? 1050 : 570) * w.rain));
    },
    dispose() {
      for (const o of [rain, drops, spray]) {
        o.removeFromParent();
        o.geometry.dispose();
        o.material.dispose();
      }
    },
  };
}
