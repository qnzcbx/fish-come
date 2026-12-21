"""只归档一次。工程按字节复制，快照里的观察页使用快照自己的相对路径。"""
from pathlib import Path
import hashlib,json,shutil,sys
root=Path(__file__).resolve().parents[1]
dst=root/'views/G1.1-Head-A'
manifest=dst/'manifest.json'
def hashes():
    return {path.relative_to(dst).as_posix():hashlib.sha256(path.read_bytes()).hexdigest() for path in sorted(dst.rglob('*')) if path.is_file() and path!=manifest and path.suffix!='.pyc'}
def save():
    source=root/'views/gr/GR-bare.blend'
    assert source.is_file() and not dst.exists()
    dst.mkdir()
    def copy(f,name=None):
        target=dst/(name or f.relative_to(root))
        target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copy2(f,target)
    copy(source,'G1.1-Head-A.blend')
    for file in ['audit_f.py','GR.md']:copy(root/file)
    for f in (root/'gr').iterdir():
        if f.is_file() and f.name not in ['archive.py','hair.mjs']:copy(f)
    for name in ['studio.mjs','surface.mjs','portrait.mjs','hair.mjs']:copy(root/'g1'/name)
    for name in 'G1-185-Fit.blend G1-185-Fit.humanoit G1-185-Official.glb G1.bin G1.json G1.kit.bin G1.skin.bin G1.surface.json G1.uv.bin guides.json faces.bin'.split():copy(root/'views/g1'/name)
    for f in (root/'views/gr').iterdir():
        if f.suffix in ['.bin','.json','.jpg','.mp4','.png'] and not f.name.startswith(('hair','guide','fibers','ui-')):copy(f)
    for name in ['gr/scene.mjs','g1/studio.mjs','g1/hair.mjs','g1/portrait.mjs','gr/test.py']:
        file=dst/name
        text=file.read_text('utf8').replace('/experiments/character-deformation/views/', '/experiments/character-deformation/views/G1.1-Head-A/views/').replace("['F','G1'].map(ensure)","['G1'].map(ensure)").replace('character-deformation/gr/','character-deformation/views/G1.1-Head-A/gr/')
        file.write_bytes(text.encode('utf8'))
    file=dst/'gr/index.html'
    file.write_bytes(file.read_text('utf8').replace('../g1/','/experiments/character-deformation/g1/').replace('G1.1 头部研究','G1.1 Head-A 存档').encode('utf8'))
    (dst/'说明.md').write_bytes("""# G1.1-Head-A 归档

打开同目录 G1.1-Head-A.blend，在第 10 帧用 F12 查看无发人像。工程为 GR-bare.blend 的逐字节副本。原始参数和绑定输入在 views/g1，眉眼和皮肤数据在 views/gr。运行仓库的 Vite 后访问 [独立观察页](http://127.0.0.1:5184/experiments/character-deformation/views/G1.1-Head-A/gr/)。私人参考图仍由本机 tasks 提供。脚本仅修改了数据路径并去掉未使用的 F 预加载。需要重建时先复制归档到单独目录，保持这一份不变。
""".encode('utf8'))
    files=hashes()
    assert files['G1.1-Head-A.blend']==hashlib.sha256(source.read_bytes()).hexdigest()
    manifest.write_text(json.dumps(files,indent=1,ensure_ascii=False),'utf8')
if __name__=='__main__':
    if '--save' in sys.argv:save()
    files=hashes()
    assert files==json.loads(manifest.read_bytes())
    print('Head-A 文件校验',len(files),files['G1.1-Head-A.blend'])
