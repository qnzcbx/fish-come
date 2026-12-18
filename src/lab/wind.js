import { sampleWind } from "../environment/weather";

// 仅标本室保留 05.A-R1 的高度、离轴权重和固定垂直分量，用同一几何与风场作对照。
export const original = `
vec3 legacy(vec3 point,vec3 wp,float breeze){
  float r=length(point.xz);
  vec2 old=vec2(min(1.,pow(max(0.,point.y-.8),2.)*.038+r*r*.095)*smoothstep(0.,1.,point.y),
    min(1.,r*.49)*smoothstep(0.,1.7,point.y));
    float delay = dot(wp.xz,vec2(.54,.23));
    float t=breeze-delay;
    float surge=.73+.26*sin(.58*t);
    float roll=sin(1.41*t)*old.x + .5*sin(2.82*t-.6*wp.y)*old.y;
    float ripple=sin(6.3*t+dot(point,vec3(6.,2.,5.)))*flex.w;
    vec3 wind=surge*(vec3(.043*flow.x,.006,.043*flow.y)*roll+vec3(.009,.014,.006)*ripple*length(flow));

  return wind;
}
`;
export function compareWind(skin) {
  const mode = { value: 1 },
    debug = { value: 0 },
    windTime = { value: 0 };
  for (const m of [skin.bark, skin.leaves]) {
    const setup = m.onBeforeCompile;
    m.onBeforeCompile = (shader, renderer) => {
      setup(shader, renderer);
      Object.assign(shader.uniforms, { mode, debug, windTime });
      shader.vertexShader = shader.vertexShader
        .replace(
          "void main() {",
          original +
            `
         uniform float mode,debug,windTime;
         varying float rigidity;
         void main() {`,
        )
        .replace(
          "vec3 breezeOffset=canopy(objectNormal);",
          `
        vec3 wp=(modelMatrix*vec4(position,1.)).xyz;
        vec3 breezeOffset;
        if(mode<.5)breezeOffset=legacy(position,wp,windTime);
        else breezeOffset=canopy(objectNormal);
        rigidity=mode<.5?min(1.,.038*pow(max(0.,position.y-.8),2.)+.095*dot(position.xz,position.xz)):min(1.,.68*sqrt(3.3*dot(flex.xyz,vec3(1.)))+.38*flex.w);
        `,
        );
      shader.fragmentShader =
        "varying float rigidity; uniform float debug;\n" +
        shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `
      if(debug>.5){
        vec3 cold=mix(vec3(.018,.064,.152),vec3(.025,.38,.26),smoothstep(0.,.33,rigidity));
        vec3 warm=mix(vec3(.98,.48,.06),vec3(.96,.052,.009),smoothstep(.65,1.,rigidity));
        outgoingLight=mix(cold,warm,smoothstep(.31,.65,rigidity))*(.68+.32*abs(normal.z));
      }
      #include <opaque_fragment>
      `,
        );
    };
  }
  return {
    mode,
    debug,
    update(t) {
      skin.time.value = windTime.value = t;
      sampleWind(
        skin.flow.value,
        t,
        Number(document.getElementById("strength").value),
        Number(document.getElementById("angle").value),
      );
    },
  };
}
