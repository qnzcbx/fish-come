"""生产页重复换种与持续群游实测。"""

from fish_common import *

try:
    js("lab.manual(true)")
    pick("lod", 1)
    tests = js("""async()=>{
      const log=[]
      for(let i=1;i<=105;i++){
        await pick('strip',i%5)
        await new Promise(requestAnimationFrame)
        log.push({...lab.pool.counts,...lab.r.info.memory, programs:lab.r.info.programs.length})
      }
      return log
    }""")
    print(tests[0], tests[-1], flush=True)
    save("switch", tests)
    pick("lod", 0)
    pick("modes", 3)
    pick("count", 5)
    pick("mix", 1)
    js("lab.manual(false)")
    history = []
    start = time.monotonic()
    while True:
        stat = js(
            """()=>({...lab.state,...lab.r.info.memory,programs:lab.r.info.programs.length,frame:lab.r.info.render.frame,fish:lab.actors.length,lost:lab.r.getContext().isContextLost()})"""
        )
        stat["seconds"] = time.monotonic() - start
        history.append(stat)
        save("soak", dict(renderer=renderer, history=history, errors=errors))
        if len(history) % 6 == 1:
            print(stat, flush=True)
        if stat["seconds"] >= 300:
            break
        p.wait_for_timeout(10000)
    after = js(
        "async()=>{lab.dispose();await new Promise(requestAnimationFrame);return {...lab.pool.counts,...lab.r.info.memory,programs:lab.r.info.programs.length}}"
    )
    save("soak", dict(renderer=renderer, history=history, after=after, errors=errors))
    print(after)
    assert all(x["fish"] == 200 and not x["lost"] and x["ready"] for x in history)
    assert not after["items"] and not after["textures"] and not after["geometries"]
    for sets in [history[1:], tests[5:]]:
        for k in ["items", "refs", "textures", "geometries", "programs"]:
            assert len({i[k] for i in sets}) == 1, k
finally:
    done()
