import { lilies as patches } from "../walk/site";
import { Assets } from "../startup/resources";
import { begin } from "../startup/trace";
import { sectors } from "./sectors";
import { bench, pathDist } from "../walk/site";
import { flowers } from "../objects/blossoms";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { group, random, tau, type V } from "../model";

const assets = "/assets/vegetation/";
type Grade = (x: number, z: number) => number;
type Kind =
  | "white"
  | "pink"
  | "edge"
  | "gold"
  | "amber"
  | "reed"
  | "rush"
  | "meadow"
  | "fern";
export async function loadPlants(pool = new Assets()) {
  const [gltf, atlas] = await Promise.all([
    pool.bytes(assets + "pond.glb").then(async (buf) => {
      const end = begin("glb");
      const gltf = await new GLTFLoader().parseAsync(buf, assets);
      end();
      return gltf;
    }),
    pool.texture(assets + "pond.webp", false),
  ]);
  atlas.colorSpace = T.SRGBColorSpace;
  atlas.flipY = false;
  atlas.anisotropy = 4;
  const shapes = {} as Record<Kind, T.BufferGeometry>;
  gltf.scene.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    const g = pool.own(o.geometry as T.BufferGeometry);
    shapes[o.name as Kind] = g;
    g.computeBoundingSphere();
    g.boundingSphere!.radius += 0.12;
    o.material.dispose();
  });
  const time = { value: 0 },
    flow = { value: new T.Vector2(1, 0.37) },
    rain = { value: 0 };
  function thin(kind: "water" | "bank" | "grass" | "fern" | "stem") {
    const m = new T.MeshStandardMaterial({
      map: kind === "grass" || kind === "stem" ? null : atlas,
      side: T.DoubleSide,
      vertexColors: true,
      roughness: 0.89,
      alphaTest: kind === "grass" || kind === "stem" ? 0 : 0.36,
      alphaToCoverage: kind !== "grass" && kind !== "stem",
    });
    m.customProgramCacheKey = () => kind;
    m.onBeforeCompile = (s) => {
      s.uniforms.tide = time;
      s.uniforms.flow = flow;
      s.uniforms.rain = rain;
      const floating = `
     // 同一根茎群落共用刚体位移。波纹贴图的前进方向是 -X、+Z。
     vec2 seed=instanceMatrix[3].xz;
     float phase=dot(seed,vec2(-.64,.31));
     float crest=1.37*tide-phase;
     float drift=sin(.53*tide-phase);
     vec3 delta=vec3(-.007*drift,.00053*sin(crest),.010*drift+.002*sin(crest));
     vec3 arm=(instanceMatrix*vec4(position,0.)).xyz;
     float pitch=.00042*cos(crest);
     delta.xz+=flow*.003*drift;delta.y+=rain*.00072*sin(tide*8.+phase*11.);
     delta+=cross(vec3(pitch,0.,pitch*.48),arm);
   `;
      const swaying = `
     // 沿用乔木风向与相位。根部权重为零，穗尖有延迟。
     vec3 wp=(instanceMatrix*vec4(position,1.)).xyz;
     float h=max(0.,wp.y-instanceMatrix[3].y);
     float a=tide-dot(wp.xz,vec2(.54,.23));
     float bend=h*smoothstep(.015,.65,h)*(.73+.26*sin(.58*a));
     float reach=bend*(.04*sin(1.41*a-.42*h)+.012*sin(2.82*a-.6*h)+.005*sin(5.4*a+wp.x*3.));
     vec3 delta=vec3(flow.x*reach,-abs(reach)*.10,flow.y*reach);
   `;
      if (kind !== "fern")
        s.vertexShader =
          "uniform float tide;uniform vec2 flow;uniform float rain;\n" +
          s.vertexShader.replace(
            "#include <project_vertex>",
            `
       ${kind === "water" ? floating : swaying}
       // 在实例变换后加世界空间偏移，避免旋转或缩放使风向不一。
       vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
       mvPosition.xyz+=delta;
       mvPosition=modelViewMatrix*mvPosition;
       gl_Position=projectionMatrix*mvPosition;
   `,
          );
      s.fragmentShader = s.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
     #if NUM_DIR_LIGHTS > 0
       vec3 lightDir=directionalLights[0].direction;
       float glow=pow(max(0.,dot(-lightDir,normalize(vViewPosition))),3.);
       float leaf=.058+.145*glow+.097*max(0.,-dot(lightDir,normal));
       outgoingLight+=diffuseColor.rgb*directionalLights[0].color*leaf*vec3(1.,.94,.71);
     #endif
     #include <opaque_fragment>
   `,
      );
    };
    return m;
  }
  const water = thin("water"),
    bank = thin("bank"),
    grass = thin("grass"),
    stem = thin("stem"),
    indoor = thin("fern");
  return {
    shapes,
    flow,
    rain,
    atlas,
    time,
    water,
    bank,
    grass,
    stem,
    indoor,
    dispose() {
      Object.values(shapes).forEach((g) => g.dispose());
      for (const v of [atlas, water, bank, grass, stem, indoor]) v.dispose();
    },
  };
}
export type Plants = Awaited<ReturnType<typeof loadPlants>>;

export function plantFern(pot: T.Group, plants: Plants) {
  const fern = new T.Mesh(plants.shapes.fern, plants.indoor);
  fern.userData.budget = "indoor";
  fern.name = "shelf-fern";
  fern.position.set(0.016, 0.168, 0.013);
  fern.scale.set(0.43, 0.49, 0.43);
  fern.castShadow = fern.receiveShadow = true;
  pot.add(fern);
}

export function marsh(
  parent: T.Group,
  plants: Plants,
  terrain: Grade,
  level: number,
) {
  const rng = random(362),
    tmp = new T.Object3D();
  const pond = group(parent, "lily beds"),
    bank = group(parent, "meadow");
  pond.userData.budget = "aquatic";
  bank.userData.budget = "bank";
  const batches: T.InstancedMesh[] = [];
  function cluster(
    root: T.Group,
    name: string,
    geo: T.BufferGeometry,
    material: T.Material,
    capacity: number,
  ) {
    const mesh = new T.InstancedMesh(geo, material, capacity);
    mesh.name = name;
    mesh.count = 0;
    mesh.receiveShadow = true;
    mesh.castShadow = root === bank && material !== plants.grass;
    root.add(mesh);
    batches.push(mesh);
    return (position: V, scale: V, angle: number, tint: T.Color) => {
      if (mesh.count === capacity) throw Error(name + " 实例超出容量");
      tmp.position.set(...position);
      tmp.rotation.set(0, angle, 0);
      tmp.scale.set(...scale);
      if (root === bank) {
        // 以凳脚和坐板的圆角外廓限制高度。边缘随根部位置变化，给风吹花茎留余量。
        const dx = Math.max(0, Math.abs(position[0] - bench.x) - 0.385);
        const dz = Math.max(0, Math.abs(position[2] - bench.z) - 0.16);
        const room = Math.hypot(dx, dz);
        if (room < 0.65) {
          const edge =
            room + 0.036 * Math.sin(position[0] * 19 + position[2] * 11);
          const light = T.MathUtils.smoothstep(edge, 0.07, 0.52);
          tmp.scale.multiplyScalar(0.22 + 0.78 * light);
        }
        const d = pathDist(position[0], position[2]);
        const factor = T.MathUtils.smoothstep(d, 0.19, 0.74);
        if (d < 0.29 && name !== "grass") return;
        if (name === "grass") {
          tmp.scale.y *= 0.035 + 0.965 * factor;
          tmp.scale.z *= 0.15 + 0.85 * factor;
        } else tmp.scale.multiplyScalar(0.34 + 0.66 * factor);
      }
      tmp.updateMatrix();
      mesh.setMatrixAt(mesh.count, tmp.matrix);
      mesh.setColorAt(mesh.count++, tint);
    };
  }
  const beds = {
    white: cluster(pond, "white", plants.shapes.white, plants.water, 4),
    edge: cluster(pond, "edge", plants.shapes.edge, plants.water, 5),
    pink: cluster(pond, "pink", plants.shapes.pink, plants.water, 3),
  };
  // 偏向右岸。中央通道保持空旷，稀疏的外围小簇打破原贴片的圆形边界。
  function lilies(
    type: keyof typeof beds,
    x: number,
    z: number,
    size: number,
    angle: number,
  ) {
    beds[type](
      [x, level + 0.0015, z],
      [size, size, size],
      angle,
      new T.Color(
        1.05 + rng() * 0.29,
        1.11 + rng() * 0.18,
        0.92 + rng() * 0.23,
      ),
    );
  }
  for (const [kind, x, z, size, angle] of patches)
    lilies(kind, x, z, size, angle);
  const patch = {
    gold: cluster(bank, "gold", plants.shapes.gold, plants.bank, 40),
    amber: cluster(bank, "amber", plants.shapes.amber, plants.bank, 20),
    rush: cluster(bank, "rush", plants.shapes.rush, plants.bank, 9),
    reed: cluster(bank, "reed", plants.shapes.reed, plants.bank, 4),
    meadow: cluster(bank, "blooms", plants.shapes.meadow, plants.bank, 18),
  };
  const shade = () =>
    new T.Color(1.11 + rng() * 0.28, 1.12 + rng() * 0.24, 0.95 + rng() * 0.2);
  // 对水线二分求交，岸边有坡，种植线随水线弯曲。
  function shoreline(x: number) {
    let a = -4,
      b = -1;
    for (let j = 0; j < 12; j++) {
      const z = (a + b) / 2;
      if (terrain(x, z) < level) a = z;
      else b = z;
    }
    return b;
  }
  function clump(
    type: keyof typeof patch,
    x: number,
    offset: number,
    size: number,
    theta: number,
  ) {
    const z = shoreline(x) + offset,
      h = terrain(x, z);
    const slope = Math.abs(terrain(x, z + 0.14) - terrain(x, z - 0.14)) / 0.28;
    const wet = type === "rush" || type === "reed";
    const root = wet ? Math.min(level - 0.025, h) : h - 0.012 - 0.036 * slope;
    patch[type](
      [x, root, z],
      [size, size * (0.95 + rng() * 0.13), size],
      theta,
      shade(),
    );
  }
  for (const [x, offset, height] of [
    [-0.82, -0.2, 0.65],
    [0.21, -0.09, 0.58],
    [0.83, -0.03, 0.46],
    [3.47, -0.12, 0.46],
    [4.34, -0.03, 0.63],
    [6.24, -0.24, 0.65],
  ])
    clump("rush", x, offset, height, 0.32 * Math.sin(2.4 * x));
  clump("reed", -0.34, -0.14, 0.52, 0.23);
  clump("reed", 3.95, -0.19, 0.48, -0.58);
  for (const x of [
    -2.7, -1.43, -0.68, 0.14, 1.32, 2.57, 3.24, 4.14, 5.28, 6.25, 7.7,
  ]) {
    const height = Math.abs(x - 1.9) < 0.9 ? 0.8 : 1.15 + rng() * 0.53;
    const offset = 0.76 + 0.48 * rng();
    clump("meadow", x, offset, height, 0.6 * x);
    for (let j = 0; j < 3; j++) {
      const angle = j * 2.4 + x,
        dx = Math.cos(angle) * (0.21 + rng() * 0.22);
      clump(
        j === 0 ? "amber" : "gold",
        x + dx,
        offset + 0.26 * Math.sin(angle),
        1.15 + rng() * 0.9,
        angle,
      );
    }
  }
  const spires = cluster(bank, "spires", flowers(true), plants.stem, 12);
  for (const [x, z, size] of [
    [0.69, -2.22, 1.25],
    [0.98, -2.28, 1.16],
    [3.19, -2.24, 1.12],
    [3.45, -2.07, 1.06],
    [-1.28, -1.88, 0.86],
    [0.42, -1.88, 1.28],
    [4.7, -2.15, 0.77],
    [1.16, -2.31, 1.08],
    [2.75, -2.36, 1.09],
  ]) {
    spires(
      [x, terrain(x, z) - 0.006, z],
      [0.86, size, 0.87],
      x * 3.31,
      shade(),
    );
  }
  const blade = new T.PlaneGeometry(1, 1, 1, 2);
  const pos = blade.attributes.position;
  for (let j = 0; j < pos.count; j++) {
    const t = pos.getY(j) + 0.5;
    pos.setXYZ(j, pos.getX(j) * (1.01 - t * t), t, 0.32 * t * t);
  }
  blade.computeVertexNormals();
  blade.setAttribute(
    "color",
    new T.Float32BufferAttribute(
      Array.from({ length: pos.count }, (_, i) => {
        const t = pos.getY(i);
        return [0.38 + 0.88 * t, 0.41 + 0.71 * t, 0.26 + 0.56 * t];
      }).flat(),
      3,
    ),
  );
  const grass = cluster(bank, "grass", blade, plants.grass, 19600);
  for (let i = 0; i < 2010; i++) {
    const near = i < 810,
      x = near ? rng() * 11 - 3 : rng() * 16 - 5;
    const line = shoreline(x),
      z = near ? line + 0.02 + rng() * 1.12 : rng() * 12 - 3;
    if (
      z < line ||
      (x > -0.34 && x < 6.34 && z > -0.36 && z < 5.4) ||
      (x > 0.57 && x < 1.64 && z > 5)
    )
      continue;
    const wet = 1 - T.MathUtils.smoothstep(z - line, 0, 1.36);
    const openness = T.MathUtils.smoothstep(Math.abs(x - 1.95), 0.3, 1.85);
    const h =
      (0.142 +
        rng() ** 2 * 0.218 +
        wet * (0.39 + 0.6 * openness) * (0.51 + rng() * 0.54)) *
      (0.84 + 0.21 * Math.sin(x * 5.8 + z));
    const hue = 0.205 + 0.028 * Math.cos(x * 2.7 + z);
    for (let k = 0; k < 9; k++) {
      const dx = x + (rng() - 0.5) * 0.13,
        dz = z + (rng() - 0.5) * 0.13;
      const length = h * (0.44 + 0.59 * rng());
      grass(
        [dx, terrain(dx, dz) - 0.024, dz],
        [0.006 + rng() * 0.012, length, length * (0.72 + rng())],
        k * 2.4 + rng() * 0.63,
        new T.Color().setHSL(
          hue + 0.038 * rng(),
          0.63 + 0.18 * rng(),
          0.063 + rng() * 0.116,
        ),
      );
    }
  }
  // 两侧水线上的细莎草为窗景收边，避开正中抛竿方向。
  for (let i = 0; i < 92; i++) {
    const left = i % 3 !== 0;
    const x = left ? 0.09 + rng() * 1.42 : 2.54 + rng() * 1.15;
    const z = shoreline(x) + rng() * 0.31;
    const length =
      (left ? 1.37 - 0.54 * (x / 1.52) ** 2 : 1.16 - 0.34 * (3.69 - x)) *
      (0.76 + 0.28 * rng());
    for (let j = 0; j < 6; j++) {
      const a = j * 2.4 + rng() * 0.33,
        dx = x + Math.cos(a) * 0.032,
        dz = z + Math.sin(a) * 0.032;
      grass(
        [dx, terrain(dx, dz) - 0.028, dz],
        [
          0.008 + rng() * 0.008,
          length * (0.82 + 0.26 * rng()),
          length * (0.37 + rng() * 0.5),
        ],
        a,
        new T.Color().setHSL(
          0.195 + 0.041 * rng(),
          0.48 + rng() * 0.2,
          0.088 + rng() * 0.12,
        ),
      );
    }
  }
  const fine = blade.index!.clone(),
    coarse = new T.Uint16BufferAttribute([0, 4, 1, 4, 5, 1], 1);
  const grassBatch = batches.find((o) => o.name === "grass")!;
  batches.splice(batches.indexOf(grassBatch), 1);
  sectors(grassBatch, 5);
  const fullCounts = batches.map((o) => o.count);
  return {
    quality(high: boolean) {
      // 两档复用同一块 GPU 索引缓冲，缩短绘制范围即可切换。
      const source = high ? fine : coarse;
      blade.index!.array.set(source.array);
      blade.index!.needsUpdate = true;
      blade.setDrawRange(0, source.count);
      batches.forEach((o, i) => {
        // 顺序固定，轻量档仅抽稀低层草叶和外围群落，不移动主花株。
        const fraction: Record<string, number> = {
          grass: 1,
          edge: 0.34,
          gold: 0.5,
          amber: 0.56,
          blooms: 0.63,
          spires: 0.46,
          rush: 0.67,
        };
        o.count = high
          ? fullCounts[i]
          : Math.round(fullCounts[i] * (fraction[o.name] ?? 1));
      });
    },
  };
}
