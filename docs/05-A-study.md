# 人物实验室 · 肩颈、上肢与衬衣精修

[打开本机对照页](http://127.0.0.1:5184/artifacts/05-A-study/compare.html#15) · [R4 初版记录](05-A-R4.md) · [R5 初版记录](05-A-R5.md) · [模型来源及复现](05-A-R4-assets.md)

按 H 切换面板，播放或拖动时间轴。对照页里拖动分界，左边显示修改前，右边显示本轮。不同专题的基线分别取自该项调整开始前。所有人物校样来自 Chromium 内实际运行的 Three.js 画布，动作分解图按时间顺序排列浏览器帧。原图来自用户提供的 `tasks/assets/character`，01 至 15 均为 PNG。任务目录中对应的文件是 `05-AR4+5.md`。

## 15 号白模前伸与衬衣联动

[分层滑杆](../artifacts/05-A-study/compare.html#15) · [白模侧面](../artifacts/05-A-study/arms/base-side.jpg) · [衬衣侧面](../artifacts/05-A-study/arms/angler-side.jpg) · [前伸正面](../artifacts/05-A-study/arms/angler-front.jpg) · [站立腰线](../artifacts/05-A-study/arms/standing-side.jpg)

三栏图从左到右为参考图、上轮模型、本轮模型。上轮模型与动作脚本从本机存档加载。对照组共用当前实验室的灯光和镜头。机位 40 的正面与俯视采用方形像素，侧栏按 12、15 的头顶至下摆、后背至指尖分别拟合纵横取景，横向视野乘 1.196，不能直接以这张图测量肢长。需要判断真实比例时看[严格侧视](http://127.0.0.1:5184/body-lab.html?model=angler&pose=1&view=43&clean)，沿水平轴拍摄并保留方形像素。[机位 42](http://127.0.0.1:5184/body-lab.html?model=base&pose=1&view=42&clean)跟随同侧肘窝、腕掌、前臂。参考图无原始相机内参，构图按可见轮廓校准。

### 圈注复核

[两处圈注与本轮侧面局部](../artifacts/05-A-study/arms/final/upper-arm.jpg) · [保留原画幅的全身侧面](../artifacts/05-A-study/arms/final/circles.jpg)。圈注复拍沿用方形像素，按两张原图各自的画幅拍摄。视点由体态与画面位置估计，局部图是浏览器对全身实拍的等比放大。并排复核后将锁骨前送从 13.6° 调至 8.6°，前伸末端上臂向下约 34°，前臂略抬。三角肌前束与后腋襞分开定型，分别调整袖山和袖底的走势，避免从肩后到肘前形成两条平行直线。手部和腰以下排除在前伸形态键之外。

### 逐层排查

对比绑定状态、IK 与修正的四种组合，再单独关掉形态键。前伸没有接触目标，IK 开关两组实拍逐字节相同，换成握竿等接触动作时 IK 仍参与解算。关掉所有修正后肘窝被压扁，而前臂的纺锤状轮廓在绑定状态已经存在。测量使用相同绑定高度的三角边交点，将实际蒙皮后的点投影到垂直于骨轴的截面。单位为毫米，表中的高度是绑定坐标。

| 右臂测点 | 旧绑定 | 新绑定 | 新前伸，修正关 | 加辅助骨 | 加辅助骨与形态键 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 肘上 1185，前后径 | 80.4 | 94.7 | 76.1 | 89.3 | 97.0 |
| 肌腹 1130，横径 | 87.1 | 86.6 | 86.5 | 86.5 | 86.5 |
| 前臂 1030，横径 | 57.7 | 65.6 | 65.6 | 65.6 | 65.6 |
| 腕关节 918，横径 | 35.8 | 44.9 | 44.8 | 44.8 | 44.8 |

- [旧截面](../artifacts/05-A-study/arms/baseline/bind.json) · [原始网格](../artifacts/05-A-study/arms/final/bind.json) · [基础蒙皮](../artifacts/05-A-study/arms/final/fk.json) · [辅助骨](../artifacts/05-A-study/arms/final/roll.json) · [完整修正](../artifacts/05-A-study/arms/final/base.json)。旧版前伸肘上前后径在关闭修正时为 69.0 毫米，开辅助骨后为 77.5 毫米。
- Blender 在同一层皮肤上加密肘窝至腕骨的边环，调整肱二头肌、尺侧和桡侧的截面，分开肘尖与肘窝的混合范围。保留掌骨尺寸，将腕表贴合新的腕围。左右 Radial 形态键按肱骨与前臂实测夹角驱动，深屈肘时退回已有的屈肘和抬腕修正。双手屈指量和前臂方向略有差异。
- 以 01 为准将腰线纸样半宽从试制版的 173 收至 158 毫米，下摆半宽 185 毫米，腰摆比约 0.85。前片保留松量，侧缝上提，袖窿与袖管连续。卷边的内折面跟随肘窝弯曲。按前伸后矩阵反算袖山扇形褶、后片至腋下的斜褶。高频麻纱与手指细节仍不及原图。
- [白模连续测试](../artifacts/05-A-study/arms/final/motion.json)每项按 30 Hz 采样 181 帧，依次单独检查垂臂、屈肘、抬腕、双臂前伸和外展。屈肘用右侧手动滑杆往返，其他动作播放原始六秒循环，检测骨骼角度、每隔 19 个顶点的帧间位移和两侧形态键权重。

## 看哪里

| 主题 | 人物实验室 | 实拍与对照 |
| --- | --- | --- |
| 12 双臂前伸 | [白模](http://127.0.0.1:5184/body-lab.html?model=base&pose=1&view=40&clean) · [衬衣](http://127.0.0.1:5184/body-lab.html?model=angler&pose=1&view=40&clean) · [肩肘放大](http://127.0.0.1:5184/body-lab.html?pose=1&view=41&clean) | [同机位三视图](../artifacts/05-A-study/compare.html#12) · [抬起](../artifacts/05-A-study/reach/final/up.jpg) · [放下](../artifacts/05-A-study/reach/final/down.jpg) |
| 14 上臂外展 | [四视图](http://127.0.0.1:5184/body-lab.html?pose=2&view=33&angle=90&clean) · [肩腋放大](http://127.0.0.1:5184/body-lab.html?pose=2&view=34&angle=60&clean) | [六档和往返分解](../artifacts/05-A-study/compare.html#14) |
| 01、06 小尖领 | [斜前](http://127.0.0.1:5184/body-lab.html?view=38&clean) · [转头](http://127.0.0.1:5184/body-lab.html?view=35&turn=55&clean) · [俯视剖检](http://127.0.0.1:5184/body-lab.html?view=39&clean) | [五机位 × 五种姿态](../artifacts/05-A-study/compare.html#6) |
| 13 肩背版型 | [正上方](http://127.0.0.1:5184/body-lab.html?view=28&clean) · [后方 45°](http://127.0.0.1:5184/body-lab.html?view=30&clean) · [正背面](http://127.0.0.1:5184/body-lab.html?view=31&clean) · [侧面](http://127.0.0.1:5184/body-lab.html?view=32&clean) | [同帧白模与成衣](../artifacts/05-A-study/compare.html#13) |
| 07、10 肩颈比例 | [正侧背半身](http://127.0.0.1:5184/body-lab.html?model=base&view=29&clean) | [全身、屈肘、前伸、看表及侧光](../artifacts/05-A-study/compare.html#10) |
| 09、11 抬腕与下肢 | [看表](http://127.0.0.1:5184/body-lab.html?pose=16&view=18&clean) · [坐姿持竿](http://127.0.0.1:5184/body-lab.html?pose=9&view=8&clean) | [手腕](../artifacts/05-A-study/compare.html#9) · [训练短裤和下肢](../artifacts/05-A-study/compare.html#11) |

## 人体

先在 Blender 加密胸廓、肩胛、三角肌与腋襞之间的网格。以胸椎曲面约束肩胛内侧缘、下角和肩胛冈的起伏。颈根、胸锁乳突肌、胸骨上窝、锁骨、肩峰、胸肌止点和三角肌前后束分别塑形。颈部和肩带一起重定位，头顶距地约 1800 毫米。自然垂臂时，左肩关节中心从 1475 降至 1462 毫米，头骨控制点从 1577 调到 1588 毫米。髋、膝、踝高度未变。见[旧骨位](../artifacts/05-A-study/shoulder/before/proportions.json)与[新骨位](../artifacts/05-A-study/shoulder/final/proportions.json)。

自然垂臂时，在离地 1420 毫米处取后背表面最外点。中线和距中线 100 毫米两处的深度，分别从 58.3 和 100.6 调到 93.0 和 93.6 毫米。新衣片相同位置约为 109.8 和 100.2 毫米。取样窗横纵各 ±7 毫米，左右合计，数据反映横截面轮廓，不等同于逐顶点净空。[早期截面](../artifacts/05-A-study/back/before/sections.json) · [本轮截面](../artifacts/05-A-study/back/final/sections.json)

- 增加左右肩胛骨，按上臂前送与外展驱动，胸椎和肱骨之间重新分配权重。Blender 检查了肩部 11,024 个顶点，最多四骨影响，权重和最大误差小于百万分之一。
- 移除贴身垂臂选项。旧编号 6 回落到自然垂臂。训练短裤从同一层网格分区。前臂通过三段旋转传递到腕部。看表时左肘保留在左侧，表面法线与表心至眼点的夹角约 11.7°。
- 前伸时肩胛与锁骨先带动肩头，肘微屈，前臂略收，双掌相对。保持帧两腕横向间距约 312 毫米，左腕偏转约 4.2°，左掌背法线相对双腕连线偏差约 8.5°。第 3 秒从垂臂开始，跨过第 6 秒保持，循环至第 3 秒放下。[接物与看表测量](../artifacts/05-A-study/final/check.json)
- 外展第 2 秒垂臂、第 4 秒水平、第 5 秒最高，随后回落。角度滑杆给出动作目标，0° 沿用自然垂臂的体侧间隙。45°、90°、120° 分别以实际骨骼矩阵反算皮肤和衬衣修正，按角度连续混合。导出时根据外展后真实三角面重算法线。旧版最高接近水平，旧图按行程比例配对，120° 只展示新版。

## 亚麻衬衣

- 前后衣片与袖山共享袖窿边界。调整肩端落点与前后深度，布面跨过肩胛，肩缝、过肩线和袖窿线随第二套 UV 变形。上举时腋下向外牵引，前伸时侧腰斜褶、袖管压褶和肘内侧折痕分别变化，前后片在下摆侧缝处等高。
- 领座和翻领分别是 ShirtStand 和 ShirtCollar，沿翻折线连接，使用 1.15 毫米实体厚度。领尖朝胸前落下，领扣与扣眼分开。领口主要跟随胸腔与锁骨，颈部影响最多 5.5%。按翻领与前胸的实际距离烘焙接触遮蔽。对照页的俯视保留头部，实验室机位 39 临时隐藏头顶和双耳，便于查看后领内侧。
- 动作采用离线定型、骨骼蒙皮与姿态修正。没有逐帧布料模拟。极端高举时肩峰仍有小幅起伏，肘部和卷袖的褶皱随预设运动变化。非预设组合、极端手动旋臂及所有衣物内层仍需另测。

## 实测与范围

[前伸记录](../artifacts/05-A-study/reach/final/cycle.json)和[外展记录](../artifacts/05-A-study/abduction/final/cycle.json)各含 361 帧，以 1/60 秒步长完整往返。受检上肢骨骼单帧最大转角分别约 1.49°、1.05°，衬衣采样点单帧最大位移分别为 6.85、6.62 毫米。每个网格每隔 23 个顶点取样。前伸连续绘制成衣三视图，另拍五组白模和成衣画面。外展连续绘制四视图。

[52 帧三角面相交检查](../artifacts/05-A-study/intersections.json)未检出相交。白模主体排除耳朵和共顶点面，穿衣时仅检查 Arms 自交及 Arms 与 Pants、Shirt 之间的相交。该项未覆盖所有衣片和全部时间点。静坐、坐姿持竿及标准坐姿的裤面最低采样点与凳面距离约 0.30 毫米。[坐姿和道具测量](../artifacts/05-A-study/final/contact.json)

Blender 5.2.6 LTS 后台重开了工作文件及三份 GLB。成衣 GLB 含 74 骨、19 个网格、293,292 个三角面，包括运行时按分区隐藏的面。[回读数据](../artifacts/05-A-study/blender.json)

上一轮性能基线使用 1280 × 720，Chromium，单视口，站立、坐姿持竿、坐下起身三项的帧间隔如下。时间包含浏览器调度，不能当作纯 GPU 时间。两组均无控制台错误或警告。

| 设备 | 中位数 | 第 95 百分位 |
| --- | --- | --- |
| [Iris Xe](../artifacts/05-A-study/perf/xe.json) | 16.6–16.7 毫秒 | 17.7–18.2 毫秒 |
| [MX330](../artifacts/05-A-study/perf/mx.json) | 16.6 毫秒 | 17.6–18.0 毫秒 |

生产构建含 TypeScript 检查。正式小屋沿用 R3。开发版检查手表和手机开合，生产预览检查入场。两个端口都未请求实验资源，构建目录无实验人物模型。[隔离与回归记录](../artifacts/05-A-study/isolation.json)

## 复测顺序

先按[模型说明](05-A-R4-assets.md)准备环境。开发服务用 5184，生产预览用 5284。仅在变更骨长或动画时重新采集矩阵。以下命令从项目根目录运行，实拍写入 `artifacts/05-A-study`。修改前的历史快照保留在本机，单独复制代码无法重建旧版图片。

```powershell
$blender = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
& $blender -b --factory-startup --python-exit-code 1 -P scripts/figure/build.py -- --dress
& $blender -b --factory-startup --python-exit-code 1 -P scripts/figure/reopen.py -- --study
# 有上轮存档时先运行 python -B scripts/figure/arm_study.py baseline
python -B scripts/figure/arm_study.py final
python -B scripts/figure/arm_side.py final
python -B scripts/figure/arm_review.py
python -B scripts/figure/reach_study.py final
python -B scripts/figure/abduction.py final
python -B scripts/figure/shoulder_study.py final
python -B scripts/figure/back_study.py final
python -B scripts/figure/collar_study.py final
python -B scripts/figure/study.py final
python -B scripts/figure/intersection.py
& $blender -b --factory-startup --python-exit-code 1 -P scripts/figure/intersection.py
python -B scripts/figure/verify.py perf --study
pnpm build
python -B scripts/figure/game.py --study
```

