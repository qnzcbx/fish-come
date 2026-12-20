"""使用 Humanoit 自带的本机开发编辑器。独立浏览器按 review-guides 的方式调用正式命令处理器。"""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys,base64
out=Path(__file__).resolve().parents[1]/'views/g1'
url='http://127.0.0.1:5872/editor.html?qa=1&preset=neutral&motion=off'
def open_file(p,file):
    el=p.evaluate_handle("()=>{const f=document.createElement('input');f.type='file';return f}")
    el.as_element().set_input_files(str(file))
    print('Importing',file.name,flush=True)
    p.evaluate("""async f=>{
      const ctx=window.humanoit
      if(!await Promise.race([ctx.importDocument(f.files[0]),new Promise(r=>setTimeout(()=>r(false),120000))]))throw Error('载入失败 '+ document.body.innerText.slice(-205))
      const {runEditorCommand}=await import('/src/automation/editor.js')
      const options={signal:new AbortController().signal,capture:true,files:true,guard(){},progress(){}}
      window.cmd=(k,a={})=>runEditorCommand(ctx,'control','humanoit_'+k,a,options)
    }""",el)
    print('已开',p.evaluate('async()=>[humanoit.s.name,humanoit.s.engine,(await cmd("inspect")).busy,humanoit.s.look.hair]'),flush=True)

def write(p,path,expr):
    b64=p.evaluate("""async()=>{const bytes=await ("""+expr+""")
      return await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=no;r.readAsDataURL(new Blob([bytes]))})}""")
    (out/path).write_bytes(base64.b64decode(b64))

def shot(p,view='triptych',name='native-hair'):
    i=p.evaluate("""async view=>(await cmd('capture',{angle:view,focus:'head',width:view==='triptych'?1920:700,height:640})).image""",view)
    path=out/(name+('.png' if 'png' in i.get('mimeType','') else '.jpg'))
    path.write_bytes(base64.b64decode(i['data']))
    print(path.name,flush=True)

def run(p):
    p.on('pageerror',lambda ex:print('编辑器',str(ex)[:168],flush=True))
    p.on('console',lambda m:print(m.text[:116],flush=True) if m.type=='error' else None)
    p.goto(url,wait_until='domcontentloaded')
    print('Launched',flush=True)
    for i in range(12):
        try:
            p.wait_for_function('()=>window.humanoit&&!humanoit.loading',timeout=14500)
            break
        except Exception:
            print('启动中',flush=True)
    else:raise RuntimeError('编辑器未能启动')
    if 'saved' in sys.argv:
        open_file(p,out/'G1-185-Groom.humanoit')
        if 'export' in sys.argv:game(p)
        elif 'read' in sys.argv:reading(p)
        return
    open_file(p,out/'G1-185-Fit.humanoit')
    make(p)

def make(p):
    from groom import design
    recipe=design()
    p.evaluate('''async spec=>{
       const plan=await cmd('design_hair',{design:spec})
       if(!plan.researchOnly)throw Error('预期自绘发型使用研究标记')
       const fit=await cmd('apply_hair_design',{proposal:plan.proposal})
       if(!fit.visible)throw Error('头发未启用')
    }''',recipe)
    print("已应用原生设计",len(recipe["locks"]),flush=True)
    if 'plain' not in sys.argv:
        print("原生卷曲",p.evaluate('''async()=>{
            const {current}=await cmd('list_hairstyles')
            const groups=current.groups.filter(k=>/顶层波浪|侧扫|发旋/.test(k))
            const res=await cmd("curl_hair",{expected:current.revision,zone:'all',curl:{groups,radius:3.2,pitch:88,start:.14,flatness:.6,variation:.53,tip:.55}})
            return [res.changed,res.limited]
        }'''),flush=True)
    shot(p)
    summary=p.evaluate('''async()=>{
       const m=await cmd('measure_hair_guides')
       const h=humanoit.stage.figure.studio
       h.root.updateWorldMatrix(true,false)
       return {count:h.view.fibers.ids.length,matrix:h.root.matrixWorld.elements,locks:m.locks,source:humanoit.s.look.groom.title}
    }''')
    for a,b in zip(summary['locks'],recipe['locks']):
        assert a['name']==b['name']
        for k in ['width','depth','stagger']:a[k]=b[k]
    (out/'guides.json').write_text(json.dumps(summary,ensure_ascii=False),'utf8')
    print(summary['count'],summary['matrix'],len(summary['locks']),flush=True)
    write(p,'G1-185-Groom.humanoit',"(async()=>{const {bundle}=await import('/src/app/storage.js');return bundle(humanoit.snapshot())})()")
    for a in ['right','back','top']:
        shot(p,a,'native-'+a)
    if 'verify' in sys.argv:
        open_file(p,out/'G1-185-Groom.humanoit')
        shot(p,name='groom-reopen')
        print("重开",p.evaluate('''async()=>(await cmd('measure_hair_guides')).locks.length'''))
        if (out/'groom-reopen.png').read_bytes()!=(out/'native-hair.png').read_bytes():
            print('重开图像存在像素差异，需人工复核')
        if 'export' not in sys.argv:reading(p)
    if 'export' in sys.argv:game(p)

def reading(p):
    # 单独的检查帧，存档仍保留原始站立视线。局部角取自 body.mjs --check-groom。
    p.evaluate('''async()=>{
        const ctx=window.humanoit
        await ctx.edit(s=>{s.angles={...s.angles,neck_01:[0,0,-8],neck_02:[0,0,-6],head:[0,0,-7]}},'commit',{panel:true})
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
    }''')
    shot(p,name='native-read')

def game(p):
    # 不代替操作者同意条款。只有从完整编辑器的正常下载事件收到归档后才继续。
    with p.expect_download(timeout=360000) as request:
        p.evaluate('''async()=>{
            const {bake}=await import('/src/hair-studio/bake.js')
            window.savedGame=bake(humanoit,'game',{signal:new AbortController().signal,animation:'auto',target:'portable',onProgress:console.info})
              .catch(e=>console.error(e.message))
        }''')
        print('请在 Humanoit 窗口查看发型条款，自行决定是否导出。',flush=True)
    request.value.save_as(out/'G1-GameHair.zip')
    print('已收到',request.value.suggested_filename,flush=True)
def main():
    with sync_playwright() as pw:
        b=pw.chromium.launch(headless='export' not in sys.argv,channel='chrome',args=['--use-angle=d3d11','--enable-gpu','--force-high-performance-gpu'])
        p=b.new_page(viewport={"width":1450,"height":980},reduced_motion='reduce',accept_downloads=True)
        try:run(p)
        except Exception:
            print(p.locator('body').inner_text()[:320])
            raise
        finally:b.close()

if __name__=='__main__':main()
