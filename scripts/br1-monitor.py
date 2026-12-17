"""同步记录测试时的各进程 3D 占用与 NVIDIA 遥测。"""
import os,subprocess,sys,shutil
from pathlib import Path
tag=sys.argv[1]
out=Path(os.getenv('MONITOR_OUT','artifacts/01-B-R1'))
out.mkdir(parents=True,exist_ok=True)
os.environ['B_OUT']=str(out)
children=[]
def run(args):
    children.append(subprocess.Popen(args,creationflags=subprocess.CREATE_NO_WINDOW))
try:
    run(['pwsh','-NoProfile','-File','scripts/b-load.ps1','-Folder',out.name,'-Samples','1200','-Name',tag+'-load','-Interval','1'])
    if shutil.which('nvidia-smi'):
        keys='timestamp,pstate,temperature.gpu,clocks.gr,clocks.mem,utilization.gpu,memory.used,clocks_throttle_reasons.hw_thermal_slowdown,clocks_throttle_reasons.sw_thermal_slowdown,clocks_throttle_reasons.sw_power_cap'
        run(['nvidia-smi','--query-gpu='+keys,'--format=csv','-lms','200' if tag=='mx' else '1000','-f',str(out/(tag+'-clocks.csv'))])
    subprocess.run([sys.executable,'-B',*sys.argv[2:]],check=True)
finally:
    for proc in children:
        proc.terminate()
        proc.wait(timeout=10)
    file=out/(tag+'-clocks.csv')
    if file.is_file():
        raw=file.read_bytes()
        if not raw.endswith(b'\n'):
            file.write_bytes(raw[:raw.rfind(b'\n')+1])
