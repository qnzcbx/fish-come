"""同机位渲染试验表、最终候选、表情和对照影片。"""
from test import url,out,sync_playwright
from gallery import groom,play
import base64,sys,json,subprocess
def run(pg,modes):
    def sheet(name,title,n,w,h,cells):
        raw=pg.evaluate('o=>gr.sheet(o)',dict(cols=n,w=w,h=h,cells=cells,title=title))
        (out/(name+'.jpg')).write_bytes(base64.b64decode(raw))
    def snap(name,id,o,w=790,h=560):
        buf=pg.evaluate('a=>gr.shot(...a)',[o,w,h,[id]])
        (out/(name+'.jpg')).write_bytes(base64.b64decode(buf))
    front=dict(span=.309,center=[0,1.724,.016])
    side=dict(front,view='左前 45°')
    eyes=dict(span=.051,center=[0,1.737,.09],part='眼睛')
    one=dict(span=.034,center=[.03345,1.735,.091],part='眼睛')
    if 'width' in modes:
        for name,desc,w,h,opt in [('eyes','眼睑与眼角',970,342,eyes),('faces','平视正面',587,587,front),('side','斜侧面',587,587,side)]:
            sheet('width-'+name,'眼裂宽度试验    /    '+desc,2,w,h,[(k+'    ·    '+('原宽' if q==0 else '加宽 '+str(q)+'%'),'W'+str(q),opt) for q,k in zip([0,5,8,10],'ABCD')])
        sheet('width-white','外眼角组织    /    相同结构光与眼球',2,566,319,[(k+'    ·    '+str(q)+'%','W'+str(q),dict(one,light='结构光',lash=False)) for q,k in zip([0,5,8,10],'ABCD')])
        sheet('normalized','瞳距对齐    /    参考格等比裁切',1,1180,413,[
            ('40a    ·    含刘海','40a',[0,.385,.498,.406]),
            ('40b    ·    无发','40b',[0,.385,.498,.406]),
            ('Head-A    ·    无发','A',dict(eyes,span=.05255))])
    if 'second' in modes:
        sheet('shape-trial','第二轮    /    各格仅改变注明的变量',2,820,315,[(label,'W5',dict(eyes,span=.056,**change)) for label,change in [
            ('加宽 5%   ·   对照',{}),('仅增高',{'Height':1}),('仅改曲率',{'Curve':1}),('仅增加上睑遮挡',{'Cover':1}),('仅放低外眦',{'Tilt':1}),('综合预览',{'Tilt':.85,'Curve':.72,'Height':.68,'Cover':.33})]])
    if 'look' in modes:
        snap('probe','GR',dict(eyes,span=.054),1090,390)
        snap('probe-close','GR',dict(eyes,span=.054,preset=2),1090,390)
        snap('probe-face','GR',front,650,650)
        snap('probe-side','GR',side,560,560)
        snap('probe-detail','GR',one,768,420)
    for mode in ('turn','motion'):
        if mode in modes:play(pg,mode)
    if 'finish' in modes:finish(pg,sheet,snap,front,eyes,one,modes)
def finish(pg,sheet,snap,front,eyes,one,modes):
    cells=[]
    for j,view in enumerate(['正面','左前 45°','左侧']):
        opts=dict(view=view,span=.323,center=[0,1.717,.0165])
        cells.extend([('40b    ·    '+view,'40b',[j,.798,.5,.459]),('Head-A    ·    '+view,'A',opts),('Head-B    ·    '+view,'GR',opts)])
    sheet('head-front','无发    /    同机位平视',3,506,506,cells[:3])
    sheet('head-side','鼻唇与下颌    /    参考为近似机位',3,497,497,cells[3:])
    sheet('head-eyes','双眼与眉弓    /    瞳距对齐',1,1210,395,[('40b    ·    局部参考','40b',[0,.384,.498,.406]),('Head-A    ·    归档','A',dict(eyes,span=.049)),('Head-B    ·    细修','GR',dict(eyes,span=.049))])
    sheet('macro','单眼与睑板    /    Head-B',2,816,429,[(l+'    ·    '+v,'GR',dict(one,light=l,lash=l!='结构光',view=v)) for l in ['参考柔光','结构光','右侧光'] for v in ['正面','左前 45°']])
    sheet('paired','同机位双眼    /    Head-B',1,1170,460,[(name+'    ·    '+phase,key,o) for j,phase,p in [(0,'睁眼','eyes'),(2,'闭眼','close')] for name,key,o in [('Three.js','GR',dict(eyes,span=.153*460/1170,preset=j)),('Cycles','cycles',[p])]])
    snap('macro-b','GR',one,1712,956)
    snap('front-b','GR',dict(span=.323,center=[0,1.717,.0165]),804,804)
    snap('eyepair-b','GR',dict(eyes,span=.153*460/1170),1170,460)
    if 'groom' in modes:
        groom(pg,sheet,snap)
if __name__=='__main__':
    modes=sys.argv[1:]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(args=['--use-angle=d3d11','--enable-gpu','--force-high-performance-gpu'])
        page=browser.new_page(viewport={'width':1540,'height':922})
        failures=[]
        def fail(m):print(str(m)[:420]);failures.append(m)
        page.on('pageerror',fail)
        page.on('console',lambda m:fail(m.text) if m.type=='error' else None)
        page.route_web_socket('**/*',lambda ws:None)
        page.goto(url+'?qa'+('&groom' if 'groom' in modes else ''))
        page.wait_for_function('()=>!!window.gr')
        run(page,modes)
        browser.close()
        assert not failures
