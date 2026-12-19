// 在原始 IK 上冻结骨架。旧版没有关节面板，直接回写局部变换。
export function isolate([t, view, edited]) {
  const { a, A, go, r, render } = daily;
  go(t, view);
  const { bones, meshes, rig } = a;
  const names = Object.keys(bones);
  const snap = () =>
    names.map((n) => [
      ...bones[n].position.toArray(),
      ...bones[n].quaternion.toArray(),
      ...bones[n].scale.toArray(),
    ]);
  const fk = snap(),
    weights = meshes.map((m) => m.morphTargetInfluences?.slice());
  const reset = () => {
    names.forEach((n, i) => {
      const b = bones[n];
      b.position.fromArray(fk[i]);
      b.quaternion.fromArray(fk[i], 3);
      b.scale.fromArray(fk[i], 7);
    });
    meshes.forEach((m, i) => {
      if (weights[i])
        m.morphTargetInfluences.splice(0, weights[i].length, ...weights[i]);
    });
  };
  const channels = [
    ...new Set(
      meshes.flatMap((m) => Object.keys(m.morphTargetDictionary ?? {})),
    ),
  ];
  const result = {
    transforms: Object.fromEntries(
      names.map((n, i) => [
        n,
        {
          local: fk[i],
          rest: rig.rest[n].toArray(),
          rotation: rig.rot[n].toArray(),
          parent: bones[n].parent.name,
        },
      ]),
    ),
    cases: {},
    images: {},
    morphs: {},
    angles: {},
  };
  for (const m of meshes)
    for (const [n, i] of Object.entries(m.morphTargetDictionary ?? {}))
      result.morphs[n] = m.morphTargetInfluences[i];
  for (const s of ["L", "R"]) {
    const e = rig.pos("Fore" + s);
    result.angles[s] = [
      e
        .clone()
        .sub(rig.pos("Upper" + s))
        .angleTo(rig.pos("Hand" + s).sub(e)),
      rig.delta["Upper" + s].angleTo(rig.delta["Fore" + s]),
    ].map((x) => (x * 180) / Math.PI);
  }
  const base = {},
    v = A.group.position.clone();
  const measure = (key, shot) => {
    A.group.updateMatrixWorld(true);
    const row = {};
    for (const m of meshes.filter((m) =>
      /^(Biceps|Arms|Body|Shirt)$/.test(m.name),
    )) {
      m.skeleton.update();
      const points = [],
        n = m.geometry.attributes.position.count;
      let max = 0,
        sum = 0;
      for (let i = 0; i < n; i++) {
        m.getVertexPosition(i, v);
        if (base[m.name]) {
          const d = v.distanceTo(base[m.name][i]) * 1000;
          max = Math.max(d, max);
          sum += d * d;
        } else points.push(v.clone());
      }
      base[m.name] ??= points;
      row[m.name] = [max, Math.sqrt(sum / n)];
    }
    result.cases[key] = row;
    if (shot)
      for (const mat of ["clay", "clothed"]) {
        a.setOutfit(mat);
        render(view);
        result.images[key + "-" + mat] = r.domElement
          .toDataURL("image/jpeg", 0.93)
          .split(",")[1];
      }
  };
  measure("ik", true);
  if (edited) {
    daily.editor.freeze();
    daily.editor.apply();
  } else reset();
  measure("fk", false);
  for (const key of [
    "helper",
    "roll",
    "scapula",
    "scale",
    "translation",
    "all",
    ...channels,
  ]) {
    reset();
    for (const s of ["L", "R"]) {
      const restore = (n, parent) => {
        const b = bones[n + s];
        b.position.copy(rig.local[n + s]);
        b.scale.setScalar(1);
        b.quaternion.copy(
          rig.rot[parent]
            .clone()
            .invert()
            .multiply(rig.rot[n + s]),
        );
      };
      if (key === "helper") {
        const b = bones["Elbow" + s];
        b.quaternion
          .copy(bones["Fore" + s].quaternion)
          .multiply(rig.rot["Fore" + s].clone().invert())
          .multiply(rig.rot["Elbow" + s]);
        b.position.copy(rig.local[b.name]);
        b.scale.setScalar(1);
      }
      if (key === "scale") bones["Elbow" + s].scale.setScalar(1);
      if (key === "translation")
        bones["Elbow" + s].position.copy(rig.local["Elbow" + s]);
      if (key === "roll")
        for (let i = 1; i <= 3; i++) restore("Roll" + i, "Fore" + s);
      if (key === "scapula") restore("Scapula", "Thorax");
    }
    for (const m of meshes)
      for (const [n, i] of Object.entries(m.morphTargetDictionary ?? {}))
        if (key === "all" || key === n) m.morphTargetInfluences[i] = 0;
    measure(
      key,
      [
        "helper",
        "roll",
        "scale",
        "translation",
        "all",
        "ReachL",
        "BendL",
        "BendR",
        "scapula",
      ].includes(key),
    );
  }
  reset();
  return result;
}
