"""将授权原始文件放入 .cache/weather 后用 FFmpeg 重制本地音频，来源见 THIRD_PARTY_ASSETS.md。"""
from pathlib import Path
import subprocess as sp
out=Path('public/assets/ambience')
out.mkdir(parents=True,exist_ok=True)
for key,f,t,lo,hi in [('birds','park_ambience_birds.wav',45,930,9700),('shore','park_ambience_river.wav',34,100,7200),('leaves','park_ambience_wind.wav',32,140,9800),('night','cricketsounds090613.wav',32,1750,9200),('roof','rain-gutter-loop_0.mp3',44,63,8200),('rain','amb_rain_loop_1.ogg',48,75,9300)]:
 path=Path('.cache/weather')/f
 filt=f'[0:a]atrim=1:{t+1},asetpts=PTS-STARTPTS,highpass=f={lo},lowpass=f={hi},aformat=channel_layouts=mono,loudnorm=I=-21:TP=-3:LRA=10,aresample=24000,asplit[a][b];[a]atrim=0:2[st];[b]atrim=2,asetpts=PTS-STARTPTS[en];[en][st]acrossfade=d=2'
 sp.run(['ffmpeg','-v','error','-y','-i',str(path),'-filter_complex',filt,'-c:a','libvorbis','-q:a','4',str(out/(key+'.ogg'))],check=True)
 print(key,flush=True)
