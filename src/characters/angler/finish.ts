import * as T from "three";
// 经纱、纬纱与少量粗纱共用一张可平铺小纹理。坐标已经在纸样阶段展开。
function cloth() {
  const n = 512,
    bytes = new Uint8Array(n * n * 4);
  let seed = 1948;
  const random = () =>
    ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  const thread = Array.from({ length: n * 2 }, () => random());
  for (let i = 0; i < n * n; i++) {
    const x = i % n,
      y = (i / n) | 0;
    const c = Math.min(
      255,
      217 +
        31 * (thread[x] + thread[y + n] - 1) +
        44 * (random() - 0.5) +
        9 * Math.cos(x * 1.57) +
        7 * Math.sin(y * 2.09) +
        (thread[x] > 0.94 ? 17 : 0) +
        (thread[y + n] > 0.95 ? 16 : 0),
    );
    bytes.set([c, c, c, 255], i * 4);
  }
  const map = new T.DataTexture(bytes, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}
export function finish() {
  const map = cloth();
  return (m: T.SkinnedMesh) => {
    if (m.name === "Shirt")
      m.material = (m.material as T.MeshStandardMaterial).clone();
    const mat = m.material as T.MeshStandardMaterial;
    if (/^[a-f\d]{6}$/i.test(mat.name)) mat.color.set("#" + mat.name);
    else mat.color.set(m.name === "Study" ? 0xdcd5ca : 0xd39e7b);
    if (/^(Crown|Ear|Neckline)/.test(m.name)) mat.color.set(0xead9c8);
    if (m.name === "TrainingShorts") {
      mat.color.set(0x665f5c);
      mat.map = mat.bumpMap = map;
      mat.bumpScale = 0.00019;
    }
    if (m.name !== "ShirtNeck" && /^(Pants|Shirt)/.test(m.name)) {
      mat.map = mat.bumpMap = map;
      mat.bumpScale = 0.00076;
      mat.roughness = 0.91;
    }
    // 第二套 UV 记录纸样到袖窿的距离。沿静止裁片走线，接缝跟随蒙皮与修正形变。
    if (m.name === "Shirt" && m.geometry.hasAttribute("uv1")) {
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader =
          "#ifndef USE_UV1\nattribute vec2 uv1;\n#endif\nvarying vec4 vTailor; varying float vFold;\n" +
          shader.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\n vFold=uv1.y; vTailor=vec4(uv1.x, position*1000.);",
          );
        shader.fragmentShader =
          "varying vec4 vTailor; varying float vFold;\n" +
          shader.fragmentShader.replace(
            "#include <color_fragment>",
            `#include <color_fragment>
        float d=vTailor.x, x=abs(vTailor.y), y=vTailor.z, z=vTailor.w;
        float shoulder = abs(z-16.)+(1.-smoothstep(1450.,1484.,y))*50.+(1.-smoothstep(65.,87.,x))*50.+smoothstep(2.,12.,d)*50.;
        float yoke = abs(y-(1450.-.00065*x*x))+smoothstep(-42.,-30.,z)*70.+smoothstep(0.,10.,d)*50.;
        float seam=min(abs(d-4.)+30.*(1.-smoothstep(1335.,1380.,y)),min(shoulder,yoke));
        float aa=clamp(fwidth(seam)*.55,.38,2.);
        float stitch=1.-smoothstep(.48-aa,.9+aa,seam);
        float edge=1.-smoothstep(.48-aa,.9+aa,abs(seam-2.8));
        diffuseColor.rgb *= (1. - .21*stitch + .085*edge)*(1.-.32*vFold);`,
          );
      };
    }
    if (m.name === "Arms") {
      const a = m.geometry.attributes,
        colors = new Float32Array(a.position.count * 3);
      const joints = m.skeleton.bones.map((b) =>
          b.getWorldPosition(new T.Vector3()),
        ),
        blush = new T.Color(0xc37b64),
        nail = new T.Color(0xf0b8a3);
      const p = new T.Vector3(),
        c = new T.Color();
      for (let i = 0; i < a.position.count; i++) {
        p.fromBufferAttribute(a.position, i);
        const name = m.skeleton.bones[a.skinIndex.getX(i)].name;
        const d = /^D(\d)(\d)/.exec(name);
        c.set(0xd5a587);
        if (d) {
          const v = joints[a.skinIndex.getX(i)];
          c.lerp(blush, 0.52 * Math.exp(-Math.pow(v.distanceTo(p) / 0.012, 2)));
          if (
            d[2] === "3" &&
            Math.abs(p.x) > Math.abs(v.x) + 0.002 &&
            p.y < v.y - 0.009
          )
            c.lerp(nail, 0.86);
        }
        c.toArray(colors, 3 * i);
      }
      m.geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      mat.color.set(0xffffff);
      mat.vertexColors = true;
    }
    mat.roughness = 0.86;
    mat.side = T.DoubleSide;
  };
}
