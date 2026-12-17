"""只读采样 Intel 驱动提供的 Level Zero 频率、温度及节流标志。"""
import sys,csv,time,subprocess
import ctypes as C,os
from pathlib import Path
folder=Path(os.environ['SystemRoot'])/'System32/DriverStore/FileRepository'
path=next(folder.glob('iigd_dch.inf_*/ze_loader.dll'))
os.environ['ZES_ENABLE_SYSMAN']='1'
dll=C.WinDLL(str(path))
def call(fn,*args):
 n=C.c_uint()
 f=getattr(dll,fn)
 res=f(*args,C.byref(n),None)
 print(fn,hex(res),n.value)
 if n.value and not res:
    a=(C.c_void_p*n.value)()
    f(*args,C.byref(n),a)
    return list(map(C.c_void_p,a))
 return []
print(hex(dll.zeInit(1)))
class Reading(C.Structure):
 _fields_=[('type',C.c_uint),('next',C.c_void_p)]+[(k,C.c_double) for k in ['volt','request','tdp','efficient','actual']]+[('reason',C.c_uint)]
driver=call('zeDriverGet')[0]
dev=call('zeDeviceGet',driver)[0]
sensors=call('zesDeviceEnumTemperatureSensors',dev)
domains=call('zesDeviceEnumFrequencyDomains',dev)
def sample():
 row=[int(time.time()*1000)]
 for h in domains:
    state=Reading()
    rc=dll.zesFrequencyGetState(h,C.byref(state))
    row.extend([state.request,state.actual,state.reason] if not rc else [hex(rc),None,None])
 for h in sensors:
    temp=C.c_double()
    rc=dll.zesTemperatureGetState(h,C.byref(temp))
    row.append(hex(rc) if rc else temp.value)
 return row
print(sample(),flush=True)
if len(sys.argv)>1:
 with open('artifacts/02-C/xe-sensors.csv','w',newline='') as f:
    w=csv.writer(f)
    w.writerow(['ms']+[key+str(i) for i in range(len(domains)) for key in ['request','actual','reason']]+['degC'+str(i) for i in range(len(sensors))])
    proc=subprocess.Popen([sys.executable,'-B',*sys.argv[1:]])
    while proc.poll() is None:
        w.writerow(sample());f.flush();time.sleep(.25)
    sys.exit(proc.returncode)
