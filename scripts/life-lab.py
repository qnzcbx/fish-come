"""在独立实验室中测量握持距离并拍摄各机位。"""
import os
os.environ['B_OUT']='artifacts/02-C/lab'
from b_common import p,save,finish,url,out
report={}
try:
 p.goto(url+'hands-lab.html',wait_until='networkidle',timeout=90000)
 p.wait_for_function('window.lab',timeout=30000)
 for i,name in enumerate(['cup','hold','sip','pot','pour','paper','pinch','radio'],20):
    p.evaluate('i=>lab.frame(i)',i)
    p.wait_for_timeout(250)
    p.screenshot(path=out/(name+'.png'),timeout=90000)
    report[name]=p.evaluate("""()=>{
      const {life:{m,p},scene}=lab
      scene.updateMatrixWorld(true)
      return {wrist:m.wrist.toArray(),angle:2*Math.acos(Math.abs(m.arm.wrist.quaternion.w))*180/Math.PI,lip:m.out.toArray(),cup:p.cup.getWorldPosition(m.point.clone()).toArray(),tea:p.drink.stats()}
    }""")
    print(name,report[name]['angle'],flush=True)
finally:
 save('study',report)
 finish()
