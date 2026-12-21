"""相同平视坐标下测量试验点、眼裂与局部弧线。参考图只使用手工读数。"""
from model import rest,faces,np,json,out
from experiment import a,measures,med,lat
from section import edge_ring
from PIL import Image
def report(v):
    m=measures(v)
    m['relative_width_percent']=round(100*((v[lat,0]-v[med,0])/(a[lat,0]-a[med,0])-1),2)
    m['face_width_mm']=round(float(v[(abs(v[:,1]-1733)<3)&(v[:,2]>23),0].max()*2),2)
    m['inner_gap_mm']=round(float(v[med,0]*2),2)
    m['tilt_mm']=round(float(v[lat,1]-v[med,1]),2)
    m['ratio']=round(m['span']/m['aperture'],3)
    m['ipd_mm']=66.9
    m['iris_d_mm']=12.37
    m['pupil_d_mm']=4.9
    low,high=m['center']
    m['top_cover_mm']=round(1732.94+6.185-high,2)
    m['lower_white_mm']=round(max(0,1732.94-6.185-low),2)
    m['visible_vertical_percent']=round(100*(min(high,1732.94+6.185)-max(low,1732.94-6.185))/12.37,2)
    m['fold_mm']=round(float(v[7525,1]-high),2)
    m['brow_lower_to_upper_mm']=round(1748.3-2.74-high,2)
    return m
def renderdiff():
    v,w=[np.array(Image.open(out/f).convert('RGB')).astype(float) for f in ('GR-bare.jpg','front-b.jpg')]
    assert v.shape==w.shape==(804,804,3)
    data={}
    for k,x,y,r in [('forehead',402,214,30),('cheek',307,427,18),('neck',431,675,20),('nose',401,443,10),('brow',312,323,5)]:
        data[k]=[arr[y-r:y+r,x-r:x+r].mean(axis=(0,1)).round(1).tolist() for arr in [v,w]]
    return data
if __name__=='__main__':
    q={'A':report(a),'B':report(rest),'Cycles_Three_RGB':renderdiff()}
    (out/'comparison.json').write_text(json.dumps(q,indent=1),'utf8')
    print(q)
