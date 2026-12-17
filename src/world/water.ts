import * as T from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { mesh, type P } from "../model";
import type { Kit } from "../rendering/palette";
export function lake(p: P, k: Kit) {
  const night = { value: 0 },
    time = { value: 0 };
  const sky = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { night, n: { value: k.fleck } },
    vertexShader: `
 varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 v;uniform float night;uniform sampler2D n;
 void main(){
 vec3 d=normalize(v);vec2 q=d.xz/(abs(d.y)+.05)*.19;
 float f=texture2D(n,q*.19).r*.63+texture2D(n,q*.54).r*.27+texture2D(n,q*1.3).r*.10;
 vec3 sky=mix(vec3(1.55,1.75,1.93),vec3(.084,.291,.75),smoothstep(.0,.192,d.y));
 vec3 c=mix(sky,vec3(2.35,2.24,2.17),smoothstep(.51,.67,f));
 gl_FragColor=vec4(mix(c,c*vec3(.007,.019,.052),night),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  mesh(p, new T.SphereGeometry(197, 48, 32), sky).castShadow = false;
  const water = new Reflector(new T.PlaneGeometry(120, 44), {
    textureWidth: 1024,
    textureHeight: 576,
    multisample: 0,
  });
  water.position.set(1, -0.61, -23);
  water.rotation.x = -Math.PI / 2;
  p.add(water);
  const mat = water.material as T.ShaderMaterial;
  Object.assign(mat.uniforms, { rip: { value: k.ripple }, night, time });
  mat.vertexShader =
    "varying vec2 q;" +
    mat.vertexShader.replace("vUv =", "q = position.xy; vUv =");
  mat.fragmentShader =
    "varying vec2 q; uniform sampler2D rip; uniform float night,time;" +
    mat.fragmentShader.replace(
      /vec4 base =[^;]+;\s*gl_FragColor =[^;]+;/,
      `
 vec2 a=q*vec2(.046,.19);
 float w=texture2D(rip,a+time*.004).r*.64+texture2D(rip,a*1.72-time*.009).r*.36-.5;
 vec3 col=texture2D(tDiffuse,clamp(vUv.xy/vUv.w+vec2(.006,.047)*w,.001,.999)).rgb;
 vec3 light=mix(vec3(1.),vec3(.011,.029,.08),night);
 gl_FragColor=vec4(col*vec3(.53,.595,.545)+light*(vec3(.037,.074,.06)+.19*w+2.8*smoothstep(.254,.32,w)),1.);`,
    );
  const update = water.onBeforeRender,
    last = new T.Matrix4();
  const lastPos = new T.Vector3(),
    lastLook = new T.Quaternion();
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
    update.apply(this, args);
  };
  return {
    water,
    time,
    setNight(n: boolean) {
      night.value = Number(n);
      dirty = true;
    },
    updates: () => count,
    invalidate() {
      dirty = true;
    },
  };
}
