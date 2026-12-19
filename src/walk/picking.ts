import * as T from "three";
import type { Target } from "./interactions";

// 包围盒仅负责粗筛。鼠标必须命中真实三角面，椅背横档、灯架和抽屉把手间的空隙均可穿过。
export function picking(
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  targets: Target[],
) {
  const names: Record<string, string> = {
    "sash-1": "left",
    sash1: "right",
    door: "door",
    chair: "chair",
    bankBench: "bankBench",
    rodSlot: "rod",
    drawer: "drawer",
    tackle: "tackle",
    lamp: "lamp",
    cup: "cup",
    pot: "pot",
    "page-1": "prev",
    page1: "next",
    volume: "volume",
    power: "power",
    tune: "tune",
  };
  const owners = new Map<T.Object3D, Target>();
  const walls: T.Box3[] = [];
  const solids: T.Mesh[] = [],
    parts: T.Mesh[] = [];
  const bounds = new Map<T.Mesh, T.Box3>();
  const groups = new Map<T.Object3D, T.Box3>();
  scene.updateMatrixWorld(true);
  // 只收集小屋与陈设。透明接触阴影不遮挡，固定玻璃阻挡，活动玻璃归属窗扇。
  for (const root of scene.children) {
    if (
      root === camera ||
      root.name === "playerBody" ||
      root.name === "reed-36" ||
      root.name === "nylon" ||
      root.name === "heldPhone" ||
      root.name === "rodAssist"
    )
      continue;
    if (root.name === "valley" || root.name === "pitch") continue;
    if (root.userData.blockers) {
      walls.push(...root.userData.blockers);
      continue;
    }
    root.traverseVisible((o) => {
      if (
        !(o instanceof T.Mesh) ||
        o.name === "teaSurface" ||
        (o.name !== "rodSlot" &&
          o.material.transparent &&
          !o.material.isMeshPhysicalMaterial &&
          root.name !== "curtains")
      )
        return;
      let owner: T.Object3D | null = o;
      while (owner && !Object.hasOwn(names, owner.name)) owner = owner.parent;
      if (owner) {
        const target = targets.find((t) => t.id === names[owner!.name])!;
        owners.set(o, target);
        parts.push(o);
        if (!groups.has(owner)) groups.set(owner, new T.Box3());
      } else solids.push(o);
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      bounds.set(
        o,
        o.geometry.boundingBox!.clone().applyMatrix4(o.matrixWorld),
      );
    });
  }
  const cast = new T.Raycaster(),
    ndc = new T.Vector2(),
    hit = new T.Vector3();
  const intersections: T.Intersection[] = [];
  const last = new T.Matrix4(),
    lens = new T.Matrix4();
  let changed = true;
  // 开合完成或取消时同步世界矩阵，无需每帧遍历整座小屋。
  function sync(name?: string) {
    for (const [o, b] of groups) {
      if (name && o.name !== name) continue;
      o.updateWorldMatrix(true, true);
      b.makeEmpty();
      o.traverse((child) => {
        if (child instanceof T.Mesh && owners.has(child)) {
          const box = bounds
            .get(child)!
            .copy(child.geometry.boundingBox!)
            .applyMatrix4(child.matrixWorld);
          b.union(box);
        }
      });
    }
    changed = true;
  }
  sync();
  function intersect(mesh: T.Mesh) {
    const b = bounds.get(mesh)!;
    if (!cast.ray.intersectBox(b, hit)) return false;
    if (
      !b.containsPoint(cast.ray.origin) &&
      hit.distanceToSquared(cast.ray.origin) > cast.far ** 2
    )
      return false;
    intersections.length = 0;
    mesh.raycast(cast, intersections);
    for (const h of intersections) cast.far = Math.min(cast.far, h.distance);
    return intersections.length > 0;
  }
  function first(x: number, y: number) {
    ndc.set(x, y);
    cast.setFromCamera(ndc, camera);
    cast.near = camera.near;
    cast.far = 3;
    let target: Target | undefined;
    for (const mesh of parts) if (intersect(mesh)) target = owners.get(mesh);
    if (!target || cast.far > target.range) return;
    // 只有选中候选物件才做遮挡细测。家具、桌板、墙体和窗框按实际深度裁决。
    cast.far -= 0.0001;
    for (const box of walls) {
      if (
        cast.ray.intersectBox(box, hit) &&
        hit.distanceToSquared(cast.ray.origin) < cast.far ** 2
      )
        return;
    }
    for (const mesh of solids) if (intersect(mesh)) return;
    return target;
  }
  const cache = [
    { x: 0, y: 0, item: undefined as Target | undefined, valid: false },
    { x: 0, y: 0, item: undefined as Target | undefined, valid: false },
  ];
  function pick(x = 0, y = 0) {
    camera.updateMatrixWorld();
    if (
      changed ||
      !last.equals(camera.matrixWorld) ||
      !lens.equals(camera.projectionMatrix)
    ) {
      last.copy(camera.matrixWorld);
      lens.copy(camera.projectionMatrix);
      changed = false;
      for (const record of cache) record.valid = false;
    }
    const record = cache[x === 0 && y === 0 ? 0 : 1];
    if (!record.valid || record.x !== x || record.y !== y) {
      record.item = first(x, y);
      record.x = x;
      record.y = y;
      record.valid = true;
    }
    return record.item;
  }
  // 将手臂扫过的三个区域投到世界空间，复用室内拾取包围盒作动作前净空检查。
  const spaces = [
    new T.Box3(
      new T.Vector3(-0.32, -0.38, -0.31),
      new T.Vector3(-0.12, -0.04, 0.03),
    ),
    new T.Box3(
      new T.Vector3(-0.2, -0.34, -0.345),
      new T.Vector3(0.07, 0.056, -0.12),
    ),
    new T.Box3(
      new T.Vector3(-0.055, -0.33, -0.423),
      new T.Vector3(0.227, 0.09, -0.17),
    ),
  ];
  const sweep = new T.Box3();
  const phoneSpaces = [
    new T.Box3(
      new T.Vector3(-0.14, -0.28, -0.35),
      new T.Vector3(0.135, 0.1, -0.125),
    ),
    new T.Box3(
      new T.Vector3(0.095, -0.31, -0.32),
      new T.Vector3(0.33, -0.04, 0.02),
    ),
    new T.Box3(
      new T.Vector3(-0.3, -0.29, -0.205),
      new T.Vector3(-0.06, 0.04, 0.01),
    ),
  ];
  function blocked(seated: boolean, phone = false) {
    camera.updateMatrixWorld();
    for (const box of phone ? phoneSpaces : spaces) {
      sweep.copy(box).applyMatrix4(camera.matrixWorld);
      for (const wall of walls) if (sweep.intersectsBox(wall)) return true;
      for (const [mesh, b] of bounds) {
        if (
          owners.get(mesh)?.id === "rod" ||
          (seated && owners.get(mesh)?.kind === "chair")
        )
          continue;
        if (sweep.intersectsBox(b)) return true;
      }
    }
    return false;
  }
  return { pick, sync, groups, blocked };
}
