import { sectors } from "./sectors";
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
 if(m.g>0.) base=mix(base,leavesAt(p*.53,vec2(0.,.5)).rgb*.71,m.g);
 if(m.b>0.){vec4 loose=leavesAt(mat2(.56,.83,-.83,.56)*p*.49,vec2(.5,0.));
 base=mix(base,loose.rgb*vec3(.46,.65,.58),loose.a*m.b*(.59+.24*sin(p.x*3.+p.y)));}
 if(m.a>0.){ vec2 w=abs(p-vec2(3.,2.5))-vec2(3.2,2.7);
 vec4 heap=leavesAt(vec2(clamp(.99-.28*max(w.x,w.y),.1,.993),
 (w.x>w.y?p.y:p.x)*.27),vec2(0.));
 base=mix(base,heap.rgb*.84,m.a*heap.a);}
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
      if (mesh.count === max) throw Error(name + " 实例超过容量");
      mesh.setMatrixAt(mesh.count, obj.matrix);
      mesh.setColorAt(mesh.count++, tint);
    };
  }
  const rock = batch(new T.IcosahedronGeometry(1, 0), k.stone, 920, "stones");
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
  // 内侧为低矮、向外舒展的枝梢，林下随坡稀疏布置幼灌木。下层偏暖，叶尖受天光。
  const v: number[] = [],
    uv: number[] = [],
    index: number[] = [],
    colors: number[] = [],
    normals: number[] = [];
  for (let j = 0; j < 12; j++) {
    const a = j * 2.4,
      h = j / 12,
      dx = Math.sin(a),
      dz = Math.cos(a);
    const spread = 0.47 * (1 - h) + 0.05,
      col = 1 + (j % 3);
    const w = 0.23 + rng() * 0.12,
      lum = 0.59 + rng() * 0.29;
    for (const t of [0, 1])
      for (const side of [-1, 1]) {
        const d = spread * (0.32 + t * 0.97),
          y = -0.065 + h * 0.39 + t * (0.41 + h * 0.32);
        v.push(dx * d + dz * w * side, y, dz * d - dx * w * side);
        uv.push((col + (side + 1) * 0.5) * 0.25, 0.5 + t * 0.5);
        normals.push(dx * 0.51, 0.72 + h * 0.25, dz * 0.51);
        const light = lum * (0.33 + h * 0.3 + t * 0.71);
        colors.push(light * (0.92 + 0.21 * t), light, light * 0.92);
      }
    const i = j * 4;
    index.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  }
  const geo = new T.BufferGeometry();
  for (const [key, data] of Object.entries({
    position: v,
    uv,
    color: colors,
    normal: normals,
  }))
    geo.setAttribute(
      key,
      new T.Float32BufferAttribute(data, key === "uv" ? 2 : 3),
    );
  geo.setIndex(index);
  const leaves = new T.MeshLambertMaterial({
    map: sprays,
    side: T.DoubleSide,
    alphaTest: 0.39,
    alphaToCoverage: true,
    vertexColors: true,
  });
  leaves.onBeforeCompile = (s) => {
    // 双面薄叶的背光透射随主光变化，保留夜间色温。
    s.fragmentShader = s.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
    #if NUM_DIR_LIGHTS > 0
      outgoingLight+=diffuseColor.rgb*directionalLights[0].color*vec3(.12,.14,.085)*(.55+.45*max(0.,-dot(normal,directionalLights[0].direction)));
    #endif
    #include <opaque_fragment>`,
    );
  };
  const bush = batch(geo, leaves, 1250, "shrubs");
  const blades: number[] = [],
    fade: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4,
      x = Math.sin(a),
      z = Math.cos(a),
      s = 0.24 + rng() * 0.6;
    for (const side of [-1, 1])
      blades.push(
        0.19 * x + 0.021 * z * side,
        -0.09,
        0.19 * z - 0.021 * x * side,
      );
    blades.push(x * s, 0.56 + rng() * 0.55, z * s);
    fade.push(0.21, 0.26, 0.12, 0.21, 0.26, 0.12, 1.25, 1.12, 0.75);
  }
  const grass = new T.BufferGeometry();
  grass.setAttribute("position", new T.Float32BufferAttribute(blades, 3));
  grass.setAttribute("color", new T.Float32BufferAttribute(fade, 3));
  grass.computeVertexNormals();
  const tuft = batch(
    grass,
    new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true }),
    3200,
    "tufts",
  );
  const leafTint = (warm: number) =>
    new T.Color(
      0.48 + 0.35 * warm,
      0.61 + rng() * 0.39,
      0.75 + 0.59 * (1 - warm),
    );
  function clump(x: number, z: number, w: number, h: number, warm: number) {
    bush(
      x,
      ground(x, z) - 0.04,
      z,
      w,
      h,
      w * (0.63 + 0.42 * rng()),
      leafTint(warm),
      (rng() - 0.5) * 0.52,
    );
  }
  const field = (x: number, z: number) =>
    0.5 +
    0.27 * Math.sin(x * 1.31 + z * 0.42) +
    0.23 * Math.cos(z * 1.87 - x * 0.73);
  for (let i = 1; i < hedge.length; i++) {
    const [a, b] = hedge[i - 1],
      [c, d] = hedge[i],
      len = Math.hypot(c - a, d - b);
    for (let j = 0; j < len; j += 0.36 + rng() * 0.4) {
      const off = rng() * 0.45 - 0.21,
        x = a + ((c - a) * j - (d - b) * off) / len,
        z = b + ((d - b) * j + (c - a) * off) / len;
      if (z < shore(x) + 0.21) continue;
      const f = field(x, z),
        scale = 0.56 + 0.5 * rng(),
        gap = f < 0.24;
      if (gap || rng() < 0.11) {
        const s = 0.23 + rng() * 0.44;
        rock(
          x,
          ground(x, z) + s * 0.12,
          z,
          s,
          s * (0.54 + rng() * 0.5),
          s * 0.87,
          new T.Color(0.74, 0.79, 0.63),
        );
      }
      clump(
        x,
        z,
        scale * (0.72 + 0.51 * f),
        (0.36 + f * f * 1.39) * (0.76 + rng() * 0.51),
        f,
      );
      if (!gap && rng() < 0.74)
        clump(
          x - ((d - b) * 0.59) / len,
          z + ((c - a) * 0.59) / len,
          scale * 1.29,
          0.62 + f * rng() * 1.69,
          1 - f,
        );
    }
  }
  // 用散布的林下斑块跨过碰撞线，留出回看入口和朝水面观察的视廊。
  for (let i = 0; i < 560; i++) {
    const x = rng() * 31 - 13,
      z = rng() * 19 - 2.25;
    if (Math.max(Math.abs(x - 2) - 6.95, z - 8.9) < 0.35) continue;
    const f = field(x, z),
      lane = z > 8 && Math.abs(x - 3.2) < 1.95;
    if (!lane && rng() < 0.19 + f * 0.87) {
      const w = 0.42 + rng() * 1.22;
      clump(x, z, w, 0.46 + rng() * 1.36 + f * 0.39, f);
      if (f > 0.67)
        clump(x - 0.43, z + 0.36, w * 0.71, 0.4 + rng() * 0.59, 1 - f);
    }
    if (rng() < 0.14 && !lane) {
      const s = 0.27 + 0.76 * rng();
      rock(
        x,
        ground(x, z),
        z,
        s,
        s * 0.79,
        s * 0.85,
        new T.Color(0.74, 0.77, 0.65),
      );
    }
    for (let k = 0; k < 4 + f * 5; k++) {
      const a = x + rng() * 1.64 - 0.82,
        b = z + rng() * 1.64 - 0.82;
      if (b < -2.13 || pathDist(a, b) < 0.9) continue;
      const h = 0.11 + rng() ** 2 * 0.41;
      tuft(
        a,
        ground(a, b),
        b,
        0.15 + rng() * 0.29,
        h,
        0.28,
        new T.Color().setHSL(
          0.17 + 0.09 * rng(),
          0.31 + 0.31 * rng(),
          0.18 + 0.19 * rng(),
        ),
      );
    }
  }
  // 屋后把林下灌丛向纵深铺开。较高的树丛留在后排，侧向的小簇穿插到前方。
  for (let i = 0; i < 104; i++) {
    const x = -6 + rng() * 18,
      z = 10.25 + rng() * 5.9;
    const f = field(x, z);
    const height =
      z < 12.25 && Math.abs(x - 3.2) < 2.4 ? 0.68 + f * 0.51 : 1.22 + f * 1.07;
    clump(x, z, 1.08 + rng() * 0.95, height * (0.84 + rng() * 0.46), f);
    if (f > 0.42)
      clump(x + 0.49, z - 0.67, 0.78 + rng() * 0.54, height * 0.61, 1 - f);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 51; i++) {
      const x = 2 + side * (8.82 + rng() * 4.1),
        z = -0.84 + rng() * 12.3;
      const f = field(x, z);
      clump(x, z, 1 + rng() * 0.89, 0.98 + f * 1.38, f);
    }
  }
  for (const part of [...g.children])
    if (part instanceof T.InstancedMesh) sectors(part, 8);
  return g;
}
