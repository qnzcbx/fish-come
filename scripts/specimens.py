"""按固定来源恢复池塘烘焙原料，保留已经存在的文件。"""
from pathlib import Path
from urllib.request import Request,urlopen
import hashlib,json,time
root=Path(__file__).resolve().parents[1]/'.cache/vegetation/pond'
items=json.loads(Path(__file__).with_suffix('.json').read_text(encoding='utf-8'))
def digest(data):
    return hashlib.sha256(data).hexdigest()
for name,item in items.items():
    file=root/name
    if file.is_file():
        if digest(file.read_bytes())!=item['sha256']:
            raise ValueError(f'{name} 与原始文件不同，已保留本地版本')
        continue
    file.parent.mkdir(parents=True,exist_ok=True)
    print(name,flush=True)
    for attempt in range(4):
        try:
            with urlopen(Request(item['url'],headers={'User-Agent':'fish-come/1.0'}),timeout=35) as response:
                data=response.read()
            break
        except OSError:
            if attempt==3:raise
            time.sleep(2**attempt)
    if digest(data)!=item['sha256']:
        raise ValueError(f'{name} 上游内容已变更，未写入')
    file.write_bytes(data)
print(f'{len(items)} 个实验文件校验通过')
