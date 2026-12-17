import * as T from "three";

// 只拆静态、没有额外逐实例属性的批次。渲染器分别用主相机、镜面相机和灯光视锥裁剪。
export function sectors(source: T.InstancedMesh, size: number) {
  const cells = new Map<number, number[]>(),
    matrix = new T.Matrix4(),
    tint = new T.Color();
  for (let i = 0; i < source.count; i++) {
    source.getMatrixAt(i, matrix);
    const key =
      Math.floor(matrix.elements[12] / size) * 256 +
      Math.floor(matrix.elements[14] / size);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key)!.push(i);
  }
  for (const indices of cells.values()) {
    const part = new T.InstancedMesh(
      source.geometry,
      source.material,
      indices.length,
    );
    part.name = source.name;
    part.castShadow = source.castShadow;
    part.receiveShadow = source.receiveShadow;
    indices.forEach((i, j) => {
      source.getMatrixAt(i, matrix);
      part.setMatrixAt(j, matrix);
      if (source.instanceColor) {
        source.getColorAt(i, tint);
        part.setColorAt(j, tint);
      }
    });
    part.computeBoundingBox();
    part.boundingSphere = part
      .boundingBox!.expandByScalar(0.13)
      .getBoundingSphere(new T.Sphere());
    source.parent!.add(part);
  }
  source.removeFromParent();
  source.dispose();
}
