"""固定采样时间，以实验室真实 WebGL 输出制作样片和逐帧对照。"""

from fish_common import *
import subprocess

try:
    p.wait_for_timeout(1200)
    pic("fish")
    js("""()=>{
        lab.manual(true)
        const el=lab.r.domElement,c=document.createElement('canvas')
        c.width=el.width;c.height=el.height
        const ctx=c.getContext('2d')
        window.capture=(dt)=>{
          if(dt)lab.simulate(dt)
          lab.draw()
          const bg=ctx.createRadialGradient(500,230,20,500,230,700)
          const water=document.querySelector('#light').selectedIndex===2
          bg.addColorStop(0,water?'#4a9592':'#fffef9')
          bg.addColorStop(1,water?'#123940':'#e3e5dc')
          ctx.fillStyle=bg;ctx.fillRect(0,0,c.width,c.height)
          ctx.drawImage(el,0,0)
          return c.toDataURL('image/jpeg',.965).split(',')[1]
        }
    }""")

    def grab(dt=0):
        return base64.b64decode(js("dt=>capture(dt)", dt))

    def snap(label, dt=0):
        (folder / (label + ".jpg")).write_bytes(grab(dt))

    def focus(x, y, z):
        js(
            "v=>{const L=lab.actors[0].fish.length;lab.focus(v[0]*L,v[1]*L,v[2])}",
            [x, y, z],
        )

    def video(name, sections):
        proc = subprocess.Popen(
            [
                "ffmpeg",
                "-loglevel",
                "error",
                "-y",
                "-f",
                "image2pipe",
                "-framerate",
                "24",
                "-vcodec",
                "mjpeg",
                "-i",
                "-",
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-pix_fmt",
                "yuv420p",
                "-crf",
                "16",
                "-movflags",
                "+faststart",
                str(folder / (name + ".mp4")),
            ],
            stdin=subprocess.PIPE,
        )
        try:
            for action, frames in sections:
                pick("motions", action)
                for i in range(frames):
                    proc.stdin.write(grab(1 / 24))
        finally:
            proc.stdin.close()
            assert proc.wait() == 0

    pick("lod", 1)
    for i, k in enumerate(ids):
        folder = out / k
        folder.mkdir(exist_ok=True)
        pick("modes", 0)
        pick("strip", i)
        pick("motions", 3)
        js("lab.simulate(2)")
        for view, label in enumerate(
            ["side", "angle", "front", "rear", "top", "belly"]
        ):
            pick("views", view)
            focus(0, 0, (2.35 if k == "dojou" else 1.21) if view in (2, 3) else 1)
            snap(label)
        pick("views", 0)
        thin = k in ["motsugo", "dojou"]
        for label, x, y, z in [
            ("eye", 0.39, 0, 4.8 if thin else 3.75),
            ("scales", 0.025, 0, 6.4 if thin else 4.5),
            ("tail", -0.389, 0, 4.3 if k == "dojou" else 2.5),
            ("pectoral", 0.234, -0.065 if thin else -0.09, 4.5),
        ]:
            focus(x, y, z)
            snap(label)
        focus(0, 0, 1)
        pick("light", 2)
        snap("water")
        pick("light", 0)
        for j in range(3):
            pick("lod", 1 + j)
            snap("lod" + str(j))
        pick("lod", 1)
        focus(0, 0, 0.74)
        js("lab.view(.21,.86)")
        for a, name, step in [
            (1, "cruise", 0.087),
            (5, "turn", 0.103),
            (6, "burst", 0.05),
        ]:
            pick("motions", a)
            if a == 1:
                js("lab.simulate(1.2)")
            for n in range(8):
                snap(name + str(n), step)
        pick("motions", 1)
        js("lab.simulate(2)")
        pick("modes", 2)
        pick("mix", 0)
        snap("seeds")
        pick("modes", 1)
        snap("compare")
        if i == 0:
            pic("compare")
        print(k, flush=True)
        if "quick" not in sys.argv:
            focus(0, 0, 0.87)
            js("lab.view(.16,.4)")
            video("sync", [(1, 60), (5, 48), (6, 42), (7, 42)])
    folder = out
    pick("modes", 2)
    pick("mix", 1)
    pic("lengths")
    pick("modes", 3)
    pick("count", 2)
    pick("light", 2)
    pick("lod", 0)
    js("lab.simulate(2);lab.draw()")
    pic("school")
    if "quick" not in sys.argv:
        video("school", [(1, 120)])
    pick("count", 5)
    js("lab.simulate(1);lab.draw()")
    pic("crowd")
    pick("modes", 0)
    pick("strip", 0)
    pick("light", 0)
    p.set_viewport_size(dict(width=390, height=844))
    p.wait_for_timeout(700)
    js("lab.draw()")
    pic("mobile")
finally:
    done()
