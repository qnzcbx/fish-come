// 依据实际提交的几何计算水线运动的保守下界、花瓶颈部与窗框的最小间距。
() => {
  const { T, scene, exterior } = measure;
  scene.updateMatrixWorld(true);
  const result = {
    water: exterior.water.position.y,
    beds: [],
    neck: [],
    bank: [],
  };
  const temp = new T.Vector3(),
    matrix = new T.Matrix4();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    if (o.parent.userData.budget === "aquatic") {
      const positions = o.geometry.attributes.position;
      for (let k = 0; k < o.count; k++) {
        o.getMatrixAt(k, matrix);
        matrix.premultiply(o.matrixWorld);
        const p = new T.Vector3().setFromMatrixPosition(matrix);
        let min = Infinity,
          lowest = Infinity,
          top = -Infinity;
        for (let j = 0; j < positions.count; j++) {
          temp.fromBufferAttribute(positions, j).applyMatrix4(matrix);
          // 起伏与倾角为同一相位的正弦和余弦。
          const amp = Math.hypot(
            0.00053,
            0.00042 * (0.48 * (temp.x - p.x) - (temp.z - p.z)),
          );
          min = Math.min(min, temp.y - result.water - amp);
          lowest = Math.min(lowest, temp.y - result.water + amp);
          top = Math.max(top, temp.y - result.water + amp);
        }
        result.beds.push({
          name: o.name,
          center: p.toArray(),
          min,
          lowest,
          top,
        });
      }
    }
    if (o.parent.userData.budget === "bank") {
      result.bank.push({
        name: o.name,
        count: o.count,
        faces: o.geometry.index.count / 3,
        cast: o.castShadow,
      });
    }
    if (o.name === "cut-flowers") {
      const positions = o.geometry.attributes.position;
      let maxRadius = 0,
        nearest = Infinity;
      for (let i = 0; i < positions.count; i++) {
        temp.fromBufferAttribute(positions, i);
        if (temp.y <= 0.128)
          maxRadius = Math.max(maxRadius, Math.hypot(temp.x, temp.z));
        nearest = Math.min(nearest, temp.applyMatrix4(o.matrixWorld).z);
      }
      result.neck.push({ margin: 0.017 - maxRadius, minZ: nearest });
    }
    if (o.name === "shelf-fern") {
      const box = new T.Box3().setFromObject(o, true);
      result.fern = [box.min.toArray(), box.max.toArray()];
    }
  });
  return result;
};
