() => {
  const { Vector3: V, Triangle } = a.T,
    p = new V(),
    q = new V(),
    eye = new V(),
    tri = new Triangle(),
    pool = [];
  window.audit = (b, cam) => {
    const { geometry: g } = b.mesh,
      attr = g.attributes.position,
      norm = g.attributes.normal;
    const vs = pool;
    for (let i = 0; i < attr.count; i++)
      (vs[i] ??= new V()).fromBufferAttribute(attr, i);
    b.root.worldToLocal(eye.copy(b.viewEye));
    let near = 1e6,
      gap = 0,
      normal = 0;
    for (const [i, j] of b.seams) {
      gap = Math.max(gap, vs[i].distanceTo(vs[j]));
      normal = Math.max(
        normal,
        p
          .fromBufferAttribute(norm, i)
          .distanceTo(q.fromBufferAttribute(norm, j)),
      );
    }
    const ix = g.index.array;
    for (let k = 0; k < ix.length; k += 3) {
      tri.set(vs[ix[k]], vs[ix[k + 1]], vs[ix[k + 2]]);
      near = Math.min(near, tri.closestPointToPoint(eye, p).distanceTo(eye));
    }
    const sides = b.sides.map((s) => {
      let diameter = 1e4,
        area = 0,
        volume = 0;
      const center = (row) =>
        row
          .slice(0, 32)
          .reduce((v, i) => v.addScaledVector(vs[i], 1 / 32), new V());
      const start = center(s.rings[0]),
        end = center(s.rings[9]);
      const tetra = (a, b, c) =>
        p
          .crossVectors(q.subVectors(b, start), tri.a.subVectors(c, start))
          .dot(tri.b.subVectors(a, start)) / 6;
      for (const row of s.rings.slice(12, 23))
        for (let k = 0; k < 16; k++)
          diameter = Math.min(diameter, vs[row[k]].distanceTo(vs[row[k + 16]]));
      for (let j = 0; j < 9; j++)
        for (let k = 0; k < 32; k++) {
          const a = s.rings[j],
            c = s.rings[j + 1];
          volume +=
            tetra(vs[a[k]], vs[a[k + 1]], vs[c[k + 1]]) +
            tetra(vs[c[k + 1]], vs[c[k]], vs[a[k]]);
          if (j === 8) volume += tetra(vs[c[k]], vs[c[k + 1]], end);
          area +=
            tri.set(vs[a[k]], vs[a[k + 1]], vs[c[k]]).getArea() +
            tri.set(vs[a[k + 1]], vs[c[k + 1]], vs[c[k]]).getArea();
        }
      const jointError = Math.max(
        ...[
          [s.shoulder, s.joint],
          [s.e, s.elbow],
          [s.w, s.wrist],
        ].map(([local, bone]) =>
          local.distanceTo(b.root.worldToLocal(bone.getWorldPosition(p))),
        ),
      );
      return {
        diameter,
        area,
        jointError,
        volume: Math.abs(volume) * 0.001,
        upper: s.shoulder.distanceTo(s.e),
        fore: s.e.distanceTo(s.w),
      };
    });
    return { near, gap, normal, sides };
  };
};
