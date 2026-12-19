() => {
  const { Vector3: V } = T,
    pt = new V()
  const mesh = (n) => a.meshes.find((m) => m.name === n)
  const mm = (x) => Math.round(x * 1e5) * 0.01
  function scan(name, fn, stride = 1) {
    const m = mesh(name),
      { position, skinIndex } = m.geometry.attributes
    for (let i = 0; i < position.count; i += stride) {
      m.getVertexPosition(i, pt).applyMatrix4(m.matrixWorld)
      fn(pt, m.skeleton.bones[skinIndex.getX(i)].name)
    }
  }
  function feet() {
    const bank = F.seat === "FishingBench",
      g = A.group.position,
      site = c.site,
      seat = bank ? site.bench.y + site.bench.height : 0.45
    let hip = 10,
      knee = 10,
      thigh = 0
    scan("Pants", (v) => {
      if (v.y > seat - 0.134 && Math.abs(v.z - g.z) < 0.155)
        hip = Math.min(hip, v.y - seat)
      if (!bank && v.y > 0.39) knee = Math.min(knee, v.z - 0.89)
      thigh = Math.max(thigh, v.y)
    })
    const sole = ["L", "R"].map((s) => {
      let gap = 10
      scan(
        "ShoeSole" + s,
        (v) => (gap = Math.min(gap, v.y - site.floor(v.x, v.z))),
      )
      return mm(gap)
    })
    return { sole, seat: mm(hip), knee: mm(knee), eye: mm(a.eye().y - g.y) }
  }
  function clearance(stride = 6) {
    let table = 5,
      sleeve = 5
    for (let key of ["Arms", "Shirt"]) {
      scan(
        key,
        (v, n) => {
          if (!n.endsWith("R") || v.z > 0.89 || v.x < 1 || v.x > 2.8) return
          if (key === "Arms") table = Math.min(table, v.y - 0.76)
          else sleeve = Math.min(sleeve, v.y - 0.76)
        },
        stride,
      )
    }
    return [mm(table), mm(sleeve)]
  }
  function objectGap(id) {
    const tea = id === "cup" || id === "pot",
      phone = id === "phone"
    const grip = tea ? L.p[id] : W.inspect().device.root
    const inv = grip.matrixWorld.clone().invert()
    const handles =
      id === "cup"
        ? [
            [45, 58],
            [58, 61],
            [68, 55],
            [68, 41],
            [58, 27],
            [40, 24],
          ]
        : [
            [64, 97],
            [92, 106],
            [113, 97],
            [120, 76],
            [115, 52],
            [96, 35],
            [67, 30],
          ]
    const path = new T.CatmullRomCurve3(
      handles.map(([x, y]) => new V(x, y, 0)),
    ).getPoints(110)
    const gaps = {}
    scan("Arms", (v, n) => {
      if (!/^D.*R$/.test(n)) return
      const k = n.slice(0, 2)
      let d = 100
      if (tea) {
        v.applyMatrix4(inv).multiplyScalar(1000)
        if (id === "cup") v.applyAxisAngle(new V(0, 1, 0), 0.28)
        for (const p of path)
          d = Math.min(d, p.distanceTo(v) - (id === "cup" ? 4.3 : 7.4))
      } else if (phone) {
        v.applyMatrix4(inv)
        const x = Math.abs(v.x) - 35.9,
          y = Math.abs(v.y) - 74.8,
          z = Math.abs(v.z) - 4.45
        d =
          Math.hypot(Math.max(0, x), Math.max(0, y), Math.max(0, z)) +
          Math.min(0, Math.max(x, y, z))
      } else d = 1000 * v.distanceTo(L.p.paper.corner)
      gaps[k] = Math.round(Math.min(gaps[k] ?? 100, d) * 100) / 100
    })
    return gaps
  }
  const track = (name, limit, delta = 0.05) => {
    let samples = [],
      prev = {},
      worst = 0,
      maxKey = ""
    for (let i = 0; i < limit; i++) {
      step(delta)
      const { phase, t, sipping, held, contact } = L.state(),
        h = a.state.limbs.R
      const jump = {}
      for (const [key, bone] of Object.entries(a.bones)) {
        if (!bone.matrixWorld.elements.every(Number.isFinite))
          throw Error("骨骼异常" + key)
        if (prev[key]) {
          const angle = (prev[key].angleTo(bone.quaternion) * 180) / Math.PI
          if (angle > worst) {
            worst = angle
            maxKey = key
          }
          if (angle > 40) jump[key] = +angle.toFixed(1)
        }
        prev[key] = bone.quaternion.clone()
      }
      const gap = !i || i % 2 === 0 || t === 1 ? clearance() : []
      const q = a.rig.delta.ForeR.clone().invert().multiply(h.q)
      const rec = {
        angle: Math.round((Math.atan2(q.y, q.w) * 360) / Math.PI),
        pos: [h.elbow, h.hand].map((v) =>
          v.toArray().map((x) => Math.round(x * 1000)),
        ),
        i,
        phase,
        t,
        sipping,
        held,
        contact,
        error: mm(h.goal.distanceTo(h.hand)),
        gap,
        jump,
        eye: cam.position.toArray(),
      }
      if ((phase === "Turn" || phase === "Lift") && t === 1)
        rec.proximity = objectGap(name)
      samples.push(rec)
      if (phase === "Idle" || phase === "Hold" || phase === "Read") break
    }
    return { samples, worst, maxKey, matrix: L.state().error }
  }
  Object.assign(window, { feet, clearance, objectGap, track })
}
