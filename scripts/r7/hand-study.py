"""同一坐姿采样不同手指开度，比较腕骨、食指与拇指的相对位置。"""

from session import *

with sync_playwright() as pw:
    b = browser(pw, "xe")
    p = start(b)
    p.evaluate("""()=>{W.toggle();until('InspectWatch')
 const sample=a.sample
 a.sample=(layer,t)=>{
   const h=layer.hands.L
   const [curl,spread,thumb,yaw]=window.variant
   h.grip={curl:Array.from({length:4},(_,i)=>[curl+5*i,68+9*i,116+9*i,(i-1.5)*spread]),thumb}
   h.q.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),yaw*.01745))
   return sample(layer,t)
 }
 }""")
    for i, (c, s, t) in enumerate(
        [
            (24, -4, [13, -10, 4, 4, -8, 1, 4, -12, 1]),
            (31, -5, [20, -6, 1, 1, -3, 0, 5, -6, 0]),
            (24, -6, [12, -12, 2, 2, -7, 2, 2, -5, 0]),
            (32, -3, [9, -12, 1, 6, -11, 0, 6, -7, 1]),
        ]
    ):
        for j, yaw in enumerate([0, -8, 10]):
            v = p.evaluate(
                """v=>{window.variant=v;step();const project=n=>at(n).project(cam).toArray().slice(0,2).map(i=>Math.round(i*100));return [project("D13L"),project("D23L")]}""",
                [c, s, t, yaw],
            )
            print(i, j, v, flush=True)
            photo(p, out / "study" / "hand" / f"{3 * i + j}.jpg")
    p.close()
    b.close()
