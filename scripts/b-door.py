"""在门扇扫过的位置分别阻挡开门和关门，验证实际按键、提示和事件。"""
from b_common import p, go, settle, save, finish

log = {'gpu': go(), 'actions': []}
try:
    p.keyboard.press('e')
    p.wait_for_function("cabin.walk.state().posture==='standing'")
    for z, action, stage in [(4.45, '开门', 'cancel'), (3.36, '开门', 'complete'),
                             (4.45, '关门', 'cancel'), (3.36, '关门', 'complete')]:
        # 单独布置受阻测试点，连续行走另由 b-route 验证。
        p.evaluate("z=>Object.assign(cabin.walk.p,{x:1.21,z})", z)
        settle()
        p.evaluate("""()=>cabin.inspect().cam.lookAt(...cabin.walk.use.targets.find(t=>t.id==='door').anchor)""")
        p.wait_for_function("a=>document.querySelector('button.action').textContent.includes(a)", arg=action, timeout=8000)
        p.keyboard.press('e')
        p.wait_for_function("!cabin.walk.state().busy")
        settle()
        event = p.evaluate("cabin.walk.use.events.at(-1)")
        assert event == dict(id='door', action=action, stage=stage), event
        if stage == 'cancel':
            assert '退开' in p.locator('button.action').inner_text()
        log['actions'].append(event)
    assert p.evaluate("cabin.walk.state().values.door===0")
    log['passed'] = True
finally:
    save('door', log)
    finish()

