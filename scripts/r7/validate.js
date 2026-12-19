async () => {
  const out = {},
    check = (x, msg) => {
      if (!x) throw Error(msg)
    }
  const mat = (o) => o.matrixWorld.elements.slice()
  const props = [L.p.cup, L.p.pot],
    initial = props.map(mat),
    parents = props.map((o) => o.parent)
  function clean() {
    step()
    check(
      !W.active() &&
        !R.hands &&
        !W.legacy() &&
        A.group.visible &&
        W.state().attached,
      "动作未复位",
    )
    check(!W.inspect().device.root.visible, "残留手机")
    check(
      props.every(
        (o, j) =>
          o.parent === parents[j] &&
          mat(o).every((v, i) => Math.abs(v - initial[j][i]) < 1e-6),
      ),
      "锚点发生变化",
    )
    check(
      scene.children.filter((o) => o.name === "playerBody").length === 1,
      "重复身体",
    )
    for (const bone of Object.values(a.bones))
      check(bone.matrixWorld.elements.every(Number.isFinite), "无效骨骼")
  }
  const frame = () => {
    r.info.reset()
    r.render(scene, cam)
    return [
      r.info.memory.geometries,
      r.info.memory.textures,
      r.info.programs.length,
    ]
  }
  out.geometry = []
  for (let i = 0; i < 4; i++) {
    for (const k of [
      "KeyT",
      "KeyT",
      "KeyT",
      "KeyB",
      "KeyB",
      "KeyB",
      "Escape",
    ]) {
      c.command(k)
      step(i % 2 ? 0.1 : 0.033, 2)
    }
    step(0.1, 20)
    clean()
    W.toggle()
    until("InspectWatch")
    frame()
    W.toggle("phone")
    until("InspectPhone")
    frame()
    dispatchEvent(new Event("blur"))
    step(0.1, 16)
    clean()
    L.begin("cup")
    until("Hold")
    L.sip()
    step(0.1, 8)
    dispatchEvent(new Event("blur"))
    clean()
    L.begin("pot")
    step(0.1, 15)
    W.cancel()
    step(0.1, 40)
    clean()
    out.geometry.push(frame())
  }
  const steady = out.geometry.slice(1)
  check(
    steady.every((x) => x.every((v, i) => Math.abs(v - steady[0][i]) <= 1)),
    "资源增长",
  )
  const neck = a.meshes.find((m) => m.name === "ShirtNeck")
  const v = new T.Vector3()
  function detect() {
    if (!neck.visible) return 0
    let n = 0
    for (let i = 0; i < neck.geometry.attributes.position.count; i += 2) {
      neck.getVertexPosition(i, v).applyMatrix4(neck.matrixWorld).project(cam)
      if (Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) < 1) n++
    }
    return n
  }
  c.view(0)
  step()
  out.collar = []
  for (let i = 0; i <= 40; i++) {
    cam.rotation.x = -0.24 - i * 0.017
    step(0.025)
    const n = detect()
    if (n) out.collar.push([i, n])
  }
  cam.rotation.x = -0.04
  step()
  F.act()
  for (let i = 0; i < 52; i++) {
    step(0.025)
    const n = detect()
    if (n) out.collar.push(["rise" + i, n])
  }
  check(!F.seated && !F.busy, "起身")
  F.stage(2.55, 3.26)
  cam.rotation.set(-0.2, 0, 0, "YXZ")
  step(0.05, 10)
  out.move = []
  for (const [x, z] of [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, 0],
  ]) {
    ctl.axes(x, z)
    step(0.05, 12)
    out.move.push([F.p.x, F.p.z, F.speed])
    clean()
  }
  W.toggle()
  step(0.1, 4)
  const start = { ...F.p }
  ctl.axes(1, 1)
  step(0.1, 7)
  ctl.axes(0, 0)
  check(Math.hypot(start.x - F.p.x, start.z - F.p.z) < 0.001, "看表时走动")
  W.cancel()
  step(0.1, 10)
  clean()
  const rack = () => {
    F.stage(0.9, 2.4)
    cam.lookAt(0.245, 1.24, 2.31)
    cam.updateMatrixWorld()
    F.act()
  }
  const waitHands = async () => {
    for (let k = 0; k < 300 && !R.hands; k++)
      await new Promise((ok) => setTimeout(ok, 20))
    check(R.hands, "取竿失败")
  }
  const b = c.site.bench
  rack()
  F.cancel()
  await new Promise((ok) => setTimeout(ok, 650))
  clean()
  out.rod = []
  for (let i = 0; i < 3; i++) {
    rack()
    await waitHands()
    step(0.05, 51)
    check(!A.group.visible && W.legacy() && R.hands, "持竿出现重复身体")
    frame()
    if (i === 0) {
      F.stage(b.x, b.z - 0.045, true)
      cam.rotation.set(-0.235, 0, 0, "YXZ")
      step(0.05, 15)
      F.act()
      step(0.05, 296)
      F.act()
      step(0.05, 100)
      out.waiting = R.state().phase
      check(out.waiting === "Waiting", "展开线组失败")
      W.toggle()
      step(0.05, 20)
      out.watch = W.state().phase
      W.cancel(true)
      R.reset()
    } else {
      W.toggle()
      step(0.05, 21)
      out.carry = W.state().phase
      W.cancel(true)
      rack()
      step(0.05, 52)
    }
    clean()
    out.rod.push(frame())
  }
  c.view(0)
  step()
  clean()
  check(
    out.rod[1].every((v, i) => v === out.rod[2][i]),
    "归竿后资源增长",
  )
  out.before = frame()
  const device = W.inspect().device
  W.dispose()
  out.after = frame()
  check(!A.group.parent && !W.avatar && !device.root.parent, "销毁失败")
  return out
}
