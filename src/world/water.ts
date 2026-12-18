import { begin } from "../startup/trace";
import { ripples, waves } from "../environment/ripples";
import { atmosphere } from "../environment/sky";
import type { Environment } from "../environment";
import * as T from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { mesh, type P } from "../model";
import type { Kit } from "../rendering/palette";
export function lake(p: P, k: Kit, env: Environment) {
  const night = { value: 0 },
    time = { value: 0 };
  const air = atmosphere(env, k.fleck);
  const sky = air.mat;
  mesh(p, new T.SphereGeometry(197, 48, 32), sky).castShadow = false;
  const water = new Reflector(new T.PlaneGeometry(120, 44), {
    textureWidth: 1024,
    textureHeight: 576,
    multisample: 0,
  });
  water.position.set(1, -0.61, -23);
  water.rotation.x = -Math.PI / 2;
  p.add(water);
  const impact = ripples(),
    weather = { value: new T.Vector4() };
  const haze = { value: new T.Vector4() };
  const mat = water.material as T.ShaderMaterial;
  // 透射目标只绘制水下层，反射相机从不访问该层。相机近远面由主视图提供。
  const optics = {
    below: { value: null as T.Texture | null },
    waterDepth: { value: null as T.DepthTexture | null },
    viewport: { value: new T.Vector4() },
    clarity: { value: new T.Vector4(0, 1, 1, 0) },
    transmission: { value: new T.Vector4() },
    skyTint: { value: new T.Color() },
  };
  Object.assign(mat.uniforms, {
    ...optics,
    events: { value: impact.events },
    meta: { value: impact.meta },
    total: impact.total,
    weather,
    haze,
    rip: { value: k.ripple },
    night,
    time,
  });
  mat.vertexShader =
    "varying vec2 q;" +
    mat.vertexShader.replace("vUv =", "q = position.xy; vUv =");
  mat.fragmentShader =
    "varying vec2 q; uniform vec4 haze;uniform sampler2D rip; uniform float night,time;" +
    "uniform sampler2D below,waterDepth;uniform vec4 viewport,clarity,transmission;uniform vec3 skyTint;" +
    waves +
    mat.fragmentShader.replace(
      /vec4 base =[^;]+;\s*gl_FragColor =[^;]+;/,
      `
 vec2 wp=vec2(q.x+1.,-23.-q.y);
 vec2 a=q*vec2(.046,.19)+weather.xy*.002;
 float detail=1.-smoothstep(7.,26.,length(cameraPosition.xz-wp));
 vec2 rippleNormal=disturbance(wp,detail);
 float w=texture2D(rip,a+time*.004).r*.64+texture2D(rip,a*1.72-time*.009).r*.36-.5;
 w*=1.+.52*weather.z;
 vec3 col=texture2D(tDiffuse,clamp(vUv.xy/vUv.w+vec2(.006,.047)*w+vec2(.012,.034)*rippleNormal,.001,.999)).rgb;
 vec3 light=mix(vec3(1.),vec3(.011,.029,.08),night);
 vec3 surface=col*vec3(.53,.595,.545)+light*(vec3(.037,.074,.06)+.19*w+2.8*(1.-.96*weather.z)*smoothstep(.254,.32,w/(1.+.52*weather.z)));
 surface+=light*(.135+.34*weather.z)*pow(max(0.,dot(rippleNormal,vec2(.54,.82))),2.);
 if(clarity.x>0.001){
   vec2 uv=gl_FragCoord.xy/viewport.xy;
   float plane=1./gl_FragCoord.w;
   float range=length(cameraPosition-vec3(wp.x,-.61,wp.y));
   float mu=clamp((cameraPosition.y+.61)/range,0.,1.);
   float farZ=viewport.w,nearZ=viewport.z;
   float b=texture2D(waterDepth,uv).r;
   float ray=nearZ*farZ/(farZ-b*(farZ-nearZ));
   float path=max(0.,(ray-plane)*range/plane);
   // 浅水贴岸处折射收敛，遇到深度突变或屏幕边缘回到未偏移的像素。
   vec2 wave=vec2(texture2D(rip,a.yx+time*.007).g-.5,w)+rippleNormal*.83;
   vec2 du=wave*vec2(.014,.023)*clarity.z*smoothstep(.0,.29,path);
   vec2 offset=clamp(uv+du,.001,.999);
   float shifted=texture2D(waterDepth,offset).r;
   float nextRay=nearZ*farZ/(farZ-shifted*(farZ-nearZ));
   float accept=smoothstep(.0,.06,nextRay-plane)*(1.-smoothstep(.19,.92,abs(nextRay-ray)));
   path=max(0.,(mix(ray,nextRay,accept)-plane)*range/plane);
   vec3 bed=texture2D(below,mix(uv,offset,accept)).rgb;
   vec3 extinction=vec3(1.83,1.27,1.52)*(.92+weather.z*.45+clarity.w);
   vec3 beer=exp(-extinction*path);
   vec3 bank=mix(vec3(.086,.123,.063),vec3(.018,.072,.061),smoothstep(.15,1.84,path));
   vec3 body=mix(bank*skyTint,bed,beer);
   float fresnel=.055+.945*pow(1.-mu,4.);
   float through=smoothstep(.16,.78,mu)*(1.-fresnel)*(.87-.23*weather.z);
   vec3 waterLight=max(surface-col*vec3(.53,.595,.545),vec3(0.));
   vec3 reflected=surface*clarity.y;
   vec3 result=mix(reflected,body,through*transmission.x)+waterLight*through*.27;
   // 两翼在几何边缘前融回远处的反射面，俯瞰时也不会露出矩形截面。
   float edge=abs(wp.x-2.);
   float amount=1.-smoothstep(16.,27.75,edge);
   if(transmission.y>.5){
     result=mix(bed,vec3(.012,.047,.037),smoothstep(26.,27.9,edge));
     amount=1.;
   }
   surface=mix(surface,result,clarity.x*amount);
 }
 float h=texture2D(rip,wp*.041-time*.002).g*.7+texture2D(rip,wp*.103+time*.001).g*.3;
 float mist=haze.a*smoothstep(1.,22.,-wp.y)*(.32+.75*h);
 gl_FragColor=vec4(mix(surface,haze.rgb,clamp(mist,0.,.78)),1.);`,
    );
  const update = water.onBeforeRender,
    last = new T.Matrix4();
  const lastPos = new T.Vector3(),
    lastLook = new T.Quaternion();
  let lastDark = -1,
    lastCover = -1;
  let dirty = true,
    rendered = -1,
    count = 0;
  // 贴岸时让风动进入倒影。转头或大步移动优先，桌前静止不刷新。

  // 大水面的包围球延伸到屋后。先用窗洞及分段水面做保守检查，背向池塘时保留缓存。
  const frustum = new T.Frustum(),
    projection = new T.Matrix4();
  const windowBox = new T.Box3(
    new T.Vector3(0.39, 0.81, -0.23),
    new T.Vector3(3.41, 2.74, 0),
  );
  const strips = Array.from(
    { length: 12 },
    (_, i) =>
      new T.Box3(
        new T.Vector3(-59 + 10 * i, -0.62, -45),
        new T.Vector3(-49 + 10 * i, -0.6, -1),
      ),
  );
  water.onBeforeRender = function (...args) {
    const cam = args[2];
    const elapsed = time.value - rendered;
    const near = cam.position.z < -0.48 && cam.position.z > -6;
    const changed = !last.equals(cam.matrixWorld);
    if (!dirty) {
      const urgent =
        cam.position.distanceToSquared(lastPos) > 0.013 ||
        cam.quaternion.angleTo(lastLook) > 0.055;
      if (
        !urgent &&
        !(changed && elapsed >= (near ? 0.048 : 0.083)) &&
        !(near && elapsed >= 0.16)
      )
        return;
    }
    const { x, y, z } = cam.position;
    frustum.setFromProjectionMatrix(
      projection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
    );
    if (
      x > 0 &&
      x < 6 &&
      z > 0 &&
      z < 5 &&
      y > 0 &&
      y < 3 &&
      !frustum.intersectsBox(windowBox)
    )
      return;
    if (!strips.some((box) => frustum.intersectsBox(box))) return;
    lastPos.copy(cam.position);
    lastLook.copy(cam.quaternion);
    rendered = time.value;
    count++;
    last.copy(cam.matrixWorld);
    dirty = false;
    const end = count === 1 ? begin("water") : undefined;
    update.apply(this, args);
    end?.();
  };
  return {
    water,
    optics,
    time,
    emitRipple: impact.emitRipple,
    history: impact.history,
    leaf: (x: number, z: number) =>
      impact.emitRipple({ x, z }, 0.28, 0.69, 1.47, "leaf"),
    setNight(n: number) {
      air.update();
      const w = env.weather;
      impact.update(time.value);
      weather.value.set(w.offset.x, w.offset.y, w.rain, w.ripples);
      const f = env.sky.fog;
      haze.value.set(f.r, f.g, f.b, env.sky.mist);
      if (
        Math.abs(lastDark - n) > 0.025 ||
        Math.abs(lastCover - env.sky.cloud) > 0.035 ||
        time.value - rendered > 5
      ) {
        lastDark = n;
        lastCover = env.sky.cloud;
        dirty = true;
      }
      night.value = n;
    },
    updates: () => count,
    invalidate() {
      dirty = true;
    },
  };
}
