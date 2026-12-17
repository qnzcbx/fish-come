"""把各动作区间与相同墙钟时间的驱动读数对应，缺采时留空。"""
from pathlib import Path
import json,datetime,csv,statistics
root=Path('artifacts/02-C')
def summarize(card):
 data=json.loads((root/('timing-'+card+'.json')).read_text(encoding='utf8'))
 readings=[]
 with (root/('mx-clocks.csv' if card=='mx' else 'xe-sensors.csv')).open(encoding='utf8') as stream:
    for r in list(csv.reader(stream,skipinitialspace=True))[1:]:
        if card=='mx':
            if len(r)!=10:continue
            ms=datetime.datetime.strptime(r[0],'%Y/%m/%d %H:%M:%S.%f').timestamp()*1000
            readings.append((ms,int(r[3].split()[0]),int(r[2]),int(r[8]=='Active')))
        else:
            readings.append((int(r[0]),float(r[2]),float(r[4]) if len(r)>4 else None,int(r[3])))
 def span(seq):
    a=[v for v in seq if v!=None]
    if not a:return None
    return [min(a),max(a)]
 def median(seq):
    return round(statistics.median(seq),3) if seq else None
 out={'adapter':data['gpu'],'samples':len(readings),'clock':span(x[1] for x in readings),'temperature':span(x[2] for x in readings),'flagCount':sum(bool(x[3]) for x in readings),'rows':{}}
 for k,s in data['samples'].items():
    matches=[x for x in readings if s['t0']<=x[0]<=s['t1']]
    row=dict(start=s['t0'],end=s['t1'],frames=s['count'],draw=span(x[0] for x in s['draws']),triangles=span(x[1] for x in s['draws']),gpuMedian=median(s['gpu']),frameMedian=median(s['durations']),total=round(s.get('totalMs',0),4),action=round(s['cpuMs'],4),ik=round(s['ikMs'],4),textures=s['end']['textures'],clock=span(x[1] for x in matches),temperature=span(x[2] for x in matches),flags=sorted(set(x[3] for x in matches)))
    out['rows'][k]=row
    print(card,k,*list(row.values())[2:])
 print(out['clock'],out['temperature'],out['flagCount'],out['samples'])
 return out
report={card:summarize(card) for card in ('mx','xe') if (root/('timing-'+card+'.json')).exists()}
(root/'statistics.json').write_text(json.dumps(report,indent=2),encoding='utf8')
