import * as T from "three";
import { bouquet } from "../objects/keepsakes";

// 只在标本室复用原花瓶和底圈。按米试插，保留每枝的独立对象与根部轴心。
export async function arrange(loader) {
  const brass = new T.MeshStandardMaterial({ color: 0xbe9d52, metalness: 0.6 });
  const vase = bouquet(
    new T.Group(),
    { brass, leaf: new T.MeshLambertMaterial() },
    0,
    0,
    0,
  );
  for (const child of [...vase.children]) {
    if (child.geometry?.type !== "LatheGeometry" && child.material !== brass)
      vase.remove(child);
  }
  const checks = [];
  for (const [id, height, offset, angle] of [
    ["blue-cornflower", 0.223, -0.0066, 0.28],
    ["german-chamomile-flowers", 0.267, 0.0063, -0.23],
  ]) {
    const { scene } = await loader.loadAsync(
      "/experiments/assets/" + id + ".glb",
    );
    const mesh = scene.children[0],
      vertices = mesh.geometry.attributes.position;
    const bounds = new T.Box3().setFromObject(scene, true);
    const factor = height / (bounds.max.y - bounds.min.y);
    const pivot = new T.Group();
    pivot.name = id;
    const root = new T.Box3(),
      p = new T.Vector3();
    for (let i = 0; i < vertices.count; i++) {
      p.fromBufferAttribute(vertices, i);
      if (p.y < bounds.min.y + 0.012) root.expandByPoint(p);
    }
    const center = root.getCenter(new T.Vector3());
    mesh.position.set(-center.x, -bounds.min.y, -center.z);
    pivot.add(mesh);
    pivot.scale.setScalar(factor);
    pivot.rotation.z = angle;
    pivot.position.set(offset, 0.108, 0);
    vase.add(pivot);
    // 补足插入瓶内的花梗，在口沿内核验净空。瓶颈最小内径 34 毫米。
    const extension = new T.Mesh(
      new T.CylinderGeometry(0.0022, 0.0016, 0.056, 8),
      new T.MeshLambertMaterial({ color: 0x556c31 }),
    );
    extension.position.set(offset, 0.081, 0);
    vase.add(extension);
    vase.updateMatrixWorld();
    let maxRadius = 0;
    for (let i = 0; i < vertices.count; i++) {
      p.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld);
      if (p.y <= 0.128) maxRadius = Math.max(maxRadius, Math.hypot(p.x, p.z));
    }
    checks.push({ id, height, maxRadius, margin: 0.017 - maxRadius });
  }
  vase.userData.checks = checks;
  return vase;
}
