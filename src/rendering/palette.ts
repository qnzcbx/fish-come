import { Assets } from "../startup/resources";
import { begin, measure } from "../startup/trace";
import * as T from "three";
import { mesh, type P } from "../model";
export const paint = (
  color: T.ColorRepresentation,
  roughness = 0.65,
  metalness = 0,
  map?: T.Texture,
) =>
  new T.MeshStandardMaterial({ color, roughness, metalness, map: map ?? null });
export function canvasMap(
  w: number,
  h: number,
  draw: (c: CanvasRenderingContext2D) => void,
) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  measure("canvas." + w + "x" + h, () => draw(el.getContext("2d")!));
  const t = new T.CanvasTexture(el);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export async function palette(pool = new Assets()) {
  const [oak, relief, fleck, weft, glaze, bark, ripple] = await Promise.all(
    ["oak", "relief", "fleck", "weft", "glaze", "bark", "ripple"].map(
      async (name) => {
        const t = await pool.texture("/surfaces/" + name + ".jpg");
        t.wrapS = t.wrapT = T.RepeatWrapping;
        t.anisotropy = 4;
        t.name = name;
        return t;
      },
    ),
  );
  const end = begin("palette");
  oak.colorSpace =
    glaze.colorSpace =
    weft.colorSpace =
    fleck.colorSpace =
      T.SRGBColorSpace;
  function wood(c: number, r: number) {
    const m = paint(c, r, 0, oak);
    m.bumpMap = relief;
    m.bumpScale = 0.00118;
    m.roughnessMap = relief;
    m.vertexColors = true;
    m.userData.wood = true;
    return m;
  }
  function worn(c: number, r = 0.62, metal = 0, scale = 0.00028) {
    const m = paint(c, r, metal);
    m.roughnessMap = fleck;
    m.bumpMap = fleck;
    m.bumpScale = scale;
    return m;
  }
  function fabric(c: number) {
    const m = paint(c, 0.94, 0, weft);
    m.side = T.DoubleSide;
    m.bumpMap = weft;
    m.bumpScale = 0.001;
    return m;
  }
  const glass = new T.MeshPhysicalMaterial({
    color: 0xcfe3df,
    transparent: true,
    opacity: 0.065,
    roughness: 0.1,
    depthWrite: false,
    side: T.DoubleSide,
    specularIntensity: 0.95,
  });
  glass.forceSinglePass = true;
  glaze.repeat.set(1.65, 1.18);
  const celadon = paint(0xbecdaf, 0.22, 0.04, glaze);
  celadon.bumpMap = glaze;
  celadon.bumpScale = 0.00018;
  celadon.roughnessMap = fleck;
  celadon.side = T.DoubleSide;
  end();
  return {
    oak: wood(0xc4d4ec, 0.86),
    trim: wood(0x97aec3, 0.83),
    dark: wood(0x626678, 0.8),
    floor: wood(0xb3cadf, 0.86),
    panel: wood(0xc5e0fa, 1),
    cream: wood(0xfffaff, 1),
    brass: worn(0xe2a65a, 0.365, 0.91),
    bronze: worn(0x926036, 0.48, 0.83),
    steel: worn(0x41423a, 0.6, 0.73),
    glass,
    celadon,
    fleck,
    weft,
    bark,
    ripple,
    worn,
    fabric,
    linen: fabric(0xffeed5),
    leaf: paint(0x597335),
    ink: paint(0x211a15),
    stone: paint(0xb6aa96, 0.94, 0, fleck),
  };
}
export type Kit = Awaited<ReturnType<typeof palette>>;
let shadowTex: T.CanvasTexture | undefined;
export function contact(
  p: P,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  strength = 0.68,
) {
  const tex = (shadowTex ??= canvasMap(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "#140905");
    g.addColorStop(0.43, "#140905bb");
    g.addColorStop(0.72, "#1409053a");
    g.addColorStop(1, "#14090500");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  }));
  const m = new T.MeshBasicMaterial({
    map: tex,
    depthWrite: false,
    transparent: true,
    opacity: strength,
  });
  mesh(p, new T.PlaneGeometry(w, d), m, x, y + 0.00055, z).rotation.x =
    -Math.PI / 2;
}
