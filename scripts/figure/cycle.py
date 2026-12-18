"""逐帧验证两种手臂动作，记录骨骼转角和实际蒙皮后的位移。"""

from verify import save
import base64


def cycle(p, d, arm):
    from PIL import Image
    from io import BytesIO

    # 一次完整往返，每帧在多视口实际绘制，并跟踪肩胛、指节和布面位置。
    p.set_viewport_size(dict(width=836, height=470))
    p.wait_for_function("studio.renderer.domElement.width===836")
    p.evaluate(
        "o=>studio.show(o)",
        dict(view=33 if arm else 40, pose=2 if arm else 1, t=2 if arm else 3),
    )
    data = p.evaluate(
        """async arm=>{
      const s=studio,bones=Object.keys(s.r.delta).filter(n=>/^(Scapula|Clav|Upper|Fore|Elbow|Roll|Hand|D)/.test(n))
      const old={}, prior=[],frames=[],shots=[],maxStep={},edge={},pt=s.cam.position.clone()
      const parts=s.meshes.filter(m=>/^(Body|Biceps|Shirt|ShirtCollar|ShirtStand|Arms)$/.test(m.name))
      for(let i=0;i<=360;i++){
        const t=((arm?2:3)+i/60)%6
        s.advance(t);s.draw()
        const row=[t,arm?s.state.angle:s.state.reach.L]
        for(const b of bones){
          const q=s.r.delta[b]
          if(i)maxStep[b]=Math.max(maxStep[b]||0,old[b].angleTo(q)*180/Math.PI)
          old[b]=q.clone()
        }
        let k=0
        for(const m of parts){
          let movement=0
          for(let j=0;j<m.geometry.attributes.position.count;j+=23){
            m.getVertexPosition(j,pt).applyMatrix4(m.matrixWorld)
            if(i)movement=Math.max(movement,1000*pt.distanceTo(prior[k]))
            prior[k++]=pt.clone()
          }
          edge[m.name]=Math.max(movement,edge[m.name]||0)
          row.push(movement)
        }
        frames.push(row)
        if(i%15===0)shots.push(s.renderer.domElement.toDataURL('image/jpeg',.91))
        if(i%10===0)await new Promise(resolve=>requestAnimationFrame(resolve))
      }
      return {columns:['t',arm?'angle':'reach',...parts.map(m=>m.name)],frames,maxStep,edge,shots}
    }""",
        arm,
    )
    shots = data.pop("shots")
    save(d / "cycle.json", data)
    assert max(data["maxStep"].values()) < 7 and max(data["edge"].values()) < 50
    assert (
        abs(data["frames"][180][1] - (120 if arm else 1)) < 0.001
        and data["frames"][-1][1] < 0.001
    )
    for j, title in [(0, "up"), (12, "down")]:
        grid = Image.new("RGB", (3 * 836, 4 * 470), "white")
        for i, s in enumerate(shots[j : j + 12]):
            im = Image.open(BytesIO(base64.b64decode(s.split(",")[1])))
            grid.paste(im, (i % 3 * 836, i // 3 * 470))
        grid.save(d / (title + ".jpg"), quality=95)
