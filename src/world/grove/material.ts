import { Assets } from "../../startup/resources";
import { measure } from "../../startup/trace";
import * as T from "three";
import { random } from "../../model";

export const base = "/assets/vegetation/";
export type Species = "alder" | "oak" | "willow";

// 图集上下两行分别为叶面和叶背。首列是单叶，其余三列是枝梢，叶柄均朝下。
export function sprays(color: HTMLImageElement, mask: HTMLImageElement) {
  const r = random(321);
  const src = document.createElement("canvas");
  src.width = src.height = 1024;
  const s = src.getContext("2d", { willReadFrequently: true })!;
  s.drawImage(mask, 0, 0);
  const a = s.getImageData(0, 0, 1024, 1024).data;
  s.drawImage(color, 0, 0);
  const rgba = s.getImageData(0, 0, 1024, 1024);
  for (let i = 0; i < a.length; i += 4) rgba.data[i + 3] = a[i];
  s.putImageData(rgba, 0, 0);
  const atlas = document.createElement("canvas");
  atlas.width = 2048;
  atlas.height = 1024;
  const c = atlas.getContext("2d")!;
  function leaf(x: number, y: number, angle: number, h: number, w: number) {
    const brightness = 0.78 + r() * 0.48;
    for (let face = 0; face < 2; face++) {
      c.save();
      c.translate(x, y + 512 * face);
      c.rotate(angle);
      c.filter = "brightness(" + brightness + ")";
      c.drawImage(src, face === 0 ? 540 : 28, 90, 456, 807, -w / 2, -h, w, h);
      c.restore();
    }
  }
  leaf(256, 508, 0, 502, 493);
  for (let i = 1; i <= 3; i++) {
    const ox = 512 * i + 256;
    const stem = (x: number, y: number, dx: number, dy: number, w: number) => {
      c.strokeStyle = "#705935";
      c.lineWidth = w;
      c.beginPath();
      for (const offset of [0, 512]) {
        c.moveTo(x, y + offset);
        c.lineTo(x + dx, y + dy + offset);
      }
      c.stroke();
    };
    stem(ox, 510, 0, -386, 5);
    for (let j = 0; j < 7; j++) {
      const sign = j % 2 ? -1 : 1,
        y = 447 - j * 46,
        dx = sign * (107 + r() * 38 - j * 6),
        dy = -65 - r() * 60;
      stem(ox, y, dx, dy, 3);
      for (let l = 0; l < 5; l++) {
        const t = 0.22 + 0.19 * l;
        const h = (86 + r() * 42) * (i === 3 ? 1.17 : 1);
        leaf(
          ox + dx * t,
          y + dy * t,
          sign * ((l % 2 ? 1.39 : 0.06) + r() * 0.74 - 0.37),
          h,
          h * (i === 3 ? 0.17 : i === 2 ? 0.54 : 0.66),
        );
      }
    }
    leaf(ox, 137, 0.1, 118, i === 3 ? 20 : 75);
  }
  // 透明区域保留绿色，避免缩小采样时出现黑边。
  const data = c.getImageData(0, 0, atlas.width, atlas.height);
  const pixels = data.data;
  for (let i = 0; i < pixels.length; i += 4)
    if (!pixels[i + 3]) {
      pixels[i] = 90;
      pixels[i + 1] = 121;
      pixels[i + 2] = 38;
    }
  c.putImageData(data, 0, 0);
  const map = new T.CanvasTexture(atlas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  map.name = "leaf sprays";
  return map;
}

export async function treeskin(pool = new Assets(), high = true) {
  const full = (name: string) =>
    pool.texture(base + "jolcham_oak_bark_01_" + name + ".jpg");
  const barkMap = (name: string) =>
    high
      ? full(name)
      : pool.texture(base + "bark-" + name + ".webp").catch(() => full(name));
  // 仅图集不可用时从原始色图和遮罩重建，避免空白树冠。
  const leaf = pool.texture(base + "sprays.webp").catch(async () => {
    pool.signal.throwIfAborted();
    const loader = new T.ImageLoader().setPath(base);
    const [color, opacity] = await Promise.all(
      ["Color", "Opacity"].map((k) =>
        loader.loadAsync("Leaf001_1K-JPG_" + k + ".jpg"),
      ),
    );
    pool.signal.throwIfAborted();
    return pool.own(measure("sprays", () => sprays(color, opacity)));
  });
  const [map, normalMap, roughnessMap, atlas] = await Promise.all([
    barkMap("Diffuse"),
    barkMap("nor_gl"),
    barkMap("Rough"),
    leaf,
  ]);
  atlas.colorSpace = T.SRGBColorSpace;
  atlas.anisotropy = 4;
  atlas.name = "leaf sprays";
  map.colorSpace = T.SRGBColorSpace;
  for (const t of [map, normalMap, roughnessMap]) {
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 4;
  }
  const time = { value: 0 },
    flow = { value: new T.Vector2(1, 0.37) };
  const bark = new T.MeshStandardMaterial({
    map,
    normalMap,
    roughnessMap,
    normalScale: new T.Vector2(0.85, 0.85),
    vertexColors: true,
  });
  const leaves = new T.MeshLambertMaterial({
    map: atlas,
    side: T.DoubleSide,
    alphaTest: 0.32,
    alphaToCoverage: true,
    vertexColors: true,
  });
  for (const m of [bark, leaves]) {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.breeze = time;
      shader.uniforms.flow = flow;
      shader.vertexShader =
        "uniform float breeze; uniform vec2 flow; attribute vec3 flex;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `
    #include <begin_vertex>
    vec4 root=vec4(position,1.);
    #ifdef USE_INSTANCING
      root=instanceMatrix*root;
    #endif
    vec3 wp = (modelMatrix*root).xyz;
    float delay = dot(wp.xz,vec2(.54,.23));
    float t=breeze-delay;
    float surge=.73+.26*sin(.58*t);
    float roll=sin(1.41*t)*flex.x + .5*sin(2.82*t-.6*wp.y)*flex.y;
    float ripple=sin(6.3*t+dot(position,vec3(6.,2.,5.)))*flex.z;
    vec3 wind=surge*(vec3(.043*flow.x,.006,.043*flow.y)*roll+vec3(.009,.014,.006)*ripple*length(flow));
    #ifdef USE_INSTANCING
      wind=transpose(mat3(instanceMatrix))*wind/max(.01,dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz));
    #endif
    transformed+=wind;
    `,
        );
      if (m === leaves)
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <map_fragment>",
            `
        vec4 texel=texture2D(map,vMapUv-vec2(0.,gl_FrontFacing?0.:.5));
        diffuseColor*=texel;
      `,
          )
          .replace(
            "#include <normal_fragment_maps>",
            `
        #include <normal_fragment_maps>
        normal *= faceDirection;
      `,
          )
          .replace(
            "#include <opaque_fragment>",
            `
        #if NUM_DIR_LIGHTS > 0
          vec3 sun=directionalLights[0].direction;
          float scatter=pow(max(0.,dot(-sun,normalize(vViewPosition))),3.);
          float rim=.085+.204*scatter+.094*max(0.,-dot(normal,sun));
          outgoingLight+=diffuseColor.rgb*directionalLights[0].color*vec3(.94,1.,.77)*rim;
        #endif
        #include <opaque_fragment>
      `,
          );
    };
  }
  let upgraded = high;
  // 轻量入场后若切回高画质，等待整套贴图齐备再替换，低档切换不反复回收。
  async function upgrade() {
    if (upgraded || pool.signal.aborted) return;
    upgraded = true;
    try {
      const [color, normal, rough] = await Promise.all(
        ["Diffuse", "nor_gl", "Rough"].map(full),
      );
      pool.signal.throwIfAborted();
      color.colorSpace = T.SRGBColorSpace;
      for (const t of [color, normal, rough]) {
        t.wrapS = t.wrapT = T.RepeatWrapping;
        t.anisotropy = 4;
      }
      bark.map = color;
      bark.normalMap = normal;
      bark.roughnessMap = rough;
      bark.needsUpdate = true;
      // 轻量贴图失败时该通道已回退到原图，升级不能关闭仍在使用的位图。
      if (map !== color) pool.drop(map);
      if (normalMap !== normal) pool.drop(normalMap);
      if (roughnessMap !== rough) pool.drop(roughnessMap);
    } catch {
      upgraded = false;
    }
  }
  return { bark, leaves, time, flow, upgrade };
}
export type Skin = Awaited<ReturnType<typeof treeskin>>;
