"""按浏览器的墙钟时间关联实际完成帧、GPU 查询、同卡进程和热限速记录。"""
import csv,json,statistics
from datetime import datetime
from pathlib import Path
out=Path('artifacts/01-B-R1')
summary=[]
for tag in ['xe','xe-repeat','xe-final','mx','soak']:
    key='bench-'+tag if tag!='soak' else tag
    if tag.startswith('xe-') and not (out/(key+'.json')).exists():continue
    data=json.loads((out/(key+'.json')).read_text(encoding='utf8'))
    with (out/(tag+'-load.csv')).open(encoding='utf-8-sig') as f:
        load=list(csv.DictReader(f))
    cards={x['card'] for x in load if x['name']=='chrome-headless-shell'}
    if tag.startswith('xe'):
        cards={x['card'] for x in load if x['name']=='dwm'} or cards
    clocks=[]
    if not tag.startswith('xe'):
        with (out/(tag+'-clocks.csv')).open(encoding='utf-8-sig') as f:
            for row in list(csv.reader(f))[1:]:
                if len(row)!=10:continue
                stamp=datetime.strptime(row[0],'%Y/%m/%d %H:%M:%S.%f').timestamp()*1000
                clocks.append((stamp,int(row[2]),int(row[3].split()[0]),int(row[6].split()[0]),row[8].strip()=='Active'))
    def add(label,start,end,metrics):
        other={}
        times=set()
        for item in load:
            if item['card'] not in cards or not start<=int(item['ms'])<=end:continue
            times.add(item['ms'])
            name=item['name']
            if name!='chrome-headless-shell':
                other[name]=max(other.get(name,0),int(item['percent']))
        subset=[r for r in clocks if start<=r[0]<=end]
        clock={}
        if subset:
            for i,name in enumerate(['celsius','MHz','usedMiB'],1):
                values=[a[i]for a in subset]
                clock[name]=[min(values),max(values)]
            clock['thermal']=sum(a[4] for a in subset)
            clock['samples']=len(subset)
        summary.append(dict(run=tag,label=label,epoch=start,card=sorted(cards),loadSamples=len(times),
                            otherPeak=other,clock=clock,**metrics))
    if tag=='soak':
        add('long',data['start']*1000,data['end']*1000,{'elapsed':data['samples'][-1]['elapsed']})
        continue
    for index,version in enumerate(data['order']):
        for name,s in version['samples'].items():
            label=str(index+1)+'-'+version['key']+'-'+name
            start=s['epoch']
            ms=s['ms']
            add(label,start,start+1000*s['sec'],dict(fps=round(s['fps'],2),gpuSamples=len(ms),
                gpuMedian=round(statistics.median(ms),3) if ms else None,controlMean=round(s['cpu'],4),
                frames=s['frames'],reflections=s['reflections'],shadows=s['shadows'],
                calls=s['end']['calls'],triangles=s['end']['triangles']))
(out/'samples.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf8')
for s in summary:
    print(s['label'],s.get('fps'),s.get('gpuMedian'),s.get('reflections'),s.get('otherPeak'),s.get('clock'))
