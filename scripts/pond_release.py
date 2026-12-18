"""裁剪后复测，随后独立统计 WebGL 存储。"""

import ast
from pond_check import *
import cabin_bench

# 复用上一轮的分配探针，避免导入模块时写入历史目录。
tree = ast.parse(Path("scripts/cabin_gpu.py").read_text(encoding="utf8"))
probe = next(
    n.value.value
    for n in tree.body
    if isinstance(n, ast.Assign) and n.targets[0].id == "instrument"
)
probe = probe.replace(
    "[scene,arm.root,grip.held]",
    "[scene,arm.root,grip.held,...(cabin.pond?.()?[cabin.pond().scene]:[])]",
)


def inventory(b, q, stage):
    p = page(b)
    p.add_init_script(probe)
    enter(p, stage, q)
    if stage != "base":
        p.wait_for_function("c.pond()?.ready")
        p.evaluate("window.aqua=c.pond();window.wild=aqua.wild")
    d = {}
    for k in ["window", "bank", "shoal", "lilies"]:
        move(p, k)
        if k != "window" and stage == "eco":
            p.wait_for_function("aqua.fish.ready")
        settle(p)
        d[k] = p.evaluate("inventory()")
    if stage == "eco" and q == "high":
        p.evaluate("""()=>{
   const f=window.actor=wild.fish[12],p=f.body.pos
   window.id=f.id
   const yaw=f.body.state.yaw
   const old=p.clone()
   wild.take(id)
   window.follow=()=>{
     c.control.preset(1)
     a.cam.position.set(p.x+Math.sin(yaw)*f.L*1.36,Math.min(-.66,p.y+.05),p.z+Math.cos(yaw)*f.L*1.36)
     a.cam.lookAt(p)
   }
   follow();if(!old.equals(p))throw Error("接管发生位移")
  }""")
        p.wait_for_function("actor.lod===0&&aqua.stats().counts[0]>0")
        settle(p)
        d["close"] = p.evaluate("inventory()")
        d["before"] = p.evaluate(
            "[aqua.stats(),actor.body.save(),aqua.fish.anchors(id)]"
        )
        move(p, "window")
        p.wait_for_function("aqua.stats().items===8", timeout=90000)
        d["free"] = p.evaluate("[aqua.stats(),actor.body.save()]")
        p.evaluate("follow()")
        p.wait_for_function("aqua.stats().counts[0]>0")
        settle(p)
        assert p.evaluate(
            "wild.ids.get(id)===actor&&actor.controlled&&!!aqua.fish.anchors(id)"
        )
        d["again"] = (
            p.evaluate("""()=>{const pos=actor.body.pos.clone();wild.release(id)
   if(!pos.equals(actor.body.pos))throw Error("释放发生位移")
   return [aqua.stats(),actor.body.save(),aqua.fish.anchors(id)]}""")
        )
        d["renew"] = p.evaluate("inventory()")
    save(B / "memory" / (stage + "-" + q + ".json"), d)
    print(
        q,
        stage,
        {
            k: round(sum(x["bytes"] for x in v["allocations"]) / 2**20, 2)
            for k, v in d.items()
            if isinstance(v, dict)
        },
        flush=True,
    )
    assert not p.errors, p.errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        if "memory" not in sys.argv:
            cabin_bench.out = B
            for card in ["mx", "xe"]:
                b = browser(pw, card)
                for q in ["high", "low"]:
                    for stage in ["base", "eco"] if q == "high" else ["eco", "base"]:
                        if not (
                            B / "release" / stage / (card + "-" + q + ".json")
                        ).exists():
                            bench(
                                b,
                                card,
                                q,
                                stage,
                                "release",
                                [
                                    "window",
                                    "back",
                                    "bank",
                                    "shoal",
                                    "lilies",
                                    "dusk",
                                    "night",
                                    "rain",
                                ],
                                26,
                            )
                b.close()
        if "bench" not in sys.argv:
            b = browser(pw, "mx")
            for q in ["low", "high"]:
                for stage in ["base", "eco"]:
                    inventory(b, q, stage)
            b.close()
