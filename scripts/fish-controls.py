"""核对观察控件、连续缩放换档、相位和实际照明预设。"""

from fish_common import *

try:
    p.locator("#pause").click()
    t = js("lab.actors[0].state.t")
    p.locator("#step").click()
    assert abs(js("lab.actors[0].state.t") - t - 1 / 60) < 1e-6
    for i in range(8):
        pick("light", i)
        pic("light-" + str(i))
    pick("light", 0)
    p.locator("#wire").check()
    p.locator("#axes").check()
    js("lab.draw()")
    assert js("lab.r.info.render.calls") >= 4
    pic("wire")
    p.locator("#wire").uncheck()
    p.locator("#axes").uncheck()
    pick("modes", 1)
    pick("model", 2)
    assert js("lab.state.level") == [0, 2]
    pic("lod")
    pick("modes", 0)
    phase = js("lab.actors[0].state.phase")
    for zoom, expected in [(0.3, 1), (0.11, 1), (1, 0)]:
        js("async z=>{lab.focus(0,0,z);await lab.build(false)}", zoom)
        assert js("lab.state.level") == [expected]
        assert js("lab.actors[0].state.phase") == phase
    p.locator("#quality").click()
    js("async()=>{lab.focus(0,0,.11);await lab.build(false)}")
    assert js("lab.state.level") == [2]
    p.locator("#reset").click()
    p.wait_for_function("lab.state.ready&&lab.state.level[0]===0")
    js("""async()=>{
      const buttons=document.querySelectorAll('#strip button')
      for(let i=0;i<21;i++) buttons[i%5].click()
      await pick('strip',3)
      await pick('motions',11)
    }""")
    p.wait_for_timeout(550)
    assert js("lab.actors[0].fish.id") == "yaritanago"
    assert js("lab.pool.counts.items") == 4
    print(js("lab.state"))
    save(
        "controls",
        dict(
            renderer=renderer, errors=errors, warnings=warnings, state=js("lab.state")
        ),
    )
finally:
    done()
