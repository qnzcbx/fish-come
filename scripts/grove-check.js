// 对实际提交的每棵树检查带风动余量的包围盒，屋檐是比墙体更宽的保守边界。
() => {
  const { T, scene } = measure,
    results = [];
  const house = new T.Box3(
    new T.Vector3(-0.57, -0.6, -0.55),
    new T.Vector3(6.57, 4.7, 5.55),
  );
  scene.updateMatrixWorld();
  for (const name of ["alder-948", "woodland"]) {
    const root = scene.getObjectByName(name);
    if (!root) continue;
    root.traverse((o) => {
      if (!o.isMesh || o.name === "far") return;
      const g = o.geometry;
      for (let i = 0; i < (o.count ?? 1); i++) {
        const m = new T.Matrix4(),
          q = new T.Vector3(),
          box = new T.Box3();
        if (o.isInstancedMesh) o.getMatrixAt(i, m);
        m.premultiply(o.matrixWorld);
        for (let j = 0; j < g.attributes.position.count; j++)
          box.expandByPoint(
            q.fromBufferAttribute(g.attributes.position, j).applyMatrix4(m),
          );
        box.expandByScalar(0.1);
        results.push({
          name: o.name || name,
          id: i,
          material: o.material.type,
          box: [box.min.toArray(), box.max.toArray()],
          clear: !house.intersectsBox(box),
        });
      }
    });
  }
  return results;
};
