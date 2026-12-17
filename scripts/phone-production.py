"""生产包只从可见控件和真实鼠标、触屏事件验证。"""
import os
os.environ['B_OUT']='artifacts/02-B/production'
from b_common import p,out,save,finish
log={}
try:
    p.goto(os.getenv('B_URL','http://127.0.0.1:5295/'),wait_until='networkidle',timeout=120000)
    p.wait_for_selector('.phone',timeout=120000)
    assert p.evaluate('!window.cabin')
    def hover(x,y):
        p.mouse.move(x,y)
        p.wait_for_function("""([x,y])=>{
          const canvas=document.querySelector('canvas')
          canvas.dispatchEvent(new PointerEvent('pointermove',{clientX:x,clientY:y,isPrimary:true}))
          return canvas.classList.contains('phone-hit')
        }""",arg=[x,y],timeout=60000)
    def shot(name):
        p.screenshot(path=out/(name+'.png'))
    p.locator('.phone').click()
    hover(839,511);shot('home')
    p.mouse.click(839,511)
    hover(685,240);shot('shop')
    p.touchscreen.tap(768,666)
    hover(718,506);shot('return')
    p.mouse.click(718,506)
    hover(690,238);shot('inbox')
    p.keyboard.press('t')
    p.wait_for_selector('.watch[aria-pressed="true"]')
    p.wait_for_timeout(2800)
    shot('watch')
    p.keyboard.press('Escape')
    p.wait_for_timeout(2300)
    shot('rest')
    assert p.evaluate("!window.cabin&&document.querySelectorAll('button[aria-pressed=true]').length===0")
    log['passed']=True
finally:
    save('result',log)
    finish()

