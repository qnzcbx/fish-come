import * as T from "three";
import {
  batch,
  box,
  cyl,
  group,
  lathe,
  mesh,
  oval,
  random,
  tube,
} from "../model";
import { level } from "../walk/site";
import { pole, Tackle } from "./physics";

const V = T.Vector3,
  up = new V(0, 1, 0),
  tau = Math.PI * 2;
const material = (color: number, roughness = 0.52, metalness = 0.04) =>
  new T.MeshStandardMaterial({ color, roughness, metalness });
function grain(carbon: boolean) {
  const n = 128,
    data = new Uint8Array(n * n * 4),
    rng = random(7421);
  for (let i = 0; i < n * n; i++) {
    const x = i % n,
      y = Math.floor(i / n),
      s = ((x >> 3) + (y >> 3)) % 2 ? x : y;
    const a = carbon
      ? 176 + 28 * Math.sin((s * 3.14) / 4) + 17 * Math.cos(s * Math.PI)
      : 204 + 39 * rng() + 11 * Math.sin(0.49 * y + 2 * Math.sin(x * 0.15));
    data.set([a, a, a, 255], i * 4);
  }
  const map = new T.DataTexture(data, n, n);
  map.generateMipmaps = true;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}
function handle(root: T.Group) {
  const leather = material(0x734331, 0.78),
    brass = material(0xb39458, 0.36, 0.64),
    rim = material(0x302d27),
    red = material(0x742e23);
  leather.map = leather.bumpMap = grain(false);
  leather.bumpScale = 0.00009;
  leather.map.repeat.set(2, 7);
  // 缠带的搭接边沿周向升高一个螺距，两端切平、压入铜箍。
  const profile: number[][] = [[0, 0.013]];
  for (let j = -1; j < 18; j++)
    for (const [dr, dy] of [
      [-0.32, 0],
      [0, 0.08],
      [0.04, 0.17],
      [0, 0.91],
      [-0.18, 0.975],
    ])
      profile.push([0.014 + dr * 0.001, 0.016 + (j + dy) * 0.016]);
  profile.push([0, 0.296]);
  const g = lathe(root, leather, profile, 0, 0, 0, 40).geometry;
  const { position: p, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) {
    const y = T.MathUtils.clamp(p.getY(i) + uv.getX(i) * 0.016, 0.016, 0.295);
    p.setY(i, y);
    uv.setY(i, y / 0.295);
  }
  g.computeVertexNormals();
  lathe(
    root,
    rim,
    [
      [0, 0],
      [0.01, 0],
      [0.014, 0.002],
      [0.015, 0.004],
      [0.015, 0.013],
      [0.014, 0.017],
      [0, 0.017],
    ],
    0,
    0,
    0,
    40,
  );
  cyl(root, brass, 0, 0.014, 0, 0.015, 0.005, 0.0142);
  cyl(root, brass, 0, -0.0001, 0, 0.0075, 0.0006);
  cyl(root, rim, 0, -0.0005, 0, 0.006, 0.0004);
  box(root, brass, 0, -0.0009, 0, 0.006, 0.0005, 0.00085);
  lathe(
    root,
    rim,
    [
      [0, 0.293],
      [0.0142, 0.293],
      [0.01435, 0.301],
      [0.012, 0.312],
      [0.008, 0.323],
      [0.0064, 0.331],
      [0, 0.331],
    ],
    0,
    0,
    0,
    40,
  );
  for (const [y, r, h] of [
    [0.295, 0.0146, 0.002],
    [0.301, 0.0144, 0.001],
    [0.328, 0.0077, 0.003],
    [0.367, 0.0066, 0.001],
    [0.372, 0.0066, 0.002],
  ])
    cyl(root, brass, 0, y, 0, r, h);
  cyl(root, red, 0, 0.345, 0, 0.00658, 0.028);
  // 以黄铜细丝嵌一条鱼形纹。
  for (const sign of [-1, 1])
    tube(
      root,
      brass,
      [
        [sign * 0.002, 0.335, 0.0063],
        [0, 0.339, 0.00657],
        [sign * 0.0017, 0.347, 0.0064],
        [0, 0.354, 0.0066],
      ],
      0.00031,
      12,
      6,
    );
  box(root, rim, -0.012, 0.525, 0, 0.009, 0.18, 0.004, 0.001);
  for (let i = 0; i < 9; i++)
    box(root, brass, -0.012, 0.449 + i * 0.002, 0, 0.011, 0.00055, 0.0047);
  for (const y of [0.429, 0.611]) {
    box(root, brass, -0.014, y, 0, 0.032, 0.003, 0.006, 0.001);
    cyl(root, rim, -0.031, y, 0, 0.0034, 0.009);
  }
  batch(root);
  // 预装线板的绕线层随放线减薄，收线时逆向复原。
  const coil = group(root, "winder", -0.019, 0.52, 0);
  const thread = material(0x94a595, 0.43);
  for (let i = 0; i < 8; i++) {
    const x = 0.004 + i * 0.00044;
    tube(
      coil,
      thread,
      [
        [x, -0.078, 0],
        [x, 0.078, 0],
        [0, 0.086, 0],
        [-x, 0.078, 0],
        [-x, -0.078, 0],
        [0, -0.086, 0],
        [x, -0.078, 0],
      ],
      0.00027,
      30,
      5,
    );
  }
  batch(coil);
  box(root, rim, -0.021, 0.294, 0, 0.03, 0.017, 0.008, 0.003);
  return { leather, coil };
}
// 远端四节共用一张动态网格。截面沿离散中心线的局部法平面移动，节口套箍与节管共用变形。
function blank(root: T.Group, t: Tackle) {
  const carbon = material(0xffffff, 0.37, 0.21);
  carbon.vertexColors = true;
  carbon.map = carbon.bumpMap = grain(true);
  carbon.bumpScale = 0.000024;
  const rings: number[][] = [],
    indices: number[] = [],
    colors: number[] = [],
    uv: number[] = [];
  const sides = 18;
  for (let j = 0; j < 4; j++) {
    const [l, , , r, d] = pole.sections[j];
    const start = rings.length;
    function ring(y: number, radius: number, color = 0x2b5045) {
      const i = rings.length;
      rings.push([j, y, radius]);
      const c = new T.Color(color);
      for (let a = 0; a <= sides; a++) {
        colors.push(c.r, c.g, c.b);
        uv.push(a / sides, y * 33);
        const k = i * (sides + 1) + a;
        if (i > start && a < sides)
          indices.push(
            k,
            k - sides - 1,
            k + 1,
            k + 1,
            k - sides - 1,
            k - sides,
          );
      }
    }
    ring(0, 0);
    for (let i = 0; i < 14; i++)
      ring(
        ((l - 0.055) * i) / 13,
        T.MathUtils.lerp(r, d, ((l - 0.055) * i) / (13 * l)) * 0.5,
        j % 2 ? 0x30483f : 0x29433a,
      );
    for (const [h, k, c] of [
      [0.051, 1.14, 0xd0a661],
      [0.048, 1.13, 0xe6c47a],
      [0.046, 1.12, 0x292722],
      [0.036, 1.13, 0x633026],
      [0.034, 1.15, 0xc9ab64],
      [0.032, 1.15, 0x252a25],
      [0.008, 1.17, 0x292b28],
      [0.006, 1.18, 0xe2bf72],
      [0.003, 1.16, 0xd6ab5e],
      [0, 1.1, 0x37372e],
    ])
      ring(l - h, d * k * 0.5, c);
    ring(l, d * 0.48);
    ring(l - 0.003, 0);
  }
  const geo = new T.BufferGeometry(),
    pos = new T.Float32BufferAttribute(new Float32Array(colors.length), 3),
    norm = pos.clone();
  geo.setAttribute("position", pos);
  geo.setAttribute("normal", norm);
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  const body = mesh(root, geo, carbon);
  geo.boundingSphere = new T.Sphere(new V(0, 0.527, 0), 0.57);
  const a = new V(),
    b = new V(),
    center = new V(),
    normal = new V(),
    q = new T.Quaternion();
  const radial = Array.from(
    { length: sides + 1 },
    (_, i) =>
      new V(Math.sin((i * tau) / sides), 0, Math.cos((i * tau) / sides)),
  );
  const offsets = new Float64Array(4);
  function update(inv: T.Quaternion) {
    body.frustumCulled = t.extension === 0;
    for (let i = 0; i < 4; i++) offsets[i] = t.offset(i);
    let k = 0;
    for (const [section, y, r] of rings) {
      const s = offsets[section] + y;
      t.at(s, center).sub(t.base).applyQuaternion(inv);
      t.at(s + 0.034, a)
        .sub(t.at(s - 0.034, b))
        .normalize()
        .applyQuaternion(inv);
      q.setFromUnitVectors(up, a);
      for (const v of radial) {
        normal.copy(v).applyQuaternion(q);
        norm.setXYZ(k, normal.x, normal.y, normal.z);
        normal.multiplyScalar(r).add(center);
        pos.setXYZ(k++, normal.x, normal.y, normal.z);
      }
    }
    norm.needsUpdate = pos.needsUpdate = true;
  }
  return { carbon, update };
}
// 水上和水下用同一组顶点和变换，按世界高度互补裁切，水下颜色走原透射缓冲。
function split(g: T.Group) {
  const below = g.clone();
  const pairs = new Map<T.Material, T.Material>(),
    day = { value: 1 };
  function clip(m: T.Material, wet: boolean) {
    m.customProgramCacheKey = () => (wet ? "submerged" : "dry");
    m.onBeforeCompile = (s) => {
      if (wet) {
        // 独立水下场景使用自定义光照，不含室内灯。为金属与漂漆补天空散射与水面方向光。
        s.uniforms.day = day;
        s.fragmentShader =
          "uniform float day;\n" +
          s.fragmentShader.replace(
            "#include <opaque_fragment>",
            `
 vec3 sky=normalize(mat3(viewMatrix)*vec3(-.36,1.,.18));
 float key=max(0.,dot(sky,normal));
 float gloss=pow(max(0.,dot(reflect(-sky,normal),normalize(vViewPosition))),15.);
 outgoingLight=(diffuseColor.rgb*(.45+key*1.6)+vec3(.51,.72,.65)*gloss+.021)*vec3(.67,.9,.8)*(.09+.91*day);
 #include <opaque_fragment>`,
          );
      }
      s.vertexShader =
        "varying float altitude;\n" +
        s.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\n altitude=(modelMatrix*vec4(position,1.)).y;",
        );
      s.fragmentShader =
        "varying float altitude;\n" +
        s.fragmentShader.replace(
          "#include <clipping_planes_fragment>",
          "#include <clipping_planes_fragment>\n if(altitude" +
            (wet ? ">=" : "<") +
            level +
            ")discard;",
        );
    };
  }
  below.traverse((o) => {
    if (!(o instanceof T.Mesh) || o.material.isShaderMaterial) return;
    const m = o.material;
    if (!pairs.has(m)) {
      const other = m.clone();
      pairs.set(m, other);
      clip(m, false);
      clip(other, true);
    }
    o.material = pairs.get(m);
  });
  return { below, pairs, day };
}
function nylon(t: Tackle) {
  const g = new T.BufferGeometry(),
    p = new T.Float32BufferAttribute(new Float32Array(70 * 6), 3),
    next = p.clone(),
    edge = new T.Float32BufferAttribute(new Float32Array(140), 1);
  const idx = [];
  for (let i = 0; i < 70; i++) {
    const k = i * 2;
    edge.setX(k, -1);
    edge.setX(k + 1, 1);
    if (i) idx.push(k - 2, k - 1, k, k, k - 1, k + 1);
  }
  g.setIndex(idx);
  g.setAttribute("position", p);
  g.setAttribute("neighbor", next);
  g.setAttribute("side", edge);
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: {
      sun: { value: 1 },
      water: { value: level },
      wet: { value: 0 },
      height: { value: 720 },
    },
    vertexShader: `attribute vec3 neighbor; attribute float side;uniform float height;
 varying float edge,alt,strength;
 void main(){
 vec4 a=modelViewMatrix*vec4(position,1.),b=modelViewMatrix*vec4(neighbor,1.);
 vec2 d=b.xy*a.z-a.xy*b.z;
 vec2 n=vec2(-d.y,d.x)/max(length(d),1.e-7);
 float w=clamp(.00025*height/max(-a.z,.1),.12,1.6);
 a.xy+=n*side*(.68+w*.53)*(-a.z)*2./(height*projectionMatrix[1][1]);
 gl_Position=projectionMatrix*a;alt=position.y;edge=side;
 strength=(.39+.36*w)*(.75+.23*abs(n.x));}`,
    fragmentShader: `uniform float sun,water,wet; varying float edge,alt,strength;
 void main(){
 if((alt<water)!=(wet>.5)) discard;
 gl_FragColor=vec4(vec3(.73,.81,.72)*(.1+.9*sun),strength*(1.-smoothstep(.2,1.,abs(edge))));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  return {
    g,
    m,
    update() {
      for (let i = 0; i <= t.end; i++) {
        const v = t.nodes[i],
          b = t.nodes[Math.min(i + 1, t.end)],
          a = t.nodes[Math.max(0, i - 1)];
        for (let j = 2 * i; j < 2 * i + 2; j++) {
          p.setXYZ(j, v.x, v.y, v.z);
          next.setXYZ(j, v.x + b.x - a.x, v.y + b.y - a.y, v.z + b.z - a.z);
        }
      }
      p.needsUpdate = next.needsUpdate = true;
      g.setDrawRange(0, t.end * 6);
    },
  };
}
function rig(t: Tackle) {
  const air = new T.Group(),
    float = group(air, "float"),
    lead = group(air, "sinker"),
    hook = group(air, "hook");
  const graphite = material(0x211e19),
    gold = material(0xb79045, 0.36, 0.47),
    steel = material(0x827e70, 0.32, 0.68),
    lacquer = material(0xf4da76, 0.34),
    red = material(0xef4216, 0.35),
    body = material(0x93502c, 0.29);
  red.emissive.setHex(0xaa2908);
  lacquer.emissive.setHex(0xa07632);
  cyl(float, graphite, 0, 0.032, 0, 0.00115, 0.084);
  for (const y of [-0.008, 0.008])
    oval(float, graphite, 0, y, 0, 0.0027, 0.004, 0.0027, 10);
  cyl(float, gold, 0, 0, 0, 0.0028, 0.005);
  lathe(
    float,
    body,
    [
      [0.001, 0.053],
      [0.0022, 0.058],
      [0.0038, 0.067],
      [0.0047, 0.08],
      [0.0053, 0.106],
      [0.0051, 0.117],
      [0.0034, 0.142],
      [0.0013, 0.165],
    ],
    0,
    0,
    0,
    20,
  );
  for (const y of [0.081, 0.087, 0.114, 0.119])
    cyl(float, gold, 0, y, 0, 0.0055, 0.0018, 0.0055, 16);
  for (let i = 0; i < 10; i++) {
    const y = 0.165 + 0.015 * i;
    cyl(float, graphite, 0, y + 0.002, 0, 0.00196, 0.004, 0.00196, 12);
    cyl(
      float,
      i % 2 ? red : lacquer,
      0,
      y + 0.0095,
      0,
      0.00194,
      0.011,
      0.00194,
      12,
    );
  }
  cyl(lead, steel, 0, 0, 0, 0.0027, 0.015, 0.0027, 14);
  for (const y of [-0.008, 0.008])
    cyl(lead, graphite, 0, y, 0, 0.0029, 0.0016, 0.0029, 12);
  for (const y of [-0.011, 0.011])
    mesh(lead, new T.TorusGeometry(0.00195, 0.00058, 6, 12), gold, 0, y);
  mesh(hook, new T.TorusGeometry(0.0012, 0.00039, 6, 14), steel);
  tube(
    hook,
    steel,
    [
      [0, -0.001, 0],
      [0, -0.01, 0],
      [0.001, -0.014, 0],
      [0.005, -0.016, 0],
      [0.009, -0.014, 0],
      [0.009, -0.009, 0],
    ],
    0.00048,
    22,
    8,
  );
  cyl(hook, steel, 0.009, -0.0075, 0, 0.00049, 0.003, 0, 10);
  for (const o of [float, hook, lead]) batch(o);
  const line = nylon(t),
    strand = mesh(air, line.g, line.m);
  line.g.boundingSphere = new T.Sphere();
  const { below, pairs, day } = split(air);
  const deep = below.children[3] as T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  deep.material = line.m.clone();
  deep.material.uniforms.wet.value = 1;
  const d = new V();
  function update(sun: number, height: number) {
    day.value = sun;
    line.update();
    line.g.boundingSphere!.center.lerpVectors(t.tip, t.hook, 0.5);
    line.g.boundingSphere!.radius = t.extension ? 4 : 0.57;
    red.emissiveIntensity = lacquer.emissiveIntensity = 0.51 * sun + 0.018;
    for (const m of [line.m, deep.material]) {
      m.uniforms.sun.value = sun;
      m.uniforms.height.value = height;
    }
    float.position.copy(t.float);
    float.quaternion.setFromUnitVectors(up, t.floatAxis);
    lead.position.copy(t.lead);
    lead.quaternion.setFromUnitVectors(
      up,
      d.subVectors(t.nodes[t.end - 3], t.nodes[t.end - 1]).normalize(),
    );
    hook.position.copy(t.hook);
    hook.quaternion.setFromUnitVectors(
      up,
      d.subVectors(t.nodes[t.end - 1], t.hook).normalize(),
    );
    for (let i = 0; i < 3; i++) {
      const a = air.children[i],
        b = below.children[i];
      b.position.copy(a.position);
      b.quaternion.copy(a.quaternion);
      a.visible = a.position.y > level - 0.34;
      b.visible = b.position.y < level + 0.04;
    }
    below.visible = t.release > 0;
  }
  return {
    air,
    below,
    update,
    dispose() {
      below.removeFromParent();
      pairs.forEach((m) => m.dispose());
      deep.material.dispose();
    },
  };
}
export function gear(scene: T.Scene, t: Tackle) {
  const root = group(scene, "reed-36"),
    grip = group(root, "wrap", 0, 0, 0),
    { leather, coil } = handle(grip),
    shaft = blank(root, t);
  // 线板朝下，内侧的竿身从拇食指之间通过。
  grip.rotation.y = -Math.PI / 2;
  const cord = group(root, "lillian"),
    red = material(0xa12621, 0.86);
  red.bumpMap = grain(false);
  red.bumpScale = 0.00004;
  tube(
    cord,
    red,
    [
      [0, 0, 0],
      [0.0007, 0.006, 0],
      [0, 0.013, 0],
      [-0.0004, 0.025, 0],
      [0, pole.cord, 0],
    ],
    0.00092,
    14,
    8,
  );
  for (const y of [0.005, 0.031, 0.034])
    oval(cord, red, 0, y, 0, 0.00165, 0.00185, 0.00165, 12);
  batch(cord);
  const rigging = rig(t);
  scene.add(rigging.air);
  rigging.air.name = "nylon";
  const inv = new T.Quaternion(),
    dir = new V(),
    basis = new T.Matrix4();
  const anchor = group(root, "grip", 0, pole.grip);
  function update(wet: number, sun: number, height: number, shape = true) {
    root.position.copy(t.base);
    root.quaternion.setFromRotationMatrix(
      basis.makeBasis(t.side, t.axis, dir.crossVectors(t.side, t.axis)),
    );
    inv.copy(root.quaternion).invert();
    coil.scale.x = 1 - 0.36 * t.extension;
    coil.visible = t.release < 1;
    shaft.carbon.roughness = 0.37 - 0.17 * wet;
    leather.roughness = 0.78 - 0.31 * wet;
    if (shape) {
      shaft.update(inv);
      cord.position.copy(t.spine[40]).sub(t.base).applyQuaternion(inv);
      cord.quaternion.setFromUnitVectors(
        up,
        dir.subVectors(t.tip, t.spine[40]).normalize().applyQuaternion(inv),
      );
    }
    rigging.update(sun, height);
  }
  for (const o of [root, rigging.air])
    o.traverse((child) => {
      child.castShadow = false;
    });
  return { root, anchor, cord, update, rigging };
}
