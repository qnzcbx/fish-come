import * as T from "three";
// 训练服用贴身材质分区，分界按静止坐标计算，避免按四边面分色造成锯齿。
export function training() {
  const material = new T.MeshStandardMaterial({
    color: 0xe5daca,
    roughness: 0.92,
    side: T.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 restPoint;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n restPoint=position;",
      );
    shader.fragmentShader =
      "varying vec3 restPoint;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
 #include <color_fragment>
 float x=abs(restPoint.x), y=restPoint.y, z=restPoint.z;
 float hole=length(vec2(x*1.07,(y-1.572)*.85))-.096;
 float width=.16-.044*smoothstep(1.31,1.50,y);
 float edge=min(min(hole,width-x),1.558-y);
 float tank=1.-smoothstep(-.001,.001,-edge);
 float strap=1.-smoothstep(.003,.006,edge);
 float hem=.986+.01*cos(x*22.);
 float fold=.046*sin(104.*y+19.*x)*exp(-pow(abs(y-1.1)*8.,2.));
 vec3 knit=vec3(.39,.37,.34)*(1.-.28*strap+fold);
 float shorts=min(y-.695,hem-y);
 if(y<hem) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.078,.069,.064)*(.82+.18*smoothstep(.012,.016,shorts)),smoothstep(-.001,.001,shorts));
 else diffuseColor.rgb=mix(diffuseColor.rgb,knit,tank);
 `,
      );
  };
  return material;
}
