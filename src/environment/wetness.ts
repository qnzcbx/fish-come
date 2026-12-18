import * as T from "three";
import type { Environment } from "./index";

// 在合批之后按户外材质接入。用世界位置再裁掉檐内与室内，书桌不共享这套材质。
export function weathering(scene: T.Scene, e: Environment) {
  const values = new T.Vector4(),
    sky = new T.Color();
  const used = new Set<T.Material>();
  function install(m: T.Material, kind: string) {
    if (used.has(m)) return;
    used.add(m);
    const prev = m.onBeforeCompile.bind(m),
      key = m.customProgramCacheKey();
    m.customProgramCacheKey = () => key + "-rain-" + kind;
    m.onBeforeCompile = (s, r) => {
      prev(s, r);
      // 只在庭院的太阳投影边缘淡出阴影，不改室内灯光、贴图精度和缓存。
      if (kind !== "wood") {
        s.fragmentShader = s.fragmentShader.replace(
          "#include <lights_fragment_begin>",
          T.ShaderChunk.lights_fragment_begin.replace(
            "directionalLightShadow.shadowIntensity,",
            "directionalLightShadow.shadowIntensity * yardShadow(vDirectionalShadowCoord[ i ]),",
          ),
        );
        s.fragmentShader =
          `
        float yardShadow(vec4 proj){
          vec2 edge=abs(proj.xy/proj.w-.5);
          return 1.-smoothstep(.365,.498,max(edge.x,edge.y));
        }
        ` + s.fragmentShader;
      }
      s.uniforms.moist = { value: values };
      s.uniforms.cloudLight = { value: sky };
      s.uniforms.gust = { value: e.weather.vector };
      const brush = kind === "bush" || kind === "grass";
      s.vertexShader =
        "varying vec3 yardPos; uniform vec4 moist;uniform vec2 gust;\n" +
        s.vertexShader.replace(
          "#include <begin_vertex>",
          `
 #include <begin_vertex>
 vec4 worldRoot=vec4(position,1.);
 #ifdef USE_INSTANCING
 worldRoot=instanceMatrix*worldRoot;
 #endif
 yardPos=(modelMatrix*worldRoot).xyz;
 ${
   brush
     ? `vec2 push=gust*max(0.,position.y)*(.017+.023*sin(moist.w*1.8-dot(yardPos.xz,vec2(.55,.23))));
 transformed+=transpose(mat3(instanceMatrix))*vec3(push.x,0.,push.y);`
     : ""
 }
 `,
        );
      const soil = kind === "soil";
      const factor =
        kind === "wood" ? 0.26 : kind === "stone" ? 0.43 : soil ? 0.39 : 0.115;
      s.fragmentShader =
        `
 varying vec3 yardPos;uniform vec4 moist;uniform vec3 cloudLight;
 ` +
        s.fragmentShader
          .replace(
            "#include <color_fragment>",
            `
 #include <color_fragment>
 vec2 yardDist=abs(yardPos.xz-vec2(3.,2.5))-vec2(3.6,3.07);
 float exposure=smoothstep(-.07,.22,max(yardDist.x,yardDist.y));
 if(abs(yardPos.x-1.1)<.82&&yardPos.z>5.&&yardPos.z<6.01)exposure*=.17;
 float waterFilm=exposure*moist.x;
 float pool=0.;
 ${
   soil
     ? `
 if(moist.y>.005&&exposure>0.){
 vec2 uvFilm=yardPos.xz;
 float nFilm=texture2D(map,uvFilm*.53).g-.49;
 float depression=max(0.,1.-min(length((uvFilm-vec2(.81,6.81))*vec2(1.17,2.12)),length((uvFilm-vec2(-1.87,3.59))*vec2(2.1,1.26))));
 float lowSpot=.18*sin(uvFilm.x*2.7+uvFilm.y*1.6)+.13*sin(uvFilm.y*5.6-uvFilm.x);
 float basin=depression+.64*nFilm+.086*sin(11.*uvFilm.x-6.*uvFilm.y)+.055*sin(41.*uvFilm.x)+lowSpot;
 float slope=length(vec2(dFdx(yardPos.y),dFdy(yardPos.y)))/max(.0001,length(dFdx(yardPos))+length(dFdy(yardPos)));
 pool=smoothstep(.81,1.04,basin+moist.y*.55)*smoothstep(.015,.23,moist.y)*(1.-smoothstep(.024,.14,slope))*exposure;
 }`
     : ""
 }
 diffuseColor.rgb*=1.-waterFilm*${factor}-.19*pool;
 `,
          )
          .replace(
            "#include <roughnessmap_fragment>",
            `
 #include <roughnessmap_fragment>
 roughnessFactor=mix(roughnessFactor,${kind === "stone" ? 0.22 : kind === "wood" ? 0.32 : 0.43},waterFilm);
 roughnessFactor=mix(roughnessFactor,.1,pool);
 `,
          )
          .replace(
            "#include <normal_fragment_maps>",
            `
 #include <normal_fragment_maps>
 ${
   soil
     ? `if(pool>.001){
 vec2 cell=yardPos.xz*4.;
 float wave=fract(moist.w*1.7+fract(sin(dot(floor(cell),vec2(17.2,35.6)))*173.2));
 vec2 dir=fract(cell)-.5;
 float phase=length(dir)-wave*.45;
 vec2 tilt=normalize(dir+vec2(.0001))*cos(phase*98.)*exp(-abs(phase)*16.)*(1.-wave)*moist.z;
 normal=normalize(mix(normal,mat3(viewMatrix)*vec3(.18*tilt.x,1.,.18*tilt.y),pool));
 }`
     : ""
 }
 `,
          )
          .replace(
            "#include <opaque_fragment>",
            `
 ${
   soil
     ? `float glancing=1.-max(dot(normal,normalize(vViewPosition)),.0);
 float poolVariation=.69+.27*sin(yardPos.x*10.+yardPos.z*7.)+.14*sin(yardPos.z*24.-yardPos.x*9.);
 outgoingLight=mix(outgoingLight,cloudLight*(.54+.45*glancing)*poolVariation,pool*(.12+.36*glancing));`
     : ""
 }
 #include <opaque_fragment>
 `,
          );
    };
  }
  const timber = scene.getObjectByName("timber")!;
  // 木台阶独用材质，保护使用同一木纹的室内家具。
  timber.traverse((o) => {
    if (!(o instanceof T.Mesh) || !o.material.userData.wood) return;
    const box = new T.Box3().setFromObject(o);
    if (box.max.z > 6.1) {
      o.material = o.material.clone();
      install(o.material, "wood");
    }
  });
  scene.getObjectByName("bankBench")?.traverse((o) => {
    if (o instanceof T.Mesh && o.material.userData.wood)
      install(o.material, "wood");
  });
  scene.getObjectByName("valley")!.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    const m = o.material;
    if (!m.isMeshLambertMaterial && !m.isMeshStandardMaterial) return;
    if (o.name === "shrubs" || o.name === "tufts")
      install(m, o.name === "shrubs" ? "bush" : "grass");
    else if (m.userData.ground) install(m, "soil");
    else if (o.name === "stones" || m.userData.shoreStone) install(m, "stone");
    else if (o instanceof T.InstancedMesh || m.alphaTest > 0)
      install(m, "leaf");
  });
  return () => {
    const w = e.weather;
    values.set(w.wet, w.pool, w.rain, e.time);
    sky.copy(e.sky.fog);
  };
}
