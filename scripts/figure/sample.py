"""读取 Three.js 的实际关节矩阵，供离线肩、髋、膝和指节矫正使用。"""

from verify import browser, sync_playwright, url, save, Path

with sync_playwright() as pw:
    b = browser(pw, "mx")
    p = b.new_page()
    p.goto(url + "body-lab.html?model=base&clean")
    p.wait_for_function("!!window.studio")
    data = p.evaluate("""async ()=>{
        const out={}
        for(const [key,pose,re] of [['Flex',14,/^(Upper|Fore|Elbow|Roll)/],['Check',16,/^(Upper|Fore|Elbow|Roll)/],['Raise',2,/^(Scapula|Clav|Upper|Fore|Elbow|Thorax|Chest|Spine|Neck|Head|Hips)/],['Reach',1,/^(Scapula|Clav|Upper|Fore|Elbow|Roll|Thorax|Chest|Spine|Neck)/],['Seated',5,/^(Thigh|Hips|Spine|Knee|Shin|Chest|Thorax)/],['Grip',9,/^(D|Hand|Palm|Roll).*R$/]]){
            await studio.show({pose,t:0,correct:true})
            const b=studio.meshes.find(m=>m.name==='Arms').skeleton
            out[key]=Object.fromEntries(b.bones.map((x,i)=>[x.name,Array.from(b.boneMatrices.slice(i*16,i*16+16))]).filter(([k])=>re.test(k)))
        }
        for(const a of [45,90,120]){
            await studio.show({pose:2,t:2+3/Math.PI*Math.acos(1-a/60)})
            const b=studio.meshes.find(m=>m.name==='Arms').skeleton
            out[a===90?'Raise':'Raise'+a]=Object.fromEntries(b.bones.map((x,i)=>[x.name,Array.from(b.boneMatrices.slice(i*16,i*16+16))]).filter(([k])=>/^(Scapula|Clav|Upper|Fore|Elbow|Roll|Thorax|Chest|Spine|Neck|Head|Hips)/.test(k)))
        }
        return out
    }""")
    save(Path(__file__).with_name("sample.json"), data)
    b.close()
