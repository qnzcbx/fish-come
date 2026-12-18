// 注册表只含数据。全长单位米，速度和柔度按体长归一，质量系数用于游戏估算。
export const species = {
  ginbuna: {
    name: "鲫",
    source: "ギンブナ",
    latin: "Carassius auratus",
    en: "Crucian carp",
    habitat: "静水 · 草沿",
    range: [0.15, 0.25],
    size: 0.18,
    k: 1.76,
    depth: 0.32,
    width: 0.14,
    beat: 1.62,
    flex: 0.58,
    prop: 0.94,
    turn: 1.2,
    glide: 0.77,
    fan: 1.32,
    resp: 0.83,
    wave: 0.98,
    scale: 30,
  },
  magoi: {
    name: "鲤",
    source: "コイ（真鯉）",
    latin: "Cyprinus carpio",
    en: "Common carp",
    habitat: "缓流 · 水底",
    range: [0.3, 0.65],
    size: 0.52,
    k: 1.57,
    depth: 0.28,
    width: 0.16,
    beat: 1.12,
    flex: 0.65,
    prop: 0.69,
    turn: 0.82,
    glide: 1.12,
    fan: 1,
    resp: 0.63,
    wave: 1.09,
    scale: 34,
  },
  motsugo: {
    name: "麦穗鱼",
    source: "モツゴ",
    latin: "Pseudorasbora parva",
    en: "Topmouth gudgeon",
    habitat: "浅水 · 岸边",
    range: [0.06, 0.09],
    size: 0.08,
    k: 1.12,
    depth: 0.194,
    width: 0.117,
    beat: 2.7,
    flex: 0.67,
    prop: 1.95,
    turn: 1.55,
    glide: 0.45,
    fan: 2.03,
    resp: 1.29,
    wave: 0.93,
    scale: 37,
  },
  yaritanago: {
    name: "日本鱊",
    source: "ヤリタナゴ",
    latin: "Tanakia lanceolata",
    en: "Yaritanago bitterling",
    habitat: "缓流 · 水草",
    range: [0.07, 0.1],
    size: 0.09,
    k: 1.48,
    depth: 0.28,
    width: 0.118,
    beat: 2.24,
    flex: 0.54,
    prop: 1.44,
    turn: 1.38,
    glide: 0.57,
    fan: 1.83,
    resp: 1.12,
    wave: 1,
    scale: 35,
  },
  dojou: {
    name: "泥鳅",
    source: "ドジョウ",
    latin: "Misgurnus anguillicaudatus",
    en: "Oriental weatherfish",
    habitat: "浅水 · 泥底",
    range: [0.1, 0.18],
    size: 0.12,
    k: 0.67,
    depth: 0.127,
    width: 0.098,
    beat: 1.81,
    flex: 0.82,
    prop: 1.24,
    turn: 1.42,
    glide: 0.38,
    fan: 1.44,
    resp: 0.99,
    wave: 0.72,
    scale: 0,
  },
} as const;
export type Species = keyof typeof species;
export const ids = Object.keys(species) as Species[];
export type Detail = 0 | 1 | 2;
export const waters = {
  pond: ["ginbuna", "magoi", "motsugo", "dojou"],
  stream: ["motsugo", "yaritanago", "dojou"],
} satisfies Record<string, Species[]>;
export function detailFor(
  pixels: number,
  high: boolean,
  last?: Detail,
): Detail {
  const p = pixels * (high ? 1 : 0.72);
  if (p > (last === 0 ? 254 : 310)) return 0;
  if (p > (last === 2 ? 89 : 69)) return 1;
  return 2;
}
export function individual(
  id: Species,
  seed: number,
  length: number = species[id].size,
) {
  const s = species[id];
  if (!Number.isFinite(length) || length <= 0) throw Error("体长须为正数");
  let x = seed >>> 0;
  function u() {
    x = (x + 0x6d2b79f5) | 0;
    let v = Math.imul(x ^ (x >>> 15), 1 | x);
    v ^= v + Math.imul(v ^ (v >>> 7), 61 | v);
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  }
  const shape = 0.92 + 0.16 * u(),
    width = 0.9 + 0.2 * u();
  return {
    id,
    individualId: id + "-" + (seed >>> 0),
    seed: seed >>> 0,
    length,
    grams: +(((s.k * (100 * length) ** 3) / 100) * shape * width).toFixed(2),
    shape,
    width,
    fin: 0.9 + 0.2 * u(),
    hue: u() - 0.5,
    light: 0.85 + 0.27 * u(),
    pattern: u(),
    tempo: (0.88 + 0.24 * u()) * Math.pow(s.size / length, 0.32),
    phase: 6.283 * u(),
    air: 6.283 * u(),
  };
}
export type Individual = ReturnType<typeof individual>;
