import * as T from "three";

// 绑定点只在本机内存中使用。矩阵按三行保存，避免把辅助骨的非均匀缩放及剪切分解丢失。
export type SkinRows = {
  offsets: ArrayLike<number>;
  jointIds: ArrayLike<number>;
  weights: ArrayLike<number>;
};
export function skinPalette(count: number) {
  const rows = new Float32Array(count * 12);
  const texture = new T.DataTexture(rows, 3, count, T.RGBAFormat, T.FloatType);
  const limit = { value: 12 };
  const pool = new Map<T.Material, T.Material>();
  const attr = (i: number) => "attribute vec4 fj" + i + ", fw" + i + ";\n";
  // 首组和后两组共用一次归一化。比较 4 / 8 项时只裁尾部，不改变原权重。
  const prefix =
    [0, 1, 2].map(attr).join("") +
    `
    uniform highp sampler2D fTransforms;
    uniform int fLimit;
    mat4 fSkin(){
      vec4 a=vec4(0.),b=a,c=a;
      float total=0.;
      ${[0, 1, 2]
        .map(
          (i) => `
        ${i ? "if(fLimit>" + 4 * i + " && fw" + i + ".x>0.)" : ""} {
          for(int k=0;k<4;k++){
            float w=fw${i}[k];
            if(w>0.){
              int j=int(fj${i}[k]);
              a+=w*texelFetch(fTransforms,ivec2(0,j),0);
              b+=w*texelFetch(fTransforms,ivec2(1,j),0);
              c+=w*texelFetch(fTransforms,ivec2(2,j),0);
              total+=w;
            }
          }
        }`,
        )
        .join("")}
      return transpose(mat4(a/total,b/total,c/total,vec4(0.,0.,0.,1.)));
    }
  `;
  function material(src: T.Material, ease = false) {
    const found = pool.get(src);
    if (found) return found;
    const m = src.clone();
    // 克隆材质时 Three.js 不会复制编译回调，须将纸样缝线和领下遮蔽与 F 蒙皮串联。
    const base = src.customProgramCacheKey();
    m.customProgramCacheKey = () =>
      (ease ? "fish-f-cloth" : "fish-f-multi") + base;
    m.onBeforeCompile = (shader, renderer) => {
      src.onBeforeCompile.call(m, shader, renderer);
      shader.uniforms.fTransforms = { value: texture };
      shader.uniforms.fLimit = limit;
      shader.vertexShader =
        (ease ? "attribute vec3 fEase;\n" : "") +
        prefix +
        shader.vertexShader
          .replace("void main() {", "void main() { mat4 fMatrix=fSkin();")
          .replace(
            "#include <skinnormal_vertex>",
            "objectNormal=transpose(inverse(mat3(fMatrix)))*objectNormal;",
          )
          .replace(
            "#include <skinning_vertex>",
            "transformed=(fMatrix*vec4(transformed,1.)).xyz" +
              (ease ? "+fEase" : "") +
              ";",
          );
    };
    pool.set(src, m);
    return m;
  }
  function attach(g: T.BufferGeometry, skin: SkinRows) {
    const n = g.attributes.position.count;
    if (skin.offsets.length !== n + 1) throw Error("顶点和蒙皮行数不符");
    let bytes = 0;
    for (let group = 0; group < 3; group++) {
      const joints = new Uint16Array(n * 4),
        weights = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        const start = skin.offsets[i],
          end = skin.offsets[i + 1];
        if (end <= start || end - start > 12) throw Error("骨骼影响超出 1–12");
        for (let j = 0; j < 4; j++) {
          const k = start + 4 * group + j;
          if (k >= end) break;
          if (skin.jointIds[k] >= count || !(skin.weights[k] >= 0))
            throw Error("蒙皮数据无效");
          joints[4 * i + j] = skin.jointIds[k];
          weights[4 * i + j] = skin.weights[k];
        }
      }
      g.setAttribute("fj" + group, new T.BufferAttribute(joints, 4));
      g.setAttribute("fw" + group, new T.BufferAttribute(weights, 4));
      bytes += joints.byteLength + weights.byteLength;
    }
    return bytes;
  }
  return {
    attach,
    material,
    rows,
    limit,
    update(matrices: ArrayLike<number>, k: number) {
      if (![4, 8, 12].includes(k)) throw Error("未知的蒙皮影响上限");
      limit.value = k;
      rows.set(matrices);
      texture.needsUpdate = true;
    },
    dispose() {
      texture.dispose();
      for (const m of pool.values()) m.dispose();
      pool.clear();
    },
  };
}

// 在选定的接触点或审核样本上独立重放着色器，不为实时绘制回读整张皮肤。
export function skinPoint(
  out: T.Vector3,
  p: ArrayLike<number>,
  s: SkinRows,
  i: number,
  m: ArrayLike<number>,
  limit = 12,
) {
  const x = p[3 * i],
    y = p[3 * i + 1],
    z = p[3 * i + 2];
  let u = 0,
    v = 0,
    w = 0,
    sum = 0;
  for (
    let k = s.offsets[i];
    k < Math.min(s.offsets[i + 1], s.offsets[i] + limit);
    k++
  ) {
    const b = s.jointIds[k] * 12,
      t = s.weights[k];
    u += t * (m[b] * x + m[b + 1] * y + m[b + 2] * z + m[b + 3]);
    v += t * (m[b + 4] * x + m[b + 5] * y + m[b + 6] * z + m[b + 7]);
    w += t * (m[b + 8] * x + m[b + 9] * y + m[b + 10] * z + m[b + 11]);
    sum += t;
  }
  return out.set(u / sum, v / sum, w / sum);
}
