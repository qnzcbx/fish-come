"""根据前后两次浏览器基准的原始数据，生成逐项可查的性能表。"""
from pathlib import Path
import json
root=Path("artifacts")
out=root/"03-B/perf"
report=["""# 《鱼来》03　双显卡同机位短测

开发服务，Playwright Chromium、ANGLE D3D11，1440×810 视口，台灯开，窗扇关。岸边相机 (2.02,1.16,−1.87) 看向 (1.4,−0.32,−6)。旧晴为保留桌面和动作修正的 02.C-R2 白天，新版固定 10 时，晨雾固定 6 时半，夜雨为 21 时中雨。雷雨采样未保证闪电恰好发生。各显卡单独测，未同步截图和录音。

每档每机位先晴天再逐项切换。每项预热至少 14 个完成帧，再采 72 个晴天或 44 个其他天气完成帧。FPS 取完成栅栏增量除以墙钟用时。其余耗时为中位数，单位毫秒。间隔指相邻主帧提交时间差，CPU 从渲染统计清零到插入栅栏，GPU 用 EXT_disjoint_timer_query_webgl2 同范围计时。包含当帧实际触发的倒影和阴影，不含此前的逻辑、音频及探针采集。绘制含线和点，面数只计三角形。阴影和倒影为采样窗口累计次数。纹理、几何、程序和 JS 堆取末帧，堆值由浏览器粗略报告，受 GC 影响。MX 的温度、图形频率、显存频率、整卡显存取每段结束时 nvidia-smi，非进程独占。集显无相应遥测。原始记录在本目录 new-*.json 与 ../../03-A/baseline/old-*.json。

温度相近也存在显著降频。MX330 高档窗前旧晴 72°C、1088 MHz，新晴 72°C、1607 MHz，故不把 FPS 上升归功于优化。各行也受垂直同步、反射时机及 GPU 排队影响。应结合绝对 GPU 用时和同档雨晴差观察，不能外推长时间最低帧率。未观测到页面错误，旧版与新版都有 ANGLE 的 X4122 与 X4008 编译警告。

## 渲染缓冲预算

高档沿用 1440×810、4 倍多重采样、RGBA16F 和深度，按深度每像素 4 字节估计，颜色加深度单份约 13.35 MiB，四采样加解析约 66.74 MiB。轻量 960×540 晴天直接呈现，近窗湿玻璃走无多采样的解析，约 5.93 MiB，使用后复用。倒影 1024×576 / 512×288，单份半浮点颜色约 4.5 / 1.13 MiB。日光阴影 2048² / 1024²，台灯 768²，环境探针六面 128²，半浮点颜色约 0.75 MiB。上述为布局推算，未计驱动、PMREM、对齐、默认帧缓冲、辅助深度和压缩，不可相加当作实测显存。雨线共用缓冲，水波事件仅 12 槽，无全塘高度场或额外积水反射相机。
"""]
for card in ['mx','xe']:
 old=json.loads((root/f'03-A/baseline/old-{card}.json').read_text('utf8'))
 new=json.loads((out/f'new-{card}.json').read_text('utf8'))
 assert old['gpu']==new['gpu'] and not old['errors'] and not new['errors']
 report.append('## '+new['gpu'])
 for quality,q in [('high','高档'),('low','轻量')]:
  for where,scene in [('seat','室内'),('shore','岸边')]:
   prefix=f'{quality}-{where}-'
   rows=[('旧晴',old[prefix+'clear'])]+[(label,new[prefix+code])for label,code in zip('新晴 晨雾 多云 小雨 大雨 雷雨 夜雨 雨后'.split(),'clear mist cloudy light heavy storm night after'.split())]
   size=rows[0][1]['end']
   report.append(f"\n### {q} · {scene} · {size['width']}×{size['height']}\n")
   columns='天气|FPS|间隔|CPU|GPU|绘制|面数|阴影/倒影|纹理/几何/程序|JS MiB'
   if card=='mx': columns+='|°C / MHz / 显存 MHz / MiB'
   report.extend(['|'+columns+'|','|'+('---|'*(columns.count('|')+1))])
   print(card,quality,where,' '.join(f"{s}{v['fps']:.1f}/{v['medians'][4]:.1f}" for s,v in rows))
   for title,a in rows:
    dt,cpu,calls,tris,gpu=a['medians']
    m=a['end']
    assert m['width']==size['width'] and m['height']==size['height']
    row=f"|{title}|{a['fps']:.1f}|{dt:.2f}|{cpu:.2f}|{gpu:.2f}|{calls:.0f}|{tris:.0f}|{a['shadows']}/{a['reflections']}|{m['textures']}/{m['geometries']}/{a['programs']}|{a['heap']/1048576:.1f}|"
    if card=='mx':row+=a['thermal'].replace(' MHz','').replace(' MiB','').replace(', ',' / ')+'|'
    report.append(row)
 report.append('')
report.extend(['## 长样本复测','','首轮有几项异常波动。保留首次测试，再以相同机位、相同天气、各 240 个完成帧单独复测。每一行均重新执行了预热。','',
 '|显卡与画质|机位|天气|首测 FPS|复测 FPS|首测 GPU ms|复测 GPU ms|复测 CPU ms|复测间隔 ms|复测温度、频率、整卡显存|',
 '|---|---|---|---|---|---|---|---|---|---|'])
for card in ['mx','xe']:
 follow=out/f'repeat-{card}.json'
 if not follow.exists():continue
 test=json.loads(follow.read_text('utf8'))
 new=json.loads((out/f'new-{card}.json').read_text('utf8'))
 assert test['gpu']==new['gpu'] and not test['errors']
 for key,a in test.items():
  if 'medians' not in a:continue
  before=new[key]
  hw='MX330 轻量' if card=='mx' else 'Iris Xe 高档'
  scene='室内' if 'seat' in key else '岸边'
  weather=dict(clear='晴天',mist='晨雾',heavy='大雨',storm='雷雨',night='夜雨',after='雨后')[key.split('-')[-1]]
  dt,cpu,_,_,gpu=a['medians']
  report.append(f"|{hw}|{scene}|{weather}|{before['fps']:.1f}|{a['fps']:.1f}|{before['medians'][4]:.2f}|{gpu:.2f}|{cpu:.2f}|{dt:.2f}|{a['thermal'] or '—'}|")
report.append('\nMX330 岸边轻量夜雨首测 28.4 FPS、898 MHz，复测 60.0 FPS、1278 MHz。Iris Xe 窗前高档晨雾首测 21.8 FPS，复测 37.1 FPS。没有复现同样的低值，不能仅按频率断定原因。后续可在固定电源策略、散热和驱动下延长采样，并单独跟踪探针更新帧的尾部用时。')
(out/'report.md').write_text('\n'.join(report)+'\n',encoding='utf8')
