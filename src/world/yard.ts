import * as T from "three";
import { group, random, tau, type P } from "../model";
import type { Kit } from "../rendering/palette";
import { boulders, hedge, ground, pathDist, roots, shore } from "../walk/site";

// 四通道分别记录通行磨损、树根积叶、散叶、墙边积叶。由同一条小径生成一次。
function masks() {
  const n = 256,
    data = new Uint8Array(n * n * 4);
  const fade = (x: number, a: number, b: number) =>
    1 - T.MathUtils.smoothstep(x, a, b);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = -8 + ((i + 0.5) * 20) / n,
        z = -5 + ((j + 0.5) * 20) / n,
        id = (j * n + i) * 4;
      const d = pathDist(x, z),
        noise =
          0.066 * Math.sin(x * 7 + Math.cos(z * 6)) +
          0.054 * Math.cos(z * 9 + x * 5) +
          0.031 * Math.sin(x * 17 + z * 23);
      const path = fade(d + noise, 0.17, 0.78);
      const root = Math.min(
        ...roots.map(
          ([a, b, s]) => Math.hypot((x - a - 0.14) * 0.9, z - b - 0.09) / s,
        ),
      );
      const wall = Math.max(Math.abs(x - 3) - 3.2, Math.abs(z - 2.5) - 2.7);
      const door = z > 5 ? 1 - fade(Math.abs(x - 1.1), 0.54, 0.96) : 1;
      const bank = fade(Math.abs(z + 2.3), 0.08, 0.79) * 0.36;
      data[id] = 255 * path;
      data[id + 1] = 255 * fade(root + noise * 1.6, 0.41, 1.13) * (1 - path);
      data[id + 2] =
        255 *
        Math.max(
          fade(root + noise, 0.6, 2.13),
          fade(wall, 0.12, 1.32) * door,
          fade(Math.abs(d - 0.65) + noise, 0, 0.46) * 0.65,
          bank,
        ) *
        (1 - path * 0.97);
      data[id + 3] = 255 * fade(wall + noise, 0.1, 0.86) * door * (1 - path);
    }
  const m = new T.DataTexture(data, n, n);
  m.magFilter = m.minFilter = T.LinearFilter;
  m.needsUpdate = true;
  return m;
}
export async function soil() {
  const leaf = await new T.TextureLoader().loadAsync(
    "/assets/vegetation/litter.webp",
  );
  leaf.colorSpace = T.SRGBColorSpace;
  leaf.flipY = false;
  const mask = masks(),
    enabled = { value: 1 };
  return {
    dispose() {
      mask.dispose();
      leaf.dispose();
    },
    enabled,
    coat(mat: T.MeshStandardMaterial) {
      mat.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, {
          litter: { value: leaf },
          zone: { value: mask },
          details: enabled,
        });
        s.vertexShader =
          "varying vec2 yard;\n" +
          s.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\nyard=position.xz;",
          );
        s.fragmentShader =
          `
 varying vec2 yard;
 uniform sampler2D litter, zone;
 uniform float details;
 vec4 leavesAt(vec2 uv,vec2 cell){
   return textureGrad(litter,cell+vec2(.002)+.496*fract(uv),.496*dFdx(uv),.496*dFdy(uv));
 }
 ` +
          s.fragmentShader.replace(
            "#include <map_fragment>",
            `
 #include <map_fragment>
 vec2 p=yard;
 vec2 area=(p+vec2(8.,5.))/20.;
 if(details>.5&&area.x>0.&&area.y>0.&&area.x<1.&&area.y<1.){
 vec4 m=texture2D(zone,area);
 vec3 speck=texture2D(map,p*.35).rgb;
 float fine=texture2D(map,p*1.78).g;
 float worn=smoothstep(.07,.94,m.r+(speck.r-.56)*.61+(fine-.55)*.4);
 vec3 soil=vec3(.365,.237,.129)*(.33+.83*speck+.4*fine);
 vec3 base=diffuseColor.rgb*(.64+.58*speck.g);
 base=mix(base,soil,worn*(.85+.14*fine));
 vec4 roots=leavesAt(p*.53,vec2(0.,.5));
 vec4 loose=leavesAt(mat2(.56,.83,-.83,.56)*p*.49,vec2(.5,0.));
 vec2 w=abs(p-vec2(3.,2.5))-vec2(3.2,2.7);
 vec4 heap=leavesAt(vec2(clamp(.99-.28*max(w.x,w.y),.1,.993),
 (w.x>w.y?p.y:p.x)*.27),vec2(0.));
 base=mix(base,roots.rgb*.71,m.g);
 base=mix(base,heap.rgb*.84,m.a*heap.a);
 base=mix(base,loose.rgb*vec3(.46,.65,.58),loose.a*m.b*(.59+.24*sin(p.x*3.+p.y)));
 diffuseColor.rgb=mix(diffuseColor.rgb,base,details);
 }
 `,
          );
      };
    },
  };
}

