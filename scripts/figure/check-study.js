// 实际蒙皮点、运动方向和相邻帧角度。单位采用毫米、度。
async () => {
  const s = studio,
    record = {};
  for (const pose of [1, 16]) {
    await s.show({ model: "angler", mode: 0, t: 0, view: 18, pose });
    const bones = Object.keys(s.r.delta).filter((n) =>
      /^(Scapula|Clav|Upper|Fore|Hand|D|Roll|Head|Neck)/.test(n),
    );
    const prev = {},
      step = {},
      frames = [];
    for (let i = 0; i <= 360; i++) {
      s.advance(i / 60);
      const { L, R } = s.state.limbs;
      for (const n of bones) {
        const q = s.r.delta[n];
        if (i)
          step[n] = Math.max(
            step[n] || 0,
            (prev[n].angleTo(q) * 180) / Math.PI,
          );
        prev[n] = q.clone();
      }
      if (i % 15 === 0) {
        const wrist = L.hand;
        const fore = wrist.clone().sub(L.elbow);
        const down = wrist.clone().set(0, -1, 0);
        const x = wrist.clone().set(1, 0, 0);
        const normal = x.clone().applyQuaternion(s.r.delta.Roll3L);
        const dial = wrist
          .clone()
          .addScaledVector(fore.clone().normalize(), -0.042)
          .addScaledVector(normal, 0.026);
        const angle = (a, b) => +((a.angleTo(b) * 180) / Math.PI).toFixed(2);
        const mm = (a) => a.toArray().map((x) => Math.round(x * 1000));
        frames.push({
          t: i / 60,
          wrist: mm(wrist),
          elbow: mm(L.elbow),
          bend: angle(fore, down.applyQuaternion(L.q)),
          gaze: angle(normal, s.r.pos("Eye").sub(dial)),
          palm: angle(x.applyQuaternion(L.q), wrist.clone().sub(R.hand)),
        });
      }
    }
    record[pose] = {
      frames,
      steps: Object.entries(step)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5),
    };
  }
  await s.show({ model: "base", pose: 0, view: 0, t: 0 });
  const f = s.meshes.find((m) => m.name === "Feet");
  const q = s.cam.position.clone();
  const soles = [Infinity, Infinity, Infinity, Infinity];
  for (let i = 0; i < f.geometry.attributes.position.count; i++) {
    f.getVertexPosition(i, q).applyMatrix4(f.matrixWorld);
    const j = (q.x > 0 ? 2 : 0) + (q.z > 0.08 ? 1 : 0);
    soles[j] = Math.min(soles[j], q.y * 1000);
  }
  record.soles = soles;
  return record;
};
