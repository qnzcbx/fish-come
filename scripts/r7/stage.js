() => {
  r.setAnimationLoop(null)
  const V = T.Vector3
  const obs = new T.PerspectiveCamera(46, cam.aspect, 0.012, 300)
  const at = (name) => a.bones[name].getWorldPosition(new V())
  const step = (dt = 0.05, count = 1) => {
    for (let i = 0; i < count; i++) {
      ctl.tick(dt)
      W.tick(dt, c.env.sky.dark > 0.5)
      R.tick(dt)
      W.dress(scene, R.bodyYaw, cam.position.clone(), dt)
      cam.updateMatrixWorld()
    }
  }
  const until = (name) => {
    let i = 0
    while (W.state().phase !== name && i++ < 240) step()
    if (i >= 240) throw Error(W.state().phase + "无法进入" + name)
  }
  function snap(v) {
    let camera = cam
    const external = A && !R.hands && v !== "eye"
    if (external) {
      const p = A.group.position
      let focus = p.clone().add(new V(0, F.seated ? 0.78 : 0.97, 0))
      const close = v === "close"
      if (close) {
        focus = at(
          (W.state().item === "watch" && !L.active()) || W.state().contact
            ? "HandL"
            : "HandR",
        )
        if (L.active()) focus.lerp(L.m.point, 0.27)
        else if (W.state().item === "phone")
          focus.lerp(W.inspect().device.root.getWorldPosition(new V()), 0.65)
      }
      if (F.seat === "DeskSeat" && !close) focus.z -= 0.32
      const side =
        F.seat === "DeskSeat"
          ? new V(2.29, 0.12, 0.04)
          : p.z > 4.65
            ? new V(1.43, 0.08, p.z < 5.18 ? -2.23 : 2.23)
            : p.x > 3.6
              ? new V(-2.69, 0.07, 0.28)
              : new V(2.72, 0.08, -0.39)
      obs.position
        .copy(focus)
        .add(
          close
            ? new V(0.29, 0.178, 0.24)
            : v === "front"
              ? new V(0, 0.07, -2.45)
              : side,
        )
      obs.lookAt(focus)
      obs.layers.enable(2)
      camera = obs
      a.setVisibility(true, false)
    }
    r.render(scene, camera)
    const img = r.domElement.toDataURL("image/jpeg", 0.9)
    if (external) {
      a.setVisibility(true, true)
      A.clip()
    }
    return img
  }
  const vec = (v) => v.toArray().map((x) => Math.round(x * 1000))
  function status() {
    const q = W.state(),
      l = L.state()
    const info = {
      phase: q.phase,
      progress: q.progress,
      t: l.t,
      cam: vec(cam.position),
      held: l.held,
      matrix: l.error,
      seat: F.seat,
    }
    if (A) {
      info.IK = ["L", "R"].map((s) => {
        const h = a.state.limbs[s]
        return +(h.goal.distanceTo(h.hand) * 1000).toFixed(2)
      })
      info.reach = +((L.active() ? L.m.metrics().error : 0) * 1000).toFixed(2)
      info.joints = Object.fromEntries(
        [
          "Eye",
          "UpperL",
          "ForeL",
          "UpperR",
          "HandR",
          "ForeR",
          "HandL",
          "Hips",
          "ShinL",
          "FootL",
        ].map((n) => [n, vec(at(n))]),
      )
      if (q.contact) info.touch = A.touchError() * 1000
    }
    return info
  }
  Object.assign(window, { step, until, snap, status7: status, at })
  step(0)
}
