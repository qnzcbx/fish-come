# 陈彦然 · A 和 C

[打开全身对照](review.html)　·　[正面肖像](boards/01-Face.jpg)　·　[全身图板](boards/02-Body.jpg)　·　[Blender 工程](ABC-185.blend)

## 在网页里看

直接打开 review.html，无需启动服务器。打开时先看精渲全身。桌面并排显示四个完整站姿，窄屏自动分两排。

- **实时 3D**　点每格左上角编号单独放大，再点恢复。点“全身”或按 1 回到完整构图。拖动旋转，滚轮缩放，右键拖动平移。手机上用双指缩放或平移。切换“半身”“面部”“手部”“足部”查看细节。可在同一视角关闭头发、切换白模。
- **精渲对照**　看 Blender Cycles 正面肖像和全身静帧。点身体或头型可以只看两组，再用“原始尺寸”或滚轮看细节。选择每格右上角的原图可查看单张。回到实时 3D可继续旋转。
- **原头对照**　将接入后的白模与同一颗 07 原头并排。按空格切换，打开过渡标记可定位颈部改动。

| Blender 帧 | 组合 | 正面 | 全身 | 可旋转网格 |
|---|---|---|---|---|
| 1 | K0-A | [肖像](renders/K0-A-face.jpg) | [站姿](renders/K0-A-body.jpg) | [GLB](webdata/K0-A.glb) |
| 2 | K0-C | [肖像](renders/K0-C-face.jpg) | [站姿](renders/K0-C-body.jpg) | [GLB](webdata/K0-C.glb) |
| 3 | K2-A | [肖像](renders/K2-A-face.jpg) | [站姿](renders/K2-A-body.jpg) | [GLB](webdata/K2-A.glb) |
| 4 | K2-C | [肖像](renders/K2-C-face.jpg) | [站姿](renders/K2-C-body.jpg) | [GLB](webdata/K2-C.glb) |

## 模型和渲染

A 使用 41h，C 联合 41h 和 41a。两颗头均为[原始 07](originals/07-Head.jpg) 的中性网格，头高依次为 217.88、215.51 mm。K0 为 J6-R8 第 141 帧，K2 为 GNM 垂臂人体。统一足底到裸头皮 185 cm。K2 的头位相对 K0 向前 32.5 mm。距地 1628 mm 及以上的原头顶点锁定，五官和头颅只做平移，颈根做拓扑与曲面过渡。[几何复核](audit/README.md)列出具体范围及局限。原版 K2 的拟合和雕刻另见[前后对照](why/README.md)。

精渲按 [Crest141-hero](../models/preview/Crest141-hero.png) 设置正面。沿用 [D7](../models/D7-185-Crest.blend) 的 335 mm 正交取景、两盏矩形灯、环境、AgX 色彩管理、原发片材质与 13 组原生曲线。每套 66,894 根发丝，对应头型重新定位。全身加低位补光并轻微俯视，地面显示脚底接触阴影。用 Blender 渲染时选定对应帧并按 F12 可看真实发材质。

皮肤按五官位置和体表遮蔽计算顶点色，叠加细微粗糙度、肤色变化和次表面散射。眉毛、睫缘、上睑折线、泪阜和深棕虹膜分别贴合。没有把参考图贴到脸上。实时 WebGL 和 GLB 使用相同人物几何、顶点色与眉眼网格，搭配发片及 3,339 根抽样发丝。实时阴影、发丝和眼部高光与 Cycles 有差别。四套组合均为静态网格，未制作动作绑定。

[07 原始存档](originals/07-Heads.blend)保留最初三颗头。当前外观、网页和主工程仅含 A 与 C。[K2 独立工程资料](../K2/README.md)中保留原版动作。[GNM 许可](GNM-LICENSE.txt)　·　[Three.js 许可](web/THREE-LICENSE.txt)

## 本地复核

以下从本目录执行。已安装的 .cache/gnm 环境供建模脚本使用。网页验收用带 Playwright 的系统 Python。前四项复核现有数据，重建命令会覆盖同名生成文件。

~~~powershell
$py=Join-Path (Resolve-Path '../../..') '.cache/gnm/venv/Scripts/python.exe'
$bl='C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
$env:PYTHONDONTWRITEBYTECODE='1'
& $py hair.py --check
& $py audit/report.py
& $bl -b ABC-185.blend --python-exit-code 1 -P blend.py -- --check
python -X utf8 -B web/check.py
~~~

重建时用上述 Python 依次运行 assemble.py、skin.py、hair.py，用 Blender 后台从空场景运行 occlusion.py、audit/check.py 和 blend.py。随后用 Python 执行 audit/report.py、plates.py 和 web/pack.py。皮肤、发型或原头有变化时应重新检查头皮、眉眼和接缝。详见 [Blender 回读](checks/blend.json)、[GLB 回读](webdata/validation.json) 和[网页检查](web/checks/browser.json)。