export function yard(parent: P, k: Kit, sprays: T.Texture) {
  const g = group(parent, "understory"),
    rng = random(1396),
    obj = new T.Object3D();
  g.userData.budget = "yard";
  function batch(
    geo: T.BufferGeometry,
    mat: T.Material,
    max: number,
    name: string,
  ) {
    const mesh = new T.InstancedMesh(geo, mat, max);
    mesh.count = 0;
    mesh.name = name;
    mesh.receiveShadow = true;
    g.add(mesh);
    return (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      tint: T.Color,
      tilt = 0,
    ) => {
      obj.position.set(x, y, z);
      obj.rotation.set(tilt, rng() * tau, (rng() - 0.5) * 0.28);
      obj.scale.set(w, h, d);
      obj.updateMatrix();
      mesh.setMatrixAt(mesh.count, obj.matrix);
      mesh.setColorAt(mesh.count++, tint);
    };
  }
  const rock = batch(new T.IcosahedronGeometry(1, 0), k.stone, 670, "stones");
  for (const [x, z, s] of boulders)
    rock(
      x,
      ground(x, z) + 0.12 * s,
      z,
      s,
      s * 0.8,
      s * 0.9,
      new T.Color(0.55, 0.59, 0.47),
    );
  for (let i = 0; i < 1630; i++) {
    const x = rng() * 12 - 3,
      z = rng() * 10 - 2.4,
      d = pathDist(x, z);
    if (
      d > 0.81 ||
      (d < 0.25 && rng() > 0.23) ||
      (Math.abs(x - 1.1) < 0.68 && z > 5 && z < 6.19)
    )
      continue;
    const s = 0.009 + rng() ** 3 * 0.043;
    rock(
      x,
      ground(x, z),
      z,
      s,
      0.54 * s,
      s * 0.78,
      new T.Color().setScalar(0.37 + rng() * 0.54),
    );
  }
  // 高矮三排叶簇与坡面相交。每簇由斜向展开的枝梢组成，借用树木图集。
  const v = [],
    uv = [],
    index = [];
  for (let j = 0; j < 21; j++) {
    const a = j * 2.4,
      h = j / 21,
      rad = 0.46 * (1 - h * h),
      dx = Math.sin(a),
      dz = Math.cos(a),
      w = 0.38 + rng() * 0.12;
    const x = rad * dx,
      z = rad * dz,
      y = 0.15 + h * 0.78,
      lean = 0.45 * (1 - h) - 0.18;
    const col = (j % 3) + 1;
    for (const t of [0, 1])
      for (const side of [-1, 1]) {
        v.push(
          x + dz * w * side + dx * lean * t,
          y - 0.39 + t * 0.78,
          z - dx * w * side + dz * lean * t,
        );
        uv.push((col + (side + 1) / 2) * 0.25, 0.5 + t * 0.5);
      }
    const i = 4 * j;
    index.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const shrub = batch(
    geo,
    new T.MeshLambertMaterial({
      map: sprays,
      side: T.DoubleSide,
      alphaTest: 0.32,
      alphaToCoverage: true,
    }),
    450,
    "shrubs",
  );
  for (let i = 1; i < hedge.length; i++) {
    const [a, b] = hedge[i - 1],
      [c, d] = hedge[i],
      len = Math.hypot(c - a, d - b);
    for (let j = 0; j < len; j += 0.39 + rng() * 0.19)
      for (const row of [0, 1, 2]) {
        const off = row * 0.69 + rng() * 0.32 - 0.13;
        const x = a + ((c - a) * j - (d - b) * off) / len,
          z = b + ((d - b) * j + (c - a) * off) / len;
        if (z < shore(x) + 0.24) continue;
        const s = 0.6 + rng() * 0.53 + row * 0.13,
          h = (row === 0 ? 0.32 : row === 1 ? 0.74 : 1.36) + rng() * 0.59;
        // 门前外坡用低灌木衔接高差，保留从坡顶向下看台阶的视线。
        const height =
          z > 8
            ? T.MathUtils.lerp(
                0.54,
                h,
                T.MathUtils.smoothstep(Math.abs(x - 3.2), 1.7, 3.35),
              )
            : h;
        shrub(
          x,
          ground(x, z) - 0.04,
          z,
          s,
          height,
          s,
          new T.Color().setHSL(
            0.204 + 0.07 * rng(),
            0.31 + rng() * 0.36,
            0.14 + rng() * 0.18,
          ),
          0.61 * (rng() - 0.5),
        );
      }
  }
  return g;
}
