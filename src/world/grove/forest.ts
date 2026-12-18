import { Assets } from "../../startup/resources";
import { sectors } from "../sectors";
import { trees } from "../../walk/site";
import * as T from "three";
import { group, random, tau } from "../../model";
import { base, treeskin, type Species } from "./material";
import { grow } from "./tree";

export async function nursery(pool = new Assets(), high = true) {
  const [skin, atlas] = await Promise.all([
    treeskin(pool, high),
    pool.texture(base + "woodland.webp"),
  ]);
  atlas.colorSpace = T.SRGBColorSpace;
  atlas.name = "woodland";
  return { skin, atlas };
}
type Grade = (x: number, z: number) => number;
export function forest(
  parent: T.Group,
  { skin, atlas }: Awaited<ReturnType<typeof nursery>>,
  terrain: Grade,
  hill: Grade,
  ground: T.BufferGeometry,
) {
  const r = random(5588);
  const hero = grow(skin, "alder", 948, true);
  hero.position.set(-0.18, terrain(-0.18, -2.16), -2.16);
  parent.add(hero);
  // 镜头活动范围固定，各林带按实际观看距离分级，转头时不会瞬间切换。
  const woodland = group(parent, "woodland");
  woodland.userData.budget = "woods";
  const tmp = new T.Object3D();
  const sites = trees;
  for (const type of Object.keys(sites) as Species[]) {
    const tree = grow(skin, type, 419 + type.length, false, true);
    const locations = sites[type];
    const layers = tree.children.map((o) => {
      const m = o as T.Mesh;
      const batch = new T.InstancedMesh(
        m.geometry,
        m.material,
        locations.length,
      );
      batch.name = type;
      batch.castShadow = batch.receiveShadow = true;
      woodland.add(batch);
      return batch;
    });
    locations.forEach(([x, z, scale], i) => {
      tmp.position.set(x, terrain(x, z) - 0.045, z);
      tmp.rotation.y = r() * tau;
      tmp.scale.set(scale, scale * (0.94 + r() * 0.16), scale);
      tmp.updateMatrix();
      layers.forEach((layer) => layer.setMatrixAt(i, tmp.matrix));
    });
  }
  const leaves = new T.MeshBasicMaterial({
    map: atlas,
    side: T.DoubleSide,
    alphaTest: 0.24,
    alphaToCoverage: true,
  });
  leaves.onBeforeCompile = (s) => {
    s.uniforms.fast = skin.fast;
    s.uniforms.flow = skin.flow;
    s.vertexShader =
      "attribute vec2 tile; uniform vec4 fast;uniform vec2 flow;\n" +
      s.vertexShader
        .replace(
          "#include <uv_vertex>",
          "#include <uv_vertex>\nvMapUv=(uv+tile)/vec2(4.,3.);",
        )
        .replace(
          "#include <begin_vertex>",
          `
    #include <begin_vertex>
    float delay=dot(instanceMatrix[3].xz,vec2(.54,.23));
    float wave=dot(fast.xy,vec2(cos(delay),sin(delay)));
    vec2 move=flow*(.014+.008*wave)*smoothstep(.34,1.,uv.y);
    transformed.xz+=vec2(dot(instanceMatrix[0].xz,move),dot(instanceMatrix[2].xz,move))/max(.01,dot(instanceMatrix[0].xz,instanceMatrix[0].xz));
   `,
        );
  };
  const plane = new T.PlaneGeometry(1, 1, 1, 3).translate(0, 0.5, 0);
  const tile = new T.InstancedBufferAttribute(new Float32Array(520 * 2), 2);
  plane.setAttribute("tile", tile);
  // 用坡面顶点储存远林遮蔽，消除树根浮在坡面上的感觉，避免扩大近景阴影贴图。
  const positions = ground.attributes.position;
  const occlusion = new Float32Array(positions.count * 3).fill(1);
  ground.setAttribute("color", new T.BufferAttribute(occlusion, 3));
  function shadeGround(x: number, z: number, h: number) {
    const radius = h * 0.58;
    for (let i = 0; i < positions.count; i++) {
      const dx = positions.getX(i) - x,
        dz = positions.getZ(i) - z;
      if (Math.abs(dx) > radius * 1.5 || Math.abs(dz) > radius * 1.5) continue;
      const contact = Math.max(
        0,
        1 - (1.75 * (dx * dx + dz * dz)) / (radius * radius),
      );
      const shade = Math.max(
        0,
        1 -
          ((dx - radius * 0.25) ** 2 + (dz - radius * 0.38) ** 2) /
            (radius * radius),
      );
      const exposure = 1 - 0.38 * contact - 0.38 * shade;
      for (let j = 3 * i; j < 3 * i + 3; j++)
        occlusion[j] = Math.max(0.19, occlusion[j] * exposure);
    }
  }
  const stand = new T.InstancedMesh(plane, leaves, 520);
  stand.count = 0;
  stand.name = "far";
  woodland.add(stand);
  function plant(x: number, y: number, z: number, h: number, species: number) {
    if (z < -31) shadeGround(x, z, h);
    const i = stand.count++;
    if (i >= tile.count) throw Error("林带超出实例容量");
    const width = h * (0.88 + r() * 0.35);
    tile.setXY(i, species, Math.floor(r() * 3));
    tmp.position.set(x, y - 0.014 * h, z);
    tmp.rotation.y = Math.atan2(2 - x, 2 - z) + (r() - 0.5) * 0.54;
    tmp.scale.set(r() < 0.5 ? width : -width, h, 1);
    tmp.updateMatrix();
    stand.setMatrixAt(i, tmp.matrix);
    const tint = new T.Color().setHSL(
      0.108 + r() * 0.155,
      0.36 + r() * 0.28,
      0.48 + r() * 0.34,
    );
    stand.setColorAt(i, tint.multiplyScalar(0.72 + r() * 0.59));
  }
  // 较湿的林缘以桤木和垂柳为主。高坡保留针叶树，沿坡制造几处开口。
  for (let i = 0; i < 340; i++) {
    const x = r() * 108 - 54,
      depth = r() ** 1.6,
      z = -35.7 - depth * 20;
    const opening =
      Math.cos(x * 0.52 + z * 0.18) + 0.69 * Math.sin(x * 0.81 - z * 0.31);
    if (opening < -0.53 && depth < 0.62 && r() > 0.16) continue;
    const species =
      depth > 0.51 && r() < 0.12
        ? 3
        : depth < 0.19 && r() < 0.38
          ? 2
          : r() < 0.52
            ? 0
            : 1;
    const h =
      (2.4 + r() * 2.75 + 0.57 * opening) *
      (species === 3 ? 1.09 : 1) *
      (depth < 0.15 ? 0.77 : 1);
    plant(x, hill(x, z), z, h, species);
    if (i % 5 === 0) {
      const off = x + r() * 2.6 - 1.3;
      plant(off, hill(off, z + 1), z + 1, h * 0.46, species % 3);
    }
  }
  // 屋后疏林分散在几处林窗两侧，树脚随地势起伏，避免在屋后排成一圈。
  for (let i = 0; i < 165; i++) {
    const x = 3 + (r() - 0.5) * 47,
      z = r() * 19 - 1.6;
    const side = Math.abs(x - 2);
    if (side < 10.6 && z < 12.6) continue;
    const grove =
      0.56 * Math.sin(x * 0.61 + z * 0.27) +
      0.43 * Math.cos(z * 0.7 - x * 0.52);
    if (grove < -0.29 && r() < 0.78) continue;
    const h = (2.18 + r() * 4.7 + grove) * (z < 14 && side < 14 ? 0.68 : 1);
    plant(x, terrain(x, z) - 0.08, z, h, r() < 0.22 ? 3 : r() < 0.5 ? 1 : 0);
  }
  // 在取完落叶种子后拆分树组，以免打乱采样顺序。
  const white = new T.Color(0xffffff);
  function partition() {
    for (const m of [...woodland.children])
      if (m instanceof T.InstancedMesh && m !== stand) sectors(m, 7);
  }
  return {
    partition,
    time: skin.time,
    setNight(night: number) {
      leaves.color.set(0x344864).lerp(white, 1 - night);
    },
  };
}
