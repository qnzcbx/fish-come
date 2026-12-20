import * as T from "three";
import type { SkinRows } from "./palette";

export type FileSource = "F" | "W" | "P";
export type RuntimeMesh = {
  name: string;
  positions: Float32Array;
  normals: Float32Array;
  uv?: Float32Array;
  uv1?: Float32Array;
  triangles: Uint32Array;
  skin: SkinRows;
};

// 研究用 GLB 的窄读入路径。直接读取各组原始 WEIGHTS，避开 GLTFLoader 对第一组的单独归一化。
// 只解码身体和选中的衣片。源文件中的口腔、高密度眉毛、贴图和表情留在母版。
export async function loadRig(
  source: FileSource,
  height: number,
  names: string[],
  parents: ArrayLike<number>,
) {
  const file =
    source === "F"
      ? "F" + height
      : source === "W"
        ? "H185-animation"
        : "H185-portable";
  const url = new URL("./views/f/" + file + ".glb", location.href);
  const res = await fetch(url, { cache: "no-store" });
  const bytes = await res.arrayBuffer();
  const view = new DataView(bytes);
  if (
    !res.ok ||
    bytes.byteLength < 28 ||
    view.getUint32(0, true) !== 0x46546c67 ||
    view.getUint32(4, true) !== 2
  )
    throw Error("本机缺少 " + file + ".glb，请查看 F.md 的构建步骤。");
  const jsonSize = view.getUint32(12, true);
  const doc = JSON.parse(
    new TextDecoder().decode(new Uint8Array(bytes, 20, jsonSize)),
  );
  const base = jsonSize + 28;
  function read(index: number) {
    const a = doc.accessors[index],
      b = doc.bufferViews[a.bufferView];
    const width: Record<string, number> = {
      VEC2: 2,
      VEC3: 3,
      VEC4: 4,
      MAT4: 16,
      SCALAR: 1,
    };
    const types = {
      5126: Float32Array,
      5125: Uint32Array,
      5123: Uint16Array,
      5121: Uint8Array,
    };
    const C = types[a.componentType as keyof typeof types];
    if (
      !C ||
      !width[a.type] ||
      a.sparse ||
      a.normalized ||
      b.buffer ||
      (b.byteStride && b.byteStride !== C.BYTES_PER_ELEMENT * width[a.type])
    )
      throw Error("此 GLB 需要重新导出非交错、未压缩的属性");
    return new C(
      bytes,
      base + (b.byteOffset ?? 0) + (a.byteOffset ?? 0),
      a.count * width[a.type],
    );
  }
  type Node = {
    name: string;
    children?: number[];
    mesh?: number;
    skin?: number;
  };
  const nodes: Node[] = doc.nodes;
  const index = new Map(names.map((name, i) => [name, i]));
  const parent = new Map<number, number>();
  nodes.forEach((n, i) => n.children?.forEach((c) => parent.set(c, i)));
  const root = nodes.find(
    (n) => n.name === (source === "F" ? "F.Body" : "Fitted body"),
  );
  if (!root || root.skin == null) throw Error("缺少躯体或蒙皮");
  const skin = doc.skins[root.skin];
  const bindings = read(skin.inverseBindMatrices);
  const rest = new Float32Array(names.length * 3),
    rot = new Float32Array(names.length * 4);
  const seen = new Set<number>();
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    p = new T.Vector3(),
    s = new T.Vector3();
  const family = (n: number) => {
    // 表情关闭时，每条面部链沿父级回溯到躯体骨。颈部权重预算仍分配给各自祖先。
    while (!index.has(nodes[n].name)) {
      if (!parent.has(n)) throw Error("无法识别的关节 " + nodes[n].name);
      n = parent.get(n)!;
    }
    return index.get(nodes[n].name)!;
  };
  skin.joints.forEach((node: number, j: number) => {
    const k = index.get(nodes[node].name);
    if (k === undefined) return;
    seen.add(k);
    const par = parent.get(node);
    if (
      par != null &&
      parents[k] >= 0 &&
      parents[k] !== k &&
      nodes[par].name !== names[parents[k]]
    )
      throw Error("骨骼层级不同 " + names[k]);
    m.fromArray(bindings, j * 16)
      .invert()
      .decompose(p, q, s);
    if (
      Math.max(Math.abs(s.x - 1), Math.abs(s.y - 1), Math.abs(s.z - 1)) > 0.0002
    )
      throw Error("绑定缩放不为 1");
    q.normalize().toArray(rot, 4 * k);
    p.toArray(rest, 3 * k);
  });
  if (seen.size !== names.length) throw Error("躯体绑定不完整");
  function mesh(n: Node): RuntimeMesh {
    const prim = doc.meshes[n.mesh!].primitives[0],
      a = prim.attributes;
    const positions = new Float32Array(read(a.POSITION));
    const normals = new Float32Array(read(a.NORMAL));
    const triangles = new Uint32Array(read(prim.indices));
    const uv =
      a.TEXCOORD_0 == null ? undefined : new Float32Array(read(a.TEXCOORD_0));
    const map = doc.skins[n.skin!].joints.map(family);
    const sets = [];
    for (let k = 0; a["WEIGHTS_" + k] != null; k++)
      sets.push([read(a["JOINTS_" + k]), read(a["WEIGHTS_" + k])]);
    const offsets = [0],
      jointIds: number[] = [],
      weights: number[] = [];
    const mass = new Map<number, number>();
    for (let i = 0; i < positions.length / 3; i++) {
      mass.clear();
      for (const [ids, w] of sets)
        for (let l = i * 4; l < i * 4 + 4; l++) {
          if (w[l] <= 0) continue;
          const joint = map[ids[l]];
          mass.set(joint, (mass.get(joint) ?? 0) + w[l]);
        }
      const sorted = Array.from(mass.entries()).sort((a, b) => b[1] - a[1]);
      let sum = 0;
      for (const [j, w] of sorted) {
        jointIds.push(j);
        weights.push(w);
        sum += w;
      }
      if (Math.abs(sum - 1) > 0.0001 || sorted.length > 12)
        throw Error("权重行校验失败 " + n.name);
      offsets.push(weights.length);
    }
    return {
      name: n.name,
      positions,
      normals,
      uv,
      uv1:
        n.name === "Shirt" && a.TEXCOORD_1 != null
          ? new Float32Array(read(a.TEXCOORD_1))
          : undefined,
      triangles,
      skin: {
        offsets: new Uint32Array(offsets),
        jointIds: new Uint16Array(jointIds),
        weights: new Float32Array(weights),
      },
    };
  }
  const body = mesh(root);
  const clothes = nodes
    .filter((n) => n.mesh != null && /^(Shirt|Pants|Shoe)/.test(n.name))
    .map(mesh);
  const arrays = {
    positions: body.positions,
    joints: rest,
    rotations: rot,
    triangles: body.triangles,
    anchor: body.positions,
    offsets: body.skin.offsets as Uint32Array,
    jointIds: body.skin.jointIds as Uint16Array,
    weights: body.skin.weights as Float32Array,
  };
  return { arrays, body, clothes, bytes: bytes.byteLength };
}
