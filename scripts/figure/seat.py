"""在调整骨架、木凳或坐姿后，重新提取标准坐姿的下肢骨矩阵。"""

from verify import browser, sync_playwright, url, save, Path

with sync_playwright() as pw:
    b = browser(pw, "xe")
    p = b.new_page()
    p.goto(url + "body-lab.html?pose=11")
    p.wait_for_function("!!window.studio")
    data = p.evaluate("""()=>{
 const b=studio.meshes.find(m=>m.name==='Pants').skeleton
 return Object.fromEntries(b.bones.map((x,i)=>[x.name,Array.from(b.boneMatrices.slice(i*16,i*16+16))]).filter(([k])=>/^(Thigh|Shin|Hips|Knee)/.test(k)))
 }""")
    assert len(data) == 7
    save(Path(__file__).with_name("seat.json"), data)
    b.close()
