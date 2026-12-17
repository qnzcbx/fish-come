"""真实墙钟连续运行，期间保持同一页和同一个 WebGL 上下文。"""
import time
from b_common import b,p,url,go,pose,save,finish
# 避免开发服务在长测过程中响应其他验收脚本的保存操作。
p.route_web_socket('**/*',lambda ws:ws.connect_to_server().on_message(lambda data:None))
renderer=go(url+'?q=low')
log=dict(renderer=renderer,browser=b.version,samples=[],start=time.time())
def read():
    return p.evaluate("""()=>{const {r}=cabin.inspect();return {...cabin.metrics(),programs:r.info.programs.length,
    lost:r.getContext().isContextLost(),now:performance.now(),heap:performance.memory?.usedJSHeapSize,player:cabin.walk.state()}}""")
start=time.monotonic()
for i in range(62):
    time.sleep(max(0,start+i*10-time.monotonic()))
    sample=read()
    sample['elapsed']=time.monotonic()-start
    log['samples'].append(sample)
    save('soak',log)
    if i%6==0: print(round(sample['elapsed']),sample['completed'],sample['leaves'],flush=True)
    if i in (4,32):p.keyboard.press('e')
    if i in (5,33):p.keyboard.down('s')
    if i in (6,34):p.keyboard.up('s')
    if i in (7,35):p.keyboard.press('r')
    if i in (9,11,39,41):p.keyboard.press('n')
    if i in (16,46):p.keyboard.press('o')
    if i in (20,50):
        p.keyboard.press('f')
        pose([2.02,1.1,-1.87,2,-.61,-8,56])
    if i in (25,55):p.keyboard.press('r')
log['end']=time.time()
a=log['samples']
assert a[-1]['now']-a[0]['now']>=600000 and all(not x['lost'] for x in a)
assert all(y['completed']>x['completed'] and y['leaves']['alive']<=24 for x,y in zip(a,a[1:]))
assert a[-1]['leaves']['expired']>0
log['passed']=True
save('soak',log)
finish()
