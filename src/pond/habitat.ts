import * as T from "three";
import { random, tau } from "../model";
import { Basin, level, weeds } from "./basin";
import type { Environment } from "../environment";

// 水下层只负责入射光与材质。出射衰减在水面按实际光程处理，潜水调试才启用镜头雾。
export function habitat(
  scene: T.Scene,
  floor: T.Mesh<T.BufferGeometry, T.Material>,
  basin: Basin,
  env: Environment,
  fleck: T.Texture,
  ripple: T.Texture,
  pads: T.Group,
) {
  const r = random(8733);
  const uniforms = {
    grain: { value: fleck },
    flowMap: { value: ripple },
    sun: { value: new T.Vector3() },
    beam: { value: new T.Color() },
    ambient: { value: new T.Color() },
    current: { value: new T.Vector4() },
    opt: { value: new T.Vector4() },
  };
  const materials = new Set<T.Material>();
  function material(kind: string) {
    const m = new T.ShaderMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      defines: { [kind]: 1 },
      uniforms,
      vertexShader: `
  varying vec3 wp,n,c;
  #ifdef SOIL
  attribute vec3 zone; varying vec3 habitat;
  #endif
  uniform vec4 current;
  #ifdef REED
   attribute vec2 flex;
  #endif
  void main(){
   wp=position;n=normal;c=color;
   #ifdef SOIL
   habitat=zone;
   #endif
   #ifdef USE_INSTANCING
    wp=(instanceMatrix*vec4(wp,1.)).xyz;
    n=mat3(instanceMatrix)*n;
    c*=instanceColor;
   #endif
   #ifdef REED
    float pulse=sin(.82*current.x+1.44*wp.z+flex.y)+.45*sin(1.36*current.x+wp.x*3.1);
    wp.xz+=flex.x*flex.x*(vec2(.014,.004)*pulse+current.yz*.008);
   #endif
   gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
  }`,
      fragmentShader: `
  varying vec3 wp,n,c;
  uniform sampler2D grain,flowMap;
  #ifdef SOIL
  varying vec3 habitat;
  #endif
  uniform vec4 current,opt;
  uniform vec3 sun,ambient,beam;
  void main(){
   vec2 p=wp.xz;
   float d=max(0.,-.61-wp.y);
   vec3 a=c,normal=normalize(n);
   #ifdef SOIL
    vec3 grain0=texture2D(grain,p*.87).rgb;
    float gravel=texture2D(flowMap,p*.31).r;
    float fine=texture2D(grain,p*4.2).r;
    float sand=(grain0.r+fine)*.5;
    a*=clamp(.5+1.5*sand,.48,1.34)*(.74+gravel*.54);
    normal=normalize(normal+vec3(grain0.r-.28,0.,fine-.35)*.46);
   #endif
   #ifdef STONE
    float patches=texture2D(grain,p*1.38+wp.y).g;
    a=mix(a,a*vec3(.52,.75,.31),smoothstep(.16,.58,patches+normal.y*.16));
    a*=.52+.48*smoothstep(-.35,.64,normal.y);
   #endif
   #ifdef REED
    normal=faceforward(normal,wp-cameraPosition,normal);
   #endif
   float incident=max(0.,dot(normal,sun));
   vec3 light=ambient*(.77+.23*normal.y)+beam*incident*exp(-d*.92);
   if(current.w>.01){
     vec2 u=(p+sun.xz*d*.67)*.49;
     float v=texture2D(flowMap,u+current.x*.009).r;
     float w=texture2D(flowMap,u.yx*1.38-current.x*.013).g;
     float strand=1.-smoothstep(.01,.095,abs(v+w-1.09));
     light+=beam*current.w*exp(-d*1.54)*incident*(.37*strand-.044);
   }
   vec3 rgb=a*light;
   if(opt.y>.5)rgb=mix(rgb,vec3(.038,.112,.092)*(.3+ambient.y),1.-exp(-.34*length(wp-cameraPosition)));
   if(opt.x==1.)rgb=mix(vec3(.75,.58,.18),vec3(.004,.023,.13),smoothstep(0.,3.4,d));
   #ifdef SOIL
   if(opt.x==2.){
     rgb=mix(vec3(.31,.18,.09),vec3(.028,.095,.23),smoothstep(.32,1.9,d));
     rgb=mix(rgb,vec3(.07,.53,.12),habitat.x);
     rgb=mix(rgb,vec3(.62,.36,.05),habitat.y);
   }
   if(opt.x>0.5 && (habitat.z<.0 || d<=.0))rgb*=.1;
   if(opt.x>0.5 && abs(habitat.z)<.11)rgb=vec3(.73,.59,.22);
   #endif
   if(opt.x==3.){
    #ifdef STONE
     rgb=vec3(1.,.2,.04);
    #elif defined(SOIL)
     rgb=abs(habitat.z)<.09?vec3(.73,.59,.22):vec3(.013,.08,.07);
    #else
     rgb=vec3(.013,.08,.07);
    #endif
   }
   gl_FragColor=vec4(rgb,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`,
    });
    materials.add(m);
    return m;
  }
  const colors = floor.geometry.attributes.color,
    pos = floor.geometry.attributes.position;
  const tmp = new T.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      local = basin.blocks(x, z);
    let ao = 0;
    if (local)
      for (const s of local)
        ao = Math.max(
          ao,
          1 -
            ((x - s.x - 0.02) / (s.rx + 0.18)) ** 2 -
            ((z - s.z - 0.02) / (s.rz + 0.18)) ** 2,
        );
    tmp
      .fromBufferAttribute(colors, i)
      .multiplyScalar((1 - 0.72 * ao) * (0.81 + 0.22 * r()));
    colors.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  floor.material.dispose();
  floor.material = material("SOIL");
  const geo = new T.SphereGeometry(1, 9, 6),
    ones = new Float32Array(geo.attributes.position.count * 3).fill(1);
  geo.setAttribute("color", new T.BufferAttribute(ones, 3));
  // 贴底砾石很小，单独共用一份低面数球网格。硬障碍保留原来的轮廓。
  const gravel = new T.SphereGeometry(1, 6, 4);
  gravel.setAttribute(
    "color",
    new T.BufferAttribute(
      new Float32Array(gravel.attributes.position.count * 3).fill(1),
      3,
    ),
  );
  const rock = material("STONE");
  let stone = new T.InstancedMesh(geo, rock, basin.solids.length);
  stone.count = 0;
  scene.add(stone);
  const dummy = new T.Object3D();
  function pebble(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    b: number,
    color: number,
    yaw = 0,
    tilt = 0,
  ) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(tilt, yaw, 0);
    dummy.scale.set(w, h, b);
    dummy.updateMatrix();
    stone.setMatrixAt(stone.count, dummy.matrix);
    stone.setColorAt(
      stone.count++,
      tmp.setHex(color).multiplyScalar(0.58 + r() * 0.67),
    );
  }
  for (const s of basin.solids) {
    if (s.kind !== "wood")
      pebble(
        s.x,
        s.y,
        s.z,
        s.rx,
        s.ry,
        s.rz,
        s.kind === "bank" ? 0x95846a : 0x87745e,
      );
  }
  const wood = basin.solids.filter((s) => s.kind === "wood");
  const dark = rock;
  for (let j = 0; j < wood.length; j += 22) {
    const nodes = wood.slice(j, j + 22);
    const path = new T.CatmullRomCurve3(
      nodes.map((s) => new T.Vector3(s.x, s.y, s.z)),
    );
    const g = new T.TubeGeometry(path, 21, 1, 8),
      p = g.attributes.position;
    const tint = [],
      v = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
      const k = Math.floor(i / 9),
        s = nodes[k];
      v.fromBufferAttribute(p, i)
        .sub(path.points[k])
        .multiplyScalar(s.rx * (0.86 + 0.14 * r()))
        .add(path.points[k]);
      p.setXYZ(i, v.x, v.y, v.z);
      tint.push(0.148 + r() * 0.04, 0.082, 0.036);
    }
    g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
    scene.add(new T.Mesh(g, dark));
  }
  stone = new T.InstancedMesh(gravel, rock, 67 * 24);
  stone.count = 0;
  scene.add(stone);
  for (let j = 0; j < 67; j++) {
    const a = -3 + r() * 11,
      b = -3 - r() ** 2 * 3.6;
    for (let i = 0; i < 24; i++) {
      const x = a + (r() - 0.5) * 1.06,
        z = b + (r() - 0.5) * 0.47,
        y = basin.bottom(x, z),
        s = 0.004 + r() ** 3 * 0.046;
      if (y > level - 0.028) continue;
      pebble(
        x,
        y,
        z,
        s,
        s * 0.56,
        s * 0.77,
        [0x544738, 0x896745, 0xb29c7d, 0x766b58][i % 4],
        r() * tau,
        r() * 0.61,
      );
    }
  }
  // 每片长叶是一条独立弯曲的渐尖带，根部的形变权重为零。
  const points: number[] = [],
    tints: number[] = [],
    flex: number[] = [],
    indices: number[] = [];
  function ribbon(
    x: number,
    z: number,
    h: number,
    angle: number,
    w: number,
    stem = false,
  ) {
    const root = basin.bottom(x, z) - 0.013,
      phase = r() * tau,
      d = Math.sin(angle),
      a = Math.cos(angle);
    const bend = h * (0.13 + 0.57 * r()),
      shade = 0.54 + r() * 0.52;
    const segments = stem ? 10 : 5;
    for (let j = 0; j <= segments; j++) {
      const t = j / segments,
        s = stem ? Math.sin(t * Math.PI) * 0.06 : t * t * bend;
      const left = points.length / 3;
      for (const side of [-1, 1]) {
        const off =
          w *
          side *
          (stem ? 1 : 0.11 + 0.89 * Math.sin(Math.pow(t, 0.64) * 2.94));
        points.push(x + s * a - d * off, root + t * h, z + s * d + a * off);
        const value = (0.25 + t * 0.72) * shade * (side === 1 ? 0.82 : 1.1);
        tints.push(value * 0.17, value * (stem ? 0.18 : 0.29), value * 0.043);
        flex.push(stem ? 0.34 * t : t * Math.min(1, h * 2.9), phase);
      }
      if (j) indices.push(left - 2, left, left - 1, left, left + 1, left - 1);
    }
  }
  for (let j = 0; j < 950; j++) {
    const x = -3.9 + 12.8 * r(),
      z = -3 - r() * 6.4,
      y = basin.bottom(x, z),
      d = level - y;
    if (r() > weeds(x, z, d) || basin.floor(x, z) > y + 0.04) continue;
    const h = Math.min(d * 0.74, 0.14 + r() * 0.45);
    for (let i = 0; i < 10; i++)
      ribbon(
        x + 0.09 * (r() - 0.5),
        z + 0.09 * (r() - 0.5),
        h * (0.45 + r() * 0.55),
        r() * tau,
        0.006 + 0.008 * r(),
      );
  }
  // 从浮叶实际三角面取叶柄连接点，沿实例变换换算到水域，避免给裁过的半簇补出悬空茎。
  const v = new T.Vector3(),
    mx = new T.Matrix4();
  for (const o of pads.children)
    if (o instanceof T.InstancedMesh) {
      const attr = o.geometry.attributes.position,
        idx = o.geometry.index;
      for (let j = 0; j < o.count; j++) {
        o.getMatrixAt(j, mx);
        const used: T.Vector3[] = [];
        for (let i = 0; i < (idx?.count ?? attr.count); i += 9) {
          v.fromBufferAttribute(attr, idx ? idx.getX(i) : i).applyMatrix4(mx);
          if (
            v.y > level + 0.012 ||
            used.some((u) => u.distanceToSquared(v) < 0.027)
          )
            continue;
          used.push(v.clone());
          ribbon(
            v.x,
            v.z,
            level - basin.bottom(v.x, v.z) + 0.015,
            r() * tau,
            0.004,
            true,
          );
        }
      }
    }
  const plants = new T.BufferGeometry();
  plants.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  plants.setAttribute("color", new T.Float32BufferAttribute(tints, 3));
  plants.setAttribute("flex", new T.Float32BufferAttribute(flex, 2));
  plants.setIndex(indices);
  plants.computeVertexNormals();
  scene.add(new T.Mesh(plants, material("REED")));
  // 水下检查机位独有的水面背光与浮叶背面。借用原几何，退出时只释放实例属性。
  const ceiling = new T.Mesh(
    new T.PlaneGeometry(63, 44),
    new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      vertexShader: `
 varying vec3 world;
 void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
      fragmentShader: `
 varying vec3 world;uniform sampler2D flowMap;uniform vec4 current;uniform vec3 ambient,beam,sun;
 void main(){
 vec3 look=normalize(world-cameraPosition);
 vec2 q=world.xz*.24;
 float m=texture2D(flowMap,q+current.x*.013).r+texture2D(flowMap,q.yx-current.x*.02).g;
 vec3 rgb=mix(vec3(.038,.112,.092)*(.3+ambient.y),ambient*vec3(.6,.89,.83)*(.32+.86*m)+beam*.45*pow(max(0.,dot(look,sun)),12.),smoothstep(.03,.78,look.y));
 gl_FragColor=vec4(rgb,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
    }),
  );
  ceiling.position.set(2, level + 0.008, -17);
  ceiling.rotation.x = -Math.PI / 2;
  scene.add(ceiling);
  const silhouettes = new T.Group();
  const underside = new T.MeshBasicMaterial({
    color: 0x243e16,
    side: T.DoubleSide,
  });
  for (const o of pads.children)
    if (o instanceof T.InstancedMesh) {
      const pad = new T.InstancedMesh(o.geometry, underside, o.count);
      pad.instanceMatrix.copy(o.instanceMatrix);
      pad.position.y = -0.015;
      silhouettes.add(pad);
    }
  scene.add(silhouettes);
  const mist = new T.Color();
  return {
    update(high: boolean, inside: boolean, caustic: boolean, debug: number) {
      ceiling.visible = silhouettes.visible = inside;
      const { sky, weather } = env;
      uniforms.sun.value.copy(sky.axis);
      uniforms.beam.value.copy(sky.light).multiplyScalar(sky.direct * 0.27);
      uniforms.ambient.value
        .setRGB(0.44, 0.52, 0.48)
        .multiplyScalar(sky.ambient * (1 - 0.83 * sky.dark));
      uniforms.current.value.set(
        env.time,
        weather.vector.x,
        weather.vector.y,
        caustic
          ? Math.max(0, sky.sun.y) * (high ? 2.2 : 1.4) * (1 - weather.rain)
          : 0,
      );
      uniforms.opt.value.set(debug, +inside, 0, 0);
      mist
        .setRGB(0.038, 0.112, 0.092)
        .multiplyScalar(0.3 + uniforms.ambient.value.g);
      scene.background = mist;
    },
    dispose() {
      silhouettes.removeFromParent();
      for (const child of silhouettes.children)
        (child as T.InstancedMesh).dispose();
      underside.dispose();
      ceiling.material.dispose();
      scene.traverse((o) => {
        if (o instanceof T.Mesh) o.geometry.dispose();
        if (o instanceof T.InstancedMesh) o.dispose();
      });
      materials.forEach((m) => m.dispose());
    },
  };
}
