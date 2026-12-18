// 座面和鞋底逐顶点，手与大腿通过三角面的垂直投影采样。单位为毫米。
async () => {
  const s = studio,
    point = s.cam.position.clone(),
    out = [];
  function sample(name) {
    const m = s.meshes.find((m) => m.name === name),
      a = m.geometry.attributes;
    return Array.from({ length: a.position.count }, (_, i) => {
      m.getVertexPosition(i, point).applyMatrix4(m.matrixWorld);
      return [
        ...point.toArray().map((v) => v * 1000),
        m.skeleton.bones[a.skinIndex.getX(i)].name,
      ];
    });
  }
  for (const pose of [0, 5, 11, 9, 7, 8, 10, 12]) {
    await s.show({ pose, model: "angler", mode: 0, t: pose === 12 ? 1.4 : 0 });
    const pants = sample("Pants"),
      hands = sample("Arms"),
      hip = pants.filter(([x, y, z]) => Math.abs(z) < 160 && y > 300);
    const result = {
      pose,
      sole: ["L", "R"].map((k) =>
        Math.min(...sample("ShoeSole" + k).map((p) => p[1])),
      ),
    };
    if ([5, 11, 9, 12].includes(pose)) {
      result.seat = Math.min(...hip.map((p) => p[1])) - 446.5;
      const idx = s.meshes.find((m) => m.name === "Pants").geometry.index.array;
      const faces = [];
      for (let i = 0; i < idx.length; i += 3) {
        const p = pants[idx[i]],
          a = pants[idx[i + 1]],
          b = pants[idx[i + 2]];
        if (p[1] < 470 || p[2] < 120) continue;
        const x = a[0] - p[0],
          z = a[2] - p[2],
          u = b[0] - p[0],
          v = b[2] - p[2],
          det = x * v - z * u;
        if (Math.abs(det) < 1e-4) continue;
        faces.push([p, x, z, u, v, det, a[1] - p[1], b[1] - p[1]]);
      }
      const gaps = {};
      for (const [x, y, z, n] of hands)
        if (/^(D|Palm|Hand)/.test(n)) {
          let h = 0;
          for (const [p, a, b, c, d, det, dh, dv] of faces) {
            if (Math.abs(x - p[0]) > 58 || Math.abs(z - p[2]) > 90) continue;
            const U = ((x - p[0]) * d - (z - p[2]) * c) / det,
              V = ((z - p[2]) * a - (x - p[0]) * b) / det;
            if (U >= 0 && V >= 0 && U + V <= 1)
              h = Math.max(h, p[1] + U * dh + V * dv);
          }
          const key = n.startsWith("D")
            ? n.slice(0, 2) + n.slice(-1)
            : "Palm" + n.slice(-1);
          if (h) gaps[key] = Math.min(gaps[key] ?? Infinity, y - h);
        }
      result.thigh = gaps;
    }
    if ([7, 8, 9, 10].includes(pose)) {
      const grip = s.scene.getObjectByName("wrap");
      const gaps = {};
      for (const [x, y, z, n] of hands)
        if (/^(D|Palm|Hand).*R$/.test(n)) {
          const q = grip.worldToLocal(point.set(x, y, z).multiplyScalar(0.001));
          if (q.y < 0.03 || q.y > 0.26) continue;
          const key = n.startsWith("D") ? n.slice(0, 2) : "Palm";
          gaps[key] = Math.min(
            gaps[key] ?? Infinity,
            Math.hypot(q.x, q.z) * 1000 - 14,
          );
        }
      result.handle = gaps;
    }
    out.push(result);
  }
  return out;
};
