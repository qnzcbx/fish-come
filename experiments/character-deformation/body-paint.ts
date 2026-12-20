import * as T from "three";

export const painted = (style: string) =>
  style === "paint" || style === "paintGrid";

// 在 F 原身体三角形上着色。所有分界取绑定姿势，不读当前世界坐标，弯肘和转肩时才不会滑动。
export function bodyPaint(bone: (key: string) => T.Vector3, grid: boolean) {
  const mat = new T.MeshStandardMaterial({ roughness: 0.86 });
  const elbow = bone("lowerarm_l");
  const arm = bone("hand_l").clone().sub(elbow).normalize();
  const neck = bone("neck_01");
  mat.customProgramCacheKey = () => "paint-F-" + Number(grid);
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      paintNeck: { value: neck },
      paintElbow: { value: elbow },
      paintAxis: { value: arm },
      paintWaist: { value: bone("spine_02").y - 0.017 },
      paintSkin: { value: new T.Color(0xd39e7b) },
      paintShirt: { value: new T.Color(0xe7d9c8) },
      paintPants: { value: new T.Color(0x736658) },
    });
    s.vertexShader =
      `varying vec3 paintRest;
` +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      paintRest = position;`,
      );
    s.fragmentShader =
      `
      varying vec3 paintRest;
      uniform vec3 paintNeck, paintElbow, paintAxis;
      uniform vec3 paintSkin, paintShirt, paintPants;
      uniform float paintWaist;
      float paintedEdge(float d) {
        float w = max(fwidth(d)*0.58, 0.0002);
        return smoothstep(-w,w,d);
      }
    ` +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
      {
        vec3 p = paintRest;
        p.x = abs(p.x);
        float waist = p.y-paintWaist;
        float cuff = dot(p-paintElbow,paintAxis)-0.064;
        float arm = smoothstep(0.22,0.30,p.x);
        float neckline = p.y-paintNeck.y + 0.021 + 0.39*(p.z-paintNeck.z) - 3.2*p.x*p.x;
        float edge = mix(neckline,cuff,arm);
        float cloth = 1.0-paintedEdge(edge);
        float upper = max(arm,paintedEdge(waist));
        float facing = 1.0-0.15*paintedEdge(edge+mix(0.008,0.014,arm));
        float band = (1.0-arm)*(1.0-paintedEdge(abs(waist+0.016)-0.016));
        vec3 dye = mix(paintPants, paintShirt * facing, upper)*(1.0-0.39*band);
        ${
          grid
            ? `
          // 绑定空间每 30 mm 一线，只显示沿表面有梯度的方向。
          vec3 coord = paintRest / 0.030;
          vec3 fw = max(fwidth(coord),vec3(0.0001));
          vec3 lines = (1.0-smoothstep(vec3(0.09),vec3(1.02),abs(fract(coord+0.5)-0.5)/fw))
                       * smoothstep(vec3(0.001),vec3(0.012),fw)
                       * (1.0-smoothstep(vec3(0.25),vec3(0.55),fw));
          float ink = max(max(lines.x,lines.y),lines.z);
          dye = mix(dye, mix(vec3(0.56,0.63,0.61),vec3(0.035,0.14,0.13),upper),0.54*ink);
        `
            : ""
        }
        diffuseColor.rgb = mix(paintSkin,dye,cloth);
      }`,
      );
  };
  return mat;
}
