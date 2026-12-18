"""分开运行两张显卡，不录屏，帧间隔来自相邻浏览器刷新回调。"""

from fish_common import *

try:
    js("lab.manual(true)")
    assert "MX330" in renderer if card == "mx" else "Iris" in renderer
    samples = []
    measure = """async()=>{
        const {r}=lab,gl=r.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
        const dt=[],motion=[],submit=[],gpu=[],pending=[]
        let last=0
        for(let i=-12;i<48;i++){
            const t=await new Promise(requestAnimationFrame)
            if(i>=0)dt.push(t-last)
            last=t
            const start=performance.now()
            lab.simulate(1/60)
            const now=performance.now()
            if(i>=0&&ext){
                const q=gl.createQuery();pending.push(q)
                gl.beginQuery(ext.TIME_ELAPSED_EXT,q)
            }
            lab.draw()
            if(i>=0&&ext)gl.endQuery(ext.TIME_ELAPSED_EXT)
            if(i>=0){motion.push(now-start);submit.push(performance.now()-start)}
        }
        for(const q of pending){
            while(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))await new Promise(requestAnimationFrame)
            gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6)
            gl.deleteQuery(q)
        }
        let bytes=0
        const seen=new Set()
        for(const g of lab.groups){
            const {geometry,atlas,head,cover}=g.batch.lease.asset
            if(!seen.has(geometry)){
                bytes+=geometry.index.array.byteLength+geometry.attributes.position.data.array.byteLength
                seen.add(geometry)
            }
            for (const t of [atlas,head,cover])if(!seen.has(t)){
                bytes+=t.image.width*t.image.height*4*4/3
                seen.add(t)
            }
            bytes+=g.batch.buffer.byteLength+g.batch.mesh.instanceMatrix.array.byteLength
        }
        return {dt,motion,submit,gpu:ext&&!gl.getParameter(ext.GPU_DISJOINT_EXT)?gpu:[],bytes:Math.round(bytes),...lab.state,...r.info.memory,...r.info.render,programs:r.info.programs.length,n:lab.actors.length}
    }"""

    def sample(name, parse=None):
        m = js(measure)
        samples.append(dict(name=name, parse=parse, **m))
        print(name, m["calls"], m["triangles"], len(m["gpu"]), flush=True)
        save("perf-" + card, dict(renderer=renderer, samples=samples, errors=errors))

    for i, k in enumerate(ids):
        pick("strip", i)
        for l in [2, 1, 0]:
            start = js("lab.pool.stats.parsing")
            pick("lod", l + 1)
            sample(k + "-" + str(l), js("lab.pool.stats.parsing") - start)
    pick("strip", 0)
    pick("lod", 0)
    pick("modes", 3)
    for mix in range(2):
        pick("mix", mix)
        for i in range(6):
            pick("count", i)
            sample("mixed" if mix else "same")
    for i in [1, 2]:
        pick("engine", i)
        sample(["", "separate", "still"][i])
    pick("engine", 0)
    for i in [2, 1]:
        pick("lod", i)
        sample("forced" + str(i - 1))
finally:
    done()
