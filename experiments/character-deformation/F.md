# 《鱼来》人体研究 F.1–F.5

2026-12-20 · Three.js 本机实验 · 基线 `7f87f92` · [任务原文](../../tasks/05-research-F.md) · [复现](HANDOFF.md)

## 判断与入口

**建议让 F 继续担任高保真研究母版，正式游戏暂留 E 路线。** H 的转肩、腋后襞与屈臂轮廓可以经过 Blender 保留下来。条件是继续提供姿态修正、辅助骨和多组权重。仅在通用查看器里打开 GLB，只能检验绑定和基础网格。发行还需要解决可独立运行的修正器、授权、近景接触和成衣开销。

- [31 E / H / F 站姿侧面](http://127.0.0.1:5184/experiments/character-deformation/?shot=neutral) · [31 自然垂臂](http://127.0.0.1:5184/experiments/character-deformation/?shot=arms) · [垂臂成衣](http://127.0.0.1:5184/experiments/character-deformation/?shot=arms&cloth) · [站立、坐下和起身](http://127.0.0.1:5184/experiments/character-deformation/?shot=settle&play) · [32 坐姿与成衣](http://127.0.0.1:5184/experiments/character-deformation/?shot=sitting) · [33 同桌回放](http://127.0.0.1:5184/experiments/character-deformation/?shot=linen&play)
- [垂臂前后](views/f/arm-change.jpg) · [站坐前后](views/f/posture-change.jpg) · [站坐起身回放](views/f/standing-sitting.mp4) · [站立全身](views/f/neutral-fit.jpg) · [双侧承重](views/f/seated-contact.jpg) · [肩袖对比](views/f/linen-motion.jpg)
- [图 30 近读与搭腿](http://127.0.0.1:5184/experiments/character-deformation/?shot=closeRead) · [侧面播放](http://127.0.0.1:5184/experiments/character-deformation/?shot=closeRead&side&play) · [阅读眼位](http://127.0.0.1:5184/experiments/character-deformation/?shot=closeRead&eye) · [贴身网格](http://127.0.0.1:5184/experiments/character-deformation/?shot=paint&grid) · [E / F 衣领](http://127.0.0.1:5184/experiments/character-deformation/?shot=collar)
- [彩绘四视图](views/f/close-reading.jpg) · [成衣四视图](views/f/close-cloth.jpg) · [侧面动画](views/f/close-reading.mp4) · [头部前后](views/f/reading-head.jpg) · [三种显示](views/f/paint-fit.jpg)
- [双手伏案俯视](http://127.0.0.1:5184/experiments/character-deformation/?shot=readingTea&over) · [阅读眼位](http://127.0.0.1:5184/experiments/character-deformation/?shot=readingTea&eye) · [伏案、倒茶和饮茶对照](views/f/desk-rest.jpg)
- [图 29 连续读书、倒茶、喝茶与翻页](http://127.0.0.1:5184/experiments/character-deformation/?shot=readingTea&play) · [六帧](views/f/reading-six.jpg) · [完整视频](views/f/reading-tea.mp4) · [第一人称](http://127.0.0.1:5184/experiments/character-deformation/?shot=readingTea&play&eye) · [四视图](http://127.0.0.1:5184/experiments/character-deformation/?shot=readingTea&play&quad)
- [腕表机位](http://127.0.0.1:5184/experiments/character-deformation/?shot=fitWatch) · [腕表实拍](views/f/watch-fit.jpg) · [成衣实拍](views/f/cloth-fit.jpg) · [相交检查](views/f/fit.json)
- [坐稳取壶、倒茶、放回，四视图](http://127.0.0.1:5184/experiments/character-deformation/?shot=readPour&play) · [握柄](views/f/grasp-28.jpg) · [185](views/f/reading-185.jpg) · [180](views/f/reading-180.jpg) · [连续回放](views/f/reading.mp4)
- [E / H / F 喝茶](http://127.0.0.1:5184/experiments/character-deformation/?compare=EHF&shot=tea&match=surface&play) · [正面](views/f/cup-front.jpg) · [斜前](views/f/tea.jpg) · [同步动画](views/f/cup.mp4) · [成衣](views/f/tea-dressed.jpg)
- [H / W / F 同方向](http://127.0.0.1:5184/experiments/character-deformation/?compare=HWF&shot=tea&match=joint) · [W / P / F](http://127.0.0.1:5184/experiments/character-deformation/?compare=WPF&shot=overhead&match=joint) · [屈肘](views/f/export-elbow.jpg) · [高举](views/f/export-arc.jpg) · [饮茶](views/f/export.jpg)
- [180 成衣](http://127.0.0.1:5184/experiments/character-deformation/?compare=EF&height=180&match=surface&shot=extend&cloth) · [肩背、落座与腿](views/f/body.mp4) · [第一人称](views/f/eye.mp4) · [倒茶、手机与钓鱼](views/f/life.mp4) · [手指三列](views/f/hands.mp4) · [钢笔和滑动](views/f/fine.mp4)

本机 [F185 母版](views/f/F185.blend) 与 [F185 GLB](views/f/F185.glb)、[F180 母版](views/f/F180.blend) 与 [F180 GLB](views/f/F180.glb) 连同原始导出、截图、测量记录都在 Git 忽略的 `views/f/`。它们只能在保留了这些文件的机器上直接打开。Git 不保存受限副本。不要把整个实验目录部署到公网。

<a id="posture"></a>

## 图 31–33　先观察站坐，再适配衣物

### 绑定位和动作之间发生了什么

Blender 打开本机 F185 的第 0 帧，左右髋、膝、踝骨头与绑定坐标重合。三点算出的膝屈曲是 1.76°，手臂处于 A 姿。实验室先采样原动作，H / F 借 D 传递姿态，再根据骨长、脚底和手部目标做重定向。原站姿压低了髋，脚却仍需落地。调整前 185 cm、白模、表面接触、0.2 s 左膝的屈曲为 E 11.61°、H 17.71°、F 18.63°。这是求解链上的差异，转视角和原短裤都不会改变骨长。

[站姿对照](views/f/standing-185.jpg)把双足置于各自地面，按股骨、胫骨长度和踝的水平偏移反推两腿都可达到的髋高。保留 2° 微屈，站起和坐下时平滑退出站直约束。这个目标来自本角色的绑定姿态和图 31。自然站立时踝周肌群仍参与维持平衡，参考[静站肌电研究](https://www.nature.com/articles/s41598-017-10015-8)。此处不把一个固定数值当作所有真人的标准。

### 垂臂、肩带和肌肉

逐帧看[真人视频 27](../../tasks/assets/character/27-upper-body-motion-reference-neenvee.mp4)。8.05–8.68 s 腕表落到裤侧，肩带放下后肘贴近躯干。22.65–22.80 s 的侧面用来查肩、肘、腕的前后顺序。23–26 s 双手向后伸，有主动后引的动作。27.33 s 是手臂向前回摆时经过体侧的一帧。参考[图 31](../../tasks/assets/character/31-linen-shirt-neutral-fit.png)的卷袖和自然指形，保留拇指朝前、肘略在腕后以及左右小差异。视频有透视和遮挡，只用作轮廓与时序参考。

[同一机位的垂臂对照](views/f/arm-change.jpg)只对比垂臂调整，其余站姿参数相同。F185 穿鞋站立第 0.2 秒，左肘距身体中线约从 31 cm 收至 23.9 cm，右肘为 23.7 cm，左右腕各 25.4 cm。这里量的是关节中心。F180 采用自己的骨长，左、右肘分别为 23.6 和 23.4 cm，腕各 24.7 cm。着装与贴身彩绘使用相同的腕点。比较用的统一白模单独计算裸足支撑与手腕余量。

[三视图回放](views/f/standing-sitting.mp4)以 24 fps 记录放松站立、让开大腿、落座、起身和收回手臂。姿态匹配选「表面接触」可复现本轮结果。「匹配方向」和「匹配手脚」保留为独立重定向诊断。三个视角读取同一个已求解的姿态。落座过程中重算髋高时，各轮从同一屈膝方向出发，避免首次求解和复用支撑高度时掌根发生偏移。[站坐检查](verify_f.py)在两种身高下分别比较静站、屈膝、接触、坐稳和起身的单视图与三视图，逐项核对所有骨骼的蒙皮矩阵，绝对差低于 0.00001。

上臂接近胸壁时，分别处理胸侧和上臂内侧的软组织。按绑定腋褶分区，受压部分向两边让开少许，袖片读取处理过的体表。站姿衣摆和裤侧给手表、拇指及自然弯曲的手指留空间。对照[贴身三视图](views/f/arms-paint-185.jpg)与[成衣三视图](views/f/arms-cloth-185.jpg)。[OpenStax 肩带与上肢肌群](https://openstax.org/books/anatomy-and-physiology-2e/pages/11-5-muscles-of-the-pectoral-girdle-and-upper-limbs)用于核对锁骨和肩胛的运动方向。这里的软组织响应是按姿势近似的局部位移。

### 承重、腰背和视线

- [OpenStax 骨盆图谱](https://openstax.org/books/anatomy-and-physiology-2e/pages/8-3-the-pelvic-girdle-and-pelvis)给出坐骨结节的位置。[站坐转换侧位片](https://www.jstage.jst.go.jp/article/ssrr/2/4/2_2017-0074/_article/-char/en)和[骨盆旋转示意图 1](https://www.frontiersin.org/journals/surgery/articles/10.3389/fsurg.2022.977505/full)显示坐位时骨盆可向后转，腰椎前凸减小。[坐姿肌电对比](https://pubmed.ncbi.nlm.nih.gov/16946644/)也区分了胸椎主动伸展与腰盆直立时不同的肌肉活动。看书用[图 32](../../tasks/assets/character/32-linen-shirt-seated-fit.png)这类轻微前倾的放松姿势，分段调节腰、胸、颈，头部独立抬起饮茶。
- [坐骨下组织负重 MRI 个案](https://pubmed.ncbi.nlm.nih.gov/23266211/)展示受压变薄及组织移位。[真人视频 28](../../tasks/assets/character/28-seated-motion-shorts-el-puncho.mp4)和[伸腿视频 29](../../tasks/assets/character/29-seated-thigh-knee-deformation-neenvee.mp4)用来区分躯干活动与臀腿支撑。体表本身落在座位上，沿圆凳与圆角椅垫分别计算压平和边缘过渡。两侧各查坐骨附近的体表顶点。采样点数量受网格密度影响，不能解释为压力或真实接触面积。
- 调整前，成衣给骨盆增加 17.7 mm 高度，换成彩绘时还在，F185 坐读体表悬空 15.67 mm。现在按[同帧体表检查](views/f/posture.json)分别报告左右臀部、裤料、足底和鞋底，椅背另做三角形碰撞检查。见[正侧与后侧](views/f/seated-185.jpg)、[臀部近景](views/f/seated-contact.jpg)。

### 亚麻衬衫

[Pratt 纺织研究室](https://textileresearchlab.pratt.edu/fibers/cellulosic-fibers)说明亚麻弹性较小、容易起皱。[站立实穿照](https://magiclinen.com/collections/linen-shirts-for-men)看衣长与侧缝，[坐读实穿照](https://mrsimple.com.au/products/linen-long-sleeve-shirt-natural)看腹前的斜褶、袖窝和门襟。[图 33](../../tasks/assets/character/33-linen-shirt-motion-folds.png)用于对照取壶、倾倒和举杯时肩袖的变化。参考 Bridson 等人的[布料接触](https://graphics.stanford.edu/papers/cloth-sig02/)及[折痕处理](https://graphics.stanford.edu/papers/cloth2003/)思路，将支撑、褶形、碰撞检查分开。外部图只用来观察，没有放进游戏或贴图。

原纸样为屈髋抬高了下摆。现在[衣摆变形](linen.ts)随大腿前移而变化，站立恢复长度，坐下时前襟沿大腿上方折回，后摆和侧缝向下垂，门襟和纽扣共用变形。近看仍有局部硬折和侧缝起伏。没有逐纱线模拟或完整布料动力学。所有这些修正在本地实验室内生效，原有 Blender 绑定模型保持可编辑。

## F.1　辨认来源与导出损失

### 先消除体型差异

由用户在 Humanoit 里自行完成协议操作和两种动画绑定导出。文件来自浏览器临时下载目录，原名为无后缀 UUID。以 GLB 文件头、内部绑定信息、身形和逐点比较识别。

| 用户提供的文件 | 结果 |
|---|---|
| `8c57351e-e7e0-4197-8938-b1de089b6c34` | 首次全权重。身高 185.48 cm，上臂 25.40 cm，髋高 102.23 cm。同索引体表与后两份平均相差 12.1 mm。按用户意见淘汰。 |
| `bf05fe6b-a152-41f9-8d4b-9caddb31fc1d` | [H185-portable.glb](views/f/H185-portable.glb) · 72,919,668 B · SHA-256 `C11A1725F11BA4BD90D23C3F3D243F52CFD3B5B7F777A2BA84159CD58D873E18` |
| `c43d2e20-0008-442a-a70d-61191ff8d8e3` | [H185-animation.glb](views/f/H185-animation.glb) · 80,083,912 B · SHA-256 `6301A2ACA7E088861F695A285ED5D01CEC151341496F8DEB38871F8D434C1F4E`，F 的制作输入。 |

后两份身体的 56,742 个位置及逆绑定矩阵相同。转视角不会把绑定上臂缩短 4.89 cm，也不会改写骨长。导出时穿着的 Sand track shorts 是独立对象，连续身体仍在。母版里把它归入默认关闭的「06 · 导入附件」。运行时只取身体和另配的 E 成衣。

[早期编辑器实拍](views/f/editor.png) 用于说明编辑器界面和取景，拍摄早于重新对齐体型。历史文件为本机 `%LOCALAPPDATA%/Humanoit/research/H185-fit.humanoit`。初始 `asian` / Petite 预设来自 `src/content/body-presets.js` 及 `src/survey/asian.js`，原始约 167.41 cm，身体性征滑杆为 +1.71。历史项目改为 −1.65，肌肉 0.04，脂肪 −0.8。截图所见的女性样本也用于人体测量对照，不能据此判断当前绑定。历史拟合同时调过肩高、胸深、手臂、腰髋与腿部，含肩高 +29 mm、骨盆高 −20 mm、髋宽 −10%、臀深 −9%，目标内腿长 86 cm、大腿围 51 cm、膝围 35 cm、小腿围 34 cm。目标值和最终表面量尺分列理解。

### 实验标签和技术边界

| 标签 | 实际输入与渲染 |
|---|---|
| E | 既有 MakeHuman / MPFB 系列资产、形态键与驱动。D 保留作旧基线，同时为新骨架提供动作目标。 |
| H | 本机安装的 Humanoit 原生 `createPoser`，历史项目的形体、关节与响应数据，CPU 蒙皮后重算法线，Three.js 同机位。编辑器原生视口另有截图。 |
| G | 与 H 同源，改变蒙皮及法线计算位置，用于测 CPU 热点。 |
| W / P | 分别读用户的 All weights · DCC 与 Portable · 4 weights，按骨名、层级与逆绑定矩阵重建。两者均接回相同姿态求解器，两套资产只对照 185。 |
| F | Blender 回导的真实 A 姿 GLB，自有绑定、UV、身体和衣物，多权重顶点着色器。本机仍加载 H 的辅助骨响应，不能独立发行。 |

本机 Humanoit 源码版本 `29ef3b4d429ff6211194d36fe369158e784d0e1c`。`src/epic/contour.js`、`refine.js`、`bind.js` 建立静态体型、表面及关节拟合。`src/posing/skin.js`、`index.js`、`shoulders.js`、`correctives.js` 将骨骼旋转、肩带运动与扭转分解转成姿态响应，数据包含 215 个响应槽和 15 个体型全局量。`src/app/export.js` 经 `src/rig/local.js`、`src/studio/rig-export.js` 导出动画绑定。基础轮廓、关节位置、辅助骨和对应权重能进入 GLB。肩胛和上臂随动作的校正逻辑没有作为独立的可执行约束或自动驱动器交付。

| 审计项 | W | P | F185 运行 |
|---|---:|---:|---:|
| 全文件顶点 / 三角面 | 306,899 / 353,984 | 306,899 / 353,984 | 131,972 / 256,308 |
| 总关节 / 全文件有权重 | 1,185 / 936 | 1,185 / 927 | 342 / 288 |
| 身体有权重的关节 | 907 | 898 | 288 |
| 身体最大影响数 / 超过四组影响的点 | 15 / 32,816 | 4 / 0 | 12 / 15,101 |
| 身体形态 / 带形态法线 / 带形态切线 | 51 / 51 / 0 | 51 / 51 / 0 | 0 / 0 / 0 |
| 材质 / 图像 / 动画通道 | 11 / 16 / 0 | 11 / 16 / 0 | 0 / 0 / 0 |

[W](views/f/H185-animation-audit.json) · [P](views/f/H185-portable-audit.json) · [F185](views/f/F185-audit.json) · [F180](views/f/F180-audit.json) 中逐物件列出形态有效顶点、属性与影响分布。F 身体基础表面和两份原件都有 108,820 三角面。原件每个脸部形态只影响部分点，不能用表情数量代表肩肘校正数。绑定矩阵无奇异和非有限项。glTF 用米、Y 向上，Blender 用 Z 向上。按位置合并 UV 等属性造成的 2,330 个重复索引后，54,412 个唯一点形成连续表面，边界边从 4,632 降至 0，未发现非流形边。母版保留 UV 与权重。运行版合并静止面部链，不启用表情、头发、口腔和高成本纹理，衣物材质由实验室重建。

### 到底保留多少

[六组配对结果](views/f/compare.json) 来自 [测量程序](assess-f.mjs)。固定关节运动方向，关掉手部二次接触。H 与 W 用一致三角形角点找对应，W 与 F 用绑定位置建立 2 μm 容差的空间匹配。取身体 56,742 个带 UV 索引的顶点，含 54,412 个唯一位置。H 在绑定姿态有约 1.15705 mm 的固定落地高度差，动作比较统一骨盆参考系。表中是毫米最大位移，着色器系数以 CPU 浮点复算，另看浏览器真实画面。没有从 GPU 回读 3D 顶点，也没有把位置误差换算成主观相似度。

| 工况 | H 到 W | W 到 F | W 到官方 P | F 直接截四 | 截八 | 关闭姿态修正 |
|---|---:|---:|---:|---:|---:|---:|
| 端杯 3.00 s | 0.00017 | 0.00099 | 10.58574 | 29.349 | 3.882 | 74.869 |
| 举臂 1.66 s | 0.00026 | 0.00100 | 10.50809 | 26.192 | 4.501 | 46.722 |
| 高举 3.13 s | 0.00026 | 0.00084 | 7.78200 | 19.328 | 4.051 | 37.657 |
| 肘 145° | 0.00028 | 0.00100 | 16.07018 | 10.632 | 1.265 | 42.564 |
| 持竿看表 1.20 s | 0.00020 | 0.00101 | 6.84810 | 29.377 | 4.128 | 75.315 |
| 伸腿 2.90 s | 0.00016 | 0.00084 | 6.41713 | 30.015 | 4.067 | 77.817 |

W 到 F 六姿态 RMS 约 0.00030–0.00036 mm，几何重建接近数值舍入。喝茶时 W 到 P 的 P95 为 1.380 mm，峰值 10.586 mm。原 W 直接只保留四项会丢掉平均 6.346%、最高 50.05% 的权重和。静止面部归并后的 F 再直接截四仍会丢掉平均 1.912%、最高 39.36%。官方 P 的权重经过重新处理，其误差不可与直接截四混用。W 和 P 都保有基础切线，每个身体表情影响 2,323–20,328 个点。

**影响视觉最大的动态因素是姿态驱动与辅助骨合用。** 端杯时关闭修正，肩区峰值 24.18 mm、肘区 29.23 mm。145° 屈肘叠加 55° 旋前时肘区达到 42.56 mm。全身峰值也包含髋腿变化。底模决定静态肩颈、胸背、上臂的连续外形，骨架决定力臂和转轴，权重使相邻组织连续受力。上述消融不能将它们合理拆成四个百分比。保留完整链后，白模轮廓高度接近。H 重算法线，F 用混合矩阵的法线变换，细折痕和斜光仍有区别。

## F.2　可编辑母版

[构建](build_f.py) 读取真实 All weights 绑定。保留面部表情、头颈扩展链、牙齿、眼球、UV、材质及 `F_region` 面域。按躯体、骨架、面部、服装、IK 目标、导入附件分组。1185 骨按用途分为 24 主骨、26 扭转、80 肌肉与关节校正、212 指趾相关、843 面口相关，另用重叠组标出 249 根未直接蒙皮的骨。编辑用手脚与肘膝极向控制为空物体，四条 IK 默认影响 0，禁用伸长，避免破坏绑定或覆盖烘焙动画。需要编辑时在 Outliner 开启对应对象和约束。服装对象默认收起隐藏。底模始终保留。

- Blender MCP 实拍可看[基础面](views/f/blender-base.png)、[骨骼](views/f/blender-rig.png)、[线框](views/f/blender-wire.png)、[权重](views/f/blender-weights.png)、[上臂](views/f/blender-arm.png)及[屈臂预览](views/f/blender-pose.png)。
- 时间轴 0 是 A 姿，1 接近，13 握持，25 提杯，37 到嘴，61 放回，73 结束。25 个姿态样本、每三帧一个，12 fps。母版保存了接手指新层之前的端杯身体预览，杯、桌、Handcraft 手指和当前接触修正以浏览器为准。母版里没有完整可交互的 Humanoit 解算器。导出阶段在另一个后台进程中清空运行用动作和表情，已存母版不受影响。
- [185 量尺](views/f/F185-master.json)通过绑定和形变核对后制作[180 量尺](views/f/F180-master.json)。沿踝、膝、髋、胸肩、颈分段改变纵向长度，联动关节、表情与服装。小腿约缩 14 mm、大腿 16 mm，余量分配给胸肩与颈，保留头和脚。下表为网格截面近似围度与骨骼标志点距离，单位 cm，肩宽指关节间距，腕至中指根只量掌段。

| 体型 | 身高 | 头身 | 肩宽 | 胸 / 腰 / 臀围 | 髋宽 / 髋高 | 上臂 / 前臂 | 掌段 | 大腿 / 小腿 | 脚长 |
|---|---:|---:|---:|---|---|---|---:|---|---:|
| F185 | 185.11 | 7.88 | 36.79 | 91.01 / 68.17 / 87.44 | 28.73 / 100.15 | 30.29 / 26.34 | 9.43 | 46.65 / 44.76 | 28.31 |
| F180 | 180.00 | 7.66 | 36.39 | 90.36 / 67.68 / 86.81 | 28.38 / 97.15 | 29.32 / 25.62 | 9.39 | 45.05 / 43.36 | 28.31 |

## F.3　形变与视觉判断

复看本机四段动作视频、静帧和图 28。观察到伸臂时锁骨先行，肩胛随上臂改变位置，屈肘时肘窝压缩但鹰嘴轮廓仍在，旋前时靠近腕的一段变化更明显。第 29 段约 2.7 s 起伸膝，座面仍承重。这里以真人时序和外形为参照，视频没有足够的相机标定支持反解真实肌力。方法参考 [肩胛与肩关节运动研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC2657311/) 和 [Pose Space Deformation](https://www.scribblethink.org/Work/PSD/PSD.pdf)。

| 观察区域 | 同步查看 | 判断 |
|---|---|---|
| 锁骨、肩峰、三角肌和胸臂连接 | [前举](views/f/shoulder.jpg) · [高举](views/f/overhead.jpg) · [关闭修正](views/f/no-correction.jpg) | F 保留肩头向上臂内外侧的渐变，举杯时胸侧折线比 E 短，肱二头肌与三头肌交界少一处突变。肩峰仍可辨。 |
| 后腋、肩胛和背阔肌 | [背侧前伸](views/f/scapula.jpg) · [腋间](views/f/axilla.jpg) · [持竿背侧](views/f/rod-back.jpg) | 后腋襞随抬臂向背部延续，E 内侧窄缝较显眼。接近极限时 F 仍见阴影和皮肤折线。保留真实凹陷。 |
| 肘窝、鹰嘴、前臂扭转 | [45°](views/f/elbow-45.jpg) · [90°](views/f/elbow-90.jpg) · [120°](views/f/elbow-120.jpg) · [135°](views/f/elbow-135.jpg) · [145°](views/f/elbow-145.jpg) | 深屈时 F 肘尖轮廓较完整，肘内压缩过渡较柔，E 肘尖偏窄。斜光下的细痕随法线变化，未在焊接审计中发现裂口。 |
| 骨盆、大腿、膝窝 | [放松](views/f/seat.jpg) · [搭腿](views/f/lap.jpg) · [伸膝](views/f/extend.jpg) · [成衣](views/f/extend-dressed.jpg) | F 臀侧到股外侧过渡更长，大腿截面在伸膝时保留前后差异。膝窝有必要折叠。裤腿、座面接触仍需调，E 在现有家具上的动作更成熟。 |

保留原始姿态校正，没有做全身膨胀或重复叠加 E 的肩肘肌肉键。可独立查看[轮廓](views/f/check-solid.jpg)、[法线](views/f/check-normals.jpg)、[线框](views/f/check-wire.jpg)、[骨架](views/f/check-bones.jpg)、[权重](views/f/check-heat.jpg)及[目标](views/f/ik.jpg)。这些诊断能定位运动差异。压力、肌腹收缩与皮肤滑移仍是绑定和姿态驱动的近似。

## F.4　重定向与接触

[人体适配](native.ts) 从绑定链建立每侧骨轴和参考平面，用肩到肘、肘到腕的方向及前臂旋转重建局部运动。躯干以骨盆和双肩中心校准。手掌以腕、中指和掌宽建立基，保留 F 自身的掌骨与指长。脚踝、鞋底和支撑腿分别计算。三种模式都可倒放。

1. 「匹配方向」优先比较体表和修正，消除不同骨长对关节方向的混淆。量角测试使用这条路径。
2. 「匹配手脚」将 E 的空间目标与肘膝极向交给不同骨长的两段 IK，检查[仅匹配腕部的误差](views/f/grip-before.jpg)。
3. 「表面接触」再引入嘴唇、杯耳、指腹、鞋底、臀部和道具坐标。[修正后](views/f/grip.jpg)杯口随头部走，腕部反解跟随同一位移。双高度饮茶峰值帧的杯沿到中央唇部采样点约 0.94 mm。采样距离不能证明整圈杯沿无交叉。

### 同一把椅子上的读书、倒茶和饮茶

[图 28](../../tasks/assets/character/28-reading-while-pouring-tea-four-views.png) 和 [图 29](../../tasks/assets/character/29-reading-tea-six-keyframes.png) 共用一张 76 cm 高的无抽屉书桌和一把 45 cm 高的木椅，坐垫中心距桌沿 26.6 cm。延续[双手伏案](../../tasks/assets/双手伏案.png)的支撑方式，按[图 30](../../tasks/assets/character/30-close-reading-desk-four-views.png)把书脊对准身体。本次桌面远离人 3.4 cm，椅子后移 5.5 cm 给腰背留空间，人体与书的位置不变。封皮近边到桌沿有 16.85 cm，杯壶各向人移近 2.7 cm。钢笔留在左上方，杯、壶放右边。书、杯、壶的平面坐标分别为 (1.900, 0.884)、(2.233, 0.870)、(2.385, 0.914) m。两种身高和对照列共用这些落点，正式游戏保留原布局。

[时间轴](desk-cycle.ts)全长 18.47 s。[动作](tea.ts)从左右指尖轻搭两页下方的外侧页边开始。1–7 s 右手拿壶、倒水、放回。7.5–13.5 s 从外侧取杯，抬头、贴唇、倾杯，放回原杯托。14.5 s 后右手取右页，左手外移 4.1 cm 让纸落下再回到书角。反翻改为左手取左页。取页时页角先抬起，纸面、纸背、页边与夹点共用局部高度变化，最高 22 mm。读书、取壶与饮茶时躯干前倾 13°、侧倾 0°，胸部转动不超过 3°。杯内水量随时间从 174 mL 增到 210 mL，再回到 174 mL。拖动进度和换视角不会重复倒水，未模拟飞溅。

[侧面前后对照](views/f/reading-head.jpg)中，阅读时头部前向轴的下俯角由 38.8° 减至 26.8°，饮茶峰值为 2.85°。第一人称视点取自动作骨架的眼位，镜头单独对准书面，留出近处双手的视野。没有增加独立眼球动画。[图 30 的 5 秒动作](views/f/close-reading.mp4)沿用同一个阅读姿势，左手扶书，右手收过桌沿后落到大腿，再回到右页外角。搭腿的腕高与掌面倾角按两种身高的裤腿分别调整。

[侧栏跳转](views/f/lab-29.jpg) · [倒茶眼位](views/f/eye-pour.jpg) · [正面](views/f/pour.jpg) · [图 28 四视图](views/f/lab-28.jpg) · [整段连续性及单项切换数据](views/f/desk.json)。表中独立取壶测试的时间从伸手开始，连续回放对应时刻为表内时间加 1 秒。

| 0–6 秒，每 0.1 秒取样 | 185 成衣 | 180 成衣 |
|---|---:|---:|
| 骨盆横移 | 0 mm | 0 mm |
| 肩部中点横向范围 | 10.55 mm | 10.12 mm |
| 裤腿到桌板 / 横枨最小净空 | 62.44 / 16.16 mm | 67.35 / 24.26 mm |
| 右手指表面对桌面最小高度 | 0.71 mm | 0.65 mm |
| 左手指表面对桌面最小高度 | 0.71 mm | 0.65 mm |

[连续性记录](views/f/desk.json)以 24 Hz 加末帧检查两种身高，每种各 445 帧读书饮茶、97 帧反翻、121 帧近读搭腿。桌、椅、书、杯托、骨盆和双足位移均低于 0.001 mm。读书及取放茶具时左腕保持原位，右手回到同一落点。两手静止时距纸面的最小间隙约 0.46–0.54 mm，掌指最低处距桌面约 0.65–0.71 mm，手掌和手指主权重顶点距桌子近边至少 26.48 mm。按书脊两侧各 205 mm 的印刷区估算，手指投影至少留出 3.18 mm。全程双臂到桌板的采样间隙最少 0.37 mm。提壶越过杯旁时，指尖到杯身包络的最小余量为 84.2 mm。取放杯时指尖到杯托剖面的最小余量约 0.40 mm。这里的纸叠、杯身及桌面距离使用局部曲面或包络估算，另以三角形抽查真实几何。

### 手部动画与物件接触

查阅 [Handcraft 仓库](https://github.com/kevintngo/handcraft/tree/af2c578e6489afe88bf5dcc092a5da5cac11be68)、[Full Interaction 动作说明](https://github.com/kevintngo/handcraft/blob/main/library/interactions.md) 和 [重定向适配器](https://github.com/kevintngo/handcraft/blob/af2c578e6489afe88bf5dcc092a5da5cac11be68/retarget/adapter.js)。Blender 后台实际打开 Handcraft.blend 与 Interactions.blend，分别为 35 骨 / 256 动作、233 骨 / 130 动作，60 fps。查看 [Rail 预备](views/f/handcraft/Handcraft-Rail-25.jpg)、[扣合](views/f/handcraft/Handcraft-Rail-59.jpg)、[承重](views/f/handcraft/Handcraft-Rail-74.jpg)、[完整持竿示例](views/f/handcraft/Interactions-Rail-74.jpg)、[Cup](views/f/handcraft/Interactions-Cup-104.jpg)、[Handle](views/f/handcraft/Interactions-Handle-63.jpg)、[Card](views/f/handcraft/Interactions-Card-61.jpg)、[Stylus](views/f/handcraft/Interactions-Stylus-78.jpg)、[送线](views/f/handcraft/Interactions-AdvanceLine-68.jpg)及[动作记录](views/f/handcraft/blender-check.json)。Cup 展示掌心托住球状物，茶杯有耳，选择 Handle 的抓放节奏。

[提取器](pack_hands.py) 读取 hands.glb、catalog 和 bindings，统一到掌纵轴和桡侧基底，保存双手腕部增量与每指三节的量化四元数。12 个动作、24 条左右手记录、4,418 帧，共 566,176 B。保留 [MIT 许可](views/f/handcraft/LICENSE)与 [NOTICE](views/f/handcraft/NOTICE)。Blender 动作、外部手网和全道具不进运行模型。没有替换 F 手部网格、腕部和掌骨。

[独立手指层](hand-layer.ts) 在手臂空间目标、腕朝向和基础指形后按绝对时间采样，释放后跟随原动作。握持时分指错开约 0–2 帧，拇指最后扣合，手腕叠加有界小幅反馈，再用道具局部目标校正指腹。三列依次为 F 的原指形、直接重定向、接触精修。第一列仍包含 F 的骨长和掌面映射。保留未经精修的第二列是为了暴露动作与道具不匹配的位置。

| 场景 | 选用与取舍 | 回放或特写 |
|---|---|---|
| 持竿、展收竿 | Rail 的 25/45/59/74 帧完成预备、贴近、扣合和稳定。常握从承重段进入，避免反复张手。拇食指先固定间距，后三指包绕直径约 28 mm 的握柄。RollGrip、FollowLine 配合双手，AdvanceLine 用于提收。 | [三列](http://127.0.0.1:5184/experiments/character-deformation/?hands&shot=rodHand&cloth) · [指尖](views/f/hand-rodWatch-finger.jpg) · [手背](views/f/hand-rodWatch-dorsal.jpg) |
| 杯和壶 | 取 Handle 开合节奏，按真实耳柄分别定拇指和食指，环指小指自然回收。低比例腕部反馈随提起增加。 | [三列](http://127.0.0.1:5184/experiments/character-deformation/?hands&shot=cupHand&cloth) · [眼位](views/f/hand-cup-handEye.jpg) · [握壶](views/f/hand-pot-handEye.jpg) |
| 书页 | Pinch 分开接近、对掌、持页、释放。使用实际变形页角及法线，接触结束后放松，纸继续运动。阅读时掌指放松搭桌，离桌后才渐入 Pinch，落桌前恢复。 | [三列](http://127.0.0.1:5184/experiments/character-deformation/?hands&shot=pageHand&cloth) · [侧面](views/f/hand-next-handSide.jpg) · [掌心](views/f/hand-next-palm.jpg) |
| 手机 | 原拿取和屏幕坐标定位，右手少量 Card，左手 Tap / Swipe。滑动试验移动触点，没有驱动应用滚动。 | [站姿取机](views/f/stand-phone.jpg) · [坐姿](views/f/seat-phone.jpg) · [滑动](http://127.0.0.1:5184/experiments/character-deformation/?hands&shot=swipeHand&cloth) |
| 钢笔、自然放松 | [钢笔](writing.ts)跟随现有笔夹与笔尖的局部坐标，取 Stylus 握姿，以拇食中三指约束。Rest 用于站坐和搭腿，左右错时。 | [握笔](http://127.0.0.1:5184/experiments/character-deformation/?hands&shot=penHand&cloth) · [搭腿](views/f/lap.jpg) |

[接触抽样](views/f/hands.json)基于 F 的中节、远节主权重顶点。以下为 185 cm 体型的结果，距离单位为 mm，负值表示表面进入代理体。各指标含义不同，不能直接相加。

| 测试 | 原指形 | 重定向 | 精修 |
|---|---:|---:|---:|
| 1.2 s 持竿，五指到竿柄表面的距离范围 | −0.4 至 18.8 | −12.9 至 21.9 | −0.7 至 0.8 |
| 2.76 s 饮茶，杯身上段最大侵入 | 7.35 | 16.68 | 0 |
| 1.64 s 翻页，拇指 / 食指到页角 | 2.0 / 4.7 | 21.1 / 23.9 | 0.2 / 0.7 |

杯身按半径 47 mm、高度 32–72 mm 的实心上段检测。精修后杯耳中段的局部代理体仍有最高约 2.7 mm 压入，180 版持竿局部约 1.4 mm。侧面、掌心、手背、指尖的正交近景截取手附近深度，可能裁到桌面或道具，实际遮挡请看「眼位看手」与正常第一人称。配套动作展示抓放，尚无独立软指腹、摩擦反馈或全身自碰撞。钢笔没有生成笔迹。

### 服装、动作范围与回归

[贴身彩绘](body-paint.ts)直接给原身体三角形着色，以各身高的绑定骨点确定领口、袖边、腰线和裤子区域。彩绘显示原体表，保留鞋与腕表。可选网格在绑定空间中每 30 mm 一线，蒙皮后随体表变形，适合看肩腋、腰侧和肘窝挤压。配色使用 E 的亚麻白与暖灰褐。彩绘和成衣共用骨架、姿态修正与着装接触点，因此拿掉裤片后手和腿之间可以看到裤料预留量。[同帧三种显示](views/f/paint-fit.jpg) · [逐点记录](views/f/paint.json)。180、185 cm 各选 10 个姿势，每次切换都复用同一份身体网格，56,742 个身体顶点的最大坐标差为 0 mm。

[服装拟合](tailor_f.py)从已有 E 母版读取亚麻衬衣、长裤和皮鞋，分别适配两套 F。旧版直接取最近体表权重，翻领与衣身容易互穿。新版按胸背、肩、门襟及领座连续过渡，让翻领外缘跟随贴近的衣身，减小颈骨牵扯。E 与 F 原本都使用 `#e7d9c8`，此前 F 丢失了第二套纹理坐标和材质的着色器回调。现恢复衣褶明暗、缝线和领下遮蔽。F185 取壶 3.071 s 的翻领与衣身相交三角形对数由 7,842 降为 0。两套 F 母版及 GLB 均已更新，保留原身体、骨架、长裤和鞋。动态衣片与贴身彩绘在实验室内运行。[原领口](views/f/collar-before.jpg) · [修正后](views/f/collar-after.jpg) · [E 与 F](views/f/collar.jpg) · [其他角度](views/f/collar-views.jpg)

[手表适配](watch-fit.ts)最初只对齐前臂轴，沿用旧表带时，185 cm 阅读姿势的皮带局部进入腕面约 5.3 mm，坐着看表时表壳局部约 5.9 mm。现按当帧左腕蒙皮和带宽切取截面，在腕轴周围采 64 个方向计算外轮廓。表壳、指针和表耳保留原毫米尺寸，表底按腕背定位。皮革、线迹与表扣按切面变形，设计余量约 0.95 mm。切回 E 时恢复旧表尺寸。[表盘、表带和表扣](views/f/watch-fit.jpg)

[动态衣片](fabric.ts)对腋下、袖管、肘窝、前下摆和裆缝局部计算衣料相对蒙皮的位置。网格按 17 mm 空间单元查邻近体表，屈肘时沿上下臂夹角的平分线引导内折布片。四轮邻接平滑配合体表投影，对受拉长边增加采样。同一帧里，衬衣顶点相对查询点的位移小于 3 mm 时可沿用接触面。变形变大时重新查询，最后对有明显位移的衣片再检查一次。裤裆较窄，每轮都重查。着色器在蒙皮后叠加位移。成衣接触模式同时调整肘部朝向、搭膝时的手掌高度和自然站距，握物目标不动。着衣抬臂时用自然分腿和放松的非测试臂，原方向对照仍用统一白模。没有删掉或遮住衣服内部的身体网格。第一人称单独裁去遮挡视点的头部。[站坐与抬臂](views/f/cloth-fit.jpg)

[Blender 相交检查](fit_audit.py)接收运行时变形后的身体、服装、表带和道具表面。[结果](views/f/fit.json)含 180、185 cm 各 114 个姿势。每种身高各取 30 个读书与茶姿势、13 个反翻、16 个近读搭腿和 55 个其他姿势。交叉伸手加入胸廓旋转与右肩前送，避免右上臂挤入衣身。228 个姿势均未检出腕表、衣裤或鞋与身体相交，也未检出翻领穿过衣身。118 个桌前样本另通过桌子、椅背、坐垫、静止书页、封皮、钢笔、两臂和腕表的相关检查。翻动中的书页检查让位的手臂，夹持手仍以指腹到夹点的距离衡量。抽查未涵盖所有时刻和全部衣片之间的相交。尚未模拟惯性或摩擦，局部软组织受压为几何近似。肩腋、腰口及袖缝近看仍有局部折线，坐读时前衣摆局部离开大腿。

[动作扫描](views/f/sweep.json) 为 37 组连续动作各取含首尾 49 点，另加 5 个肘角。两种身高、白模和成衣各 1,818 次，总计 7,272 次。涵盖站坐、前伸、侧举、高举、[交叉](views/f/across.jpg)、前臂旋转、[看表](views/f/seat-watch.jpg)、触屏、[翻页](views/f/page.jpg)、饮茶、倒水、钢笔、手掌搭腿及伸腿。接触模式除极限伸腿外的四端点求解误差均低于 0.001 mm。极限伸腿时，185 抬起的脚踝最大残差白模 5.00、成衣 5.26 mm，180 两种显示下均低于 0.001 mm。保留骨长和这个限制供后续标定。放松坐姿支撑脚底约 0 mm，更新后的[直接体表测量](views/f/posture.json)中，F185 贴身坐读两侧距垫面各 0.58 mm，裤料距垫面约 0.03 mm。没有模拟坐垫压缩。

[钓鱼动作](angling.ts) 复用动作 8 / 9 / 10 的手竿方向和握持位置，沿用原 [展竿](views/f/unfold.jpg) 与 [收竿](views/f/fold.jpg)，增加 [抛投](views/f/castLine.jpg) 与 [提线](views/f/drawLine.jpg) 的身体和竿姿试验。保留现有手竿，未虚构卷线器。演示没有完整鱼线、水面、饵或鱼的反作用。

## F.5　Three.js 与双显卡实测

[GLB 读入](runtime.ts)验证文件、节点层级、骨名、权重与逆绑定，避免只归一化第一组。将不动的脸部链折到上级后，F 身体最多 12 项。初期 CPU 只求姿态和 3×4 矩阵，保留辅助骨的缩放与剪切。[着色器](palette.ts)一次归一化全部有效权重，以逆转置处理法线。F185 的 GLB 为 14,972,312 B，F180 为 14,972,632 B。342 行姿态纹理原始大小 16,416 B。索引和权重缓冲每点 72 B，身体约 3.90 MiB，含全部衣物约 9.06 MiB。运行版不使用形态纹理。这些是缓冲字节数，不等于整卡显存。

### 基线与计时边界

Windows Chromium / ANGLE / D3D11，核验实际渲染器名称。两卡均支持 `EXT_disjoint_timer_query_webgl2`。单人物、旧 E 的 960×540 与 1920×1080 像素，保持相机、光照、时刻、动作一致。先预热四轮，E / F 和 F / E 逐轮交替，各 36 个样本，连续喝茶各 64 个。GPU 查询覆盖实际 `renderer.render`，CPU 覆盖动作采样到提交结束，另计提交前、重定向与法线。rAF 间隔超过 33.33 ms 单独计数。模型已驻留，两套系统共用测试标签页。图 29、图 30 与三视图站坐回放采用 24 fps，其余回放为 12 fps，均由浏览器按固定动作时间重放，不能作为实机帧率。

[初期 Iris Xe](views/f/speed-iris.json) · [初期 MX330](views/f/speed-mx.json) 为引入 Handcraft 之前的骨架与渲染基线。960×540 白模下 H 的 CPU 中位 32.8 / 33.3 ms，其中重算法线 21.8 / 22.8 ms。G 改为 GPU 蒙皮后两卡 CPU 为 4.1 / 5.7 ms，W 为 4.8 / 4.3，P 为 4.1 / 4.7。瓶颈首先是逐点回写和法线重算。F 在双列交错试验里只计一次提交，基础姿态及重定向通常约 0.6–1.0 ms，提交前合计约 1.7–4.3 ms。

| GPU 中位 / P95，ms | Iris E | Iris F | MX330 E | MX330 F |
|---|---:|---:|---:|---:|
| 960×540 放松白模 | 2.25 / 2.79 | 1.97 / 2.29 | 3.21 / 7.80 | 2.39 / 5.43 |
| 960×540 放松成衣 | 2.42 / 3.00 | 3.52 / 12.55 | 0.93 / 8.25 | 1.40 / 10.60 |
| 960×540 连续饮茶白模 | 2.35 / 3.02 | 2.83 / 3.48 | 6.73 / 6.78 | 6.00 / 6.04 |
| 1920×1080 放松白模 | 2.56 / 3.28 | 3.24 / 7.25 | 7.87 / 7.90 | 5.66 / 5.69 |
| 1920×1080 放松成衣 | 3.43 / 4.01 | 3.99 / 5.66 | 12.07 / 12.09 | 13.09 / 13.13 |
| 1920×1080 连续饮茶成衣 | 4.11 / 4.75 | 4.90 / 6.73 | 17.77 / 17.86 | 18.95 / 19.05 |

- 静坐白模 E / F 分别为 31 / 21 次绘制、151,610 / 125,156 三角面。成衣为 40 / 36 次、222,094 / 272,644 面。含凳、表和测试环境。960 饮茶白模 Iris 的长间隔为 E 8、F 12。1920 成衣饮茶 MX330 单是 GPU 中位就超过 60 Hz 帧预算。
- 960 白模只改变 F 权重上限，四、八、十二项 GPU 中位分别为 Iris 2.085 / 2.016 / 2.125，MX330 5.25 / 5.27 / 5.31 ms。均预留三组属性，此项只测计算分支。截四的空间误差明显，研究母版保留完整权重。
- [Iris 首次加载](views/f/cold-iris.json) E / F 3,915 / 2,252 ms，[MX 首次加载](views/f/cold-mx.json) 3,212 / 1,919 ms。从导航到强制读回首帧，分别新建浏览上下文，E 先启动。包含控制用资产、D 代理、网络和编译，同一浏览器进程和操作系统缓存可能复用，不能当成完全冷盘差值。
- 初期 F 和对照驻留时标签页 JS 堆常见约 291–331 MiB。MX 实测整卡 329–799 MiB，包含其他程序。Iris 共享显存、单一人物专用显存没有可靠读数。[MX 复测](views/f/repeat-mx.json)记录了 139–1531 MHz 调频。白模同为 960，一轮 E / F 约 0.93 / 0.86 ms，另一轮 5.53 / 4.14 ms，不能跨轮将差异全归给人体。

### 加入手指层后的连续测试

共用书桌及动态衣片加入前，960×540 成衣，E / F 交错各 42 个样本。用原指形和精修作两轮对比。将 E 也列出来，避免把环境波动归入手指开销。[Iris 长帧原始记录](views/f/handperf-iris-long.json) · [Iris 单独复测](views/f/handperf-iris.json) · [MX330](views/f/handperf-mx.json)

| 动作与显卡 | F CPU 原 / 精修 | E / F 精修轮 GPU 中位 | F 精修轮 GPU P95 | E / F 长间隔数 |
|---|---:|---:|---:|---:|
| 喝茶 Iris 初次 | 10.1 / 8.2 | 42.17 / 60.00 | 254.72 | 20 / 20 |
| 喝茶 Iris 复测 | 8.6 / 8.5 | 22.66 / 30.43 | 68.96 | 14 / 16 |
| 翻页 Iris 复测 | 5.0 / 5.3 | 18.45 / 21.49 | 38.56 | 10 / 12 |
| 喝茶 MX330 | 7.3 / 8.0 | 1.18 / 1.63 | 1.66 | 0 / 0 |
| 翻页 MX330 | 4.2 / 4.3 | 9.04 / 10.59 | 11.07 | 1 / 0 |

两次 Iris 测试都有明显长帧，复测也未恢复到早期基线。E 同时受影响，当前样本不能确定是 GPU 调度、内存压力、其他负载还是组合原因。没有锁定频率或修改系统电源选项。**目前无法保证集显成衣连续播放的稳定性。** 后续应先把测试分成固定功耗、独立进程、长时间多轮，再分离衣物、截图工具和着色器开销。

### 图 29 整段回放的成衣开销（领口重做和图 30 调整之前）

[Iris Xe](views/f/fitperf-iris.json) · [MX330](views/f/fitperf-mx.json)。同机位、同样的 96 个时间点覆盖 18.47 s，顺序为 EF 与 FE 两轮。下表每格依次列出两轮结果。CPU 为采样至提交完成的中位数，GPU 为渲染计时中位数，单位均为 ms。长间隔数为提交后到下一次浏览器帧回调超过 33.33 ms 的次数，每轮 95 或 96 个间隔。两类计时互有重叠。

| 设备及画布 | E CPU | F CPU | E GPU | F GPU | F 长间隔 |
|---|---:|---:|---:|---:|---:|
| Iris 960×540 | 3.1 / 2.9 | 25.1 / 25.2 | 4.05 / 3.97 | 5.00 / 4.83 | 3 / 0 |
| Iris 1920×1080 | 4.0 / 3.5 | 35.2 / 31.4 | 7.17 / 7.11 | 8.08 / 7.91 | 67 / 36 |
| MX330 960×540 | 2.5 / 2.3 | 24.8 / 23.7 | 3.09 / 2.99 | 3.81 / 3.81 | 5 / 0 |
| MX330 1920×1080 | 2.2 / 2.0 | 29.9 / 26.9 | 5.50 / 5.50 | 6.19 / 6.19 | 14 / 5 |

最初每次平滑后都查找最近体表，960×540 时两卡 F 的 CPU 中位数为 29.7–35.4 ms。本帧内复用短距离接触面后降至 23.7–25.2 ms。显卡调频和测试环境也有影响。当前的局部碰撞校正仍明显增加 CPU 时间。1080p 尤其在集显上存在长帧，建议在实验室用单视角检查节奏，固定帧率视频用于核对动作。当前完整算法适合近景研究，后续可尝试只对接触区域做分层碰撞。

### 资产许可与发布判断

以下是 2026-12-20 查阅的适用边界，具体发行以实际接受的版本和 Epic 确认为准。

- [Humanoit 许可清单](https://github.com/azakhary/humanoit/blob/main/LICENSES.md) 将原始代码、文档与角色资产分开。MIT 范围包括其原始代码及列明的三张 Soft Porcelain 图，人体、绑定数据及其他贴图要单独清点。OpenRigLogic 的 MIT 声明只覆盖相应部分。原料含 Epic / MetaHuman 数据，修改绑定或转成 Blender 不会消除源资产条件。
- [MetaHuman 的官方说明](https://www.metahuman.com/license)允许使用其他引擎和创作软件。Three.js 可以作为运行环境，仍需核对授权内容如何嵌入和分发。只读公开资料、私有本地研究、使用官方导出、把原件交给别人、发行可下载产品是不同的使用方式。用户已亲自处理本次官方导出。本地验证没有代签协议、公开上传或分发受限模型。
- [Unreal Engine EULA](https://www.unrealengine.com/eula/unrealengine) 本机随附文本和官网均标注 2026-12-10。依第 2–4、7–9、17–23 节逐项核实产品分类、嵌入形态、终端协议、版权及商标标注、AI 使用限制和协作者权限。浏览器会直接请求 GLB，不能据此认定已符合嵌入式分发要求。发布前需让 Epic 或法律顾问确认具体的下载、缓存和资产提取风险。不要公开这份实验服务、可编辑母版、辅助骨响应表或单独原始包。
- 对需要计版税的变现产品，按条款在发行或开始变现前提交 Release Form。一般费率为可计版税收入的 5%，单产品首 100 万美元终身总收入及季度总收入低于 1 万美元的季度有相应排除。席位是另一项判断，免版税用途中的个人和独立开发者例外看集团连续 12 个月总收入低于 1,000 万美元等具体条件。不能仅凭本次导出或换用 Three.js 推定费用或全部豁免。
- Handcraft 取固定版本 [af2c578](https://github.com/kevintngo/handcraft/tree/af2c578e6489afe88bf5dcc092a5da5cac11be68)，代码和库内动作按[仓库 MIT](https://github.com/kevintngo/handcraft/blob/af2c578e6489afe88bf5dcc092a5da5cac11be68/LICENSE)及[随附声明](https://github.com/kevintngo/handcraft/blob/af2c578e6489afe88bf5dcc092a5da5cac11be68/NOTICE)记录。再使用适配轨道时保留 Kevin Ngo 2026 版权、许可全文和 Three.js 声明。逐文件 SHA-256 在提取器中，未复制完整仓库。手部动画许可不能代替所驱动人体的授权。

### 清理、复现和路线选择

- 用户许可清理的错误体型按内容核对后删除其下载与实验副本。切换母版时留过临时恢复文件，检查旧场景的基础点、姿态、变换和键后清除。保留真正匹配的 W、P、F185、F180、原生项目和用户所有参考。未清理用户其他下载。
- 清理本轮 32 张试拍、参考视频抽帧、构建日志、中间姿态、导入探针、缓存、已审阅的重复游戏截图、约 58 MB 可重取的 Handcraft 原始资源与中间清单。已清除两套装配试样及验收前临时截图，保留 F180、F185 正式实验母版和本轮有效对照。保留 21 张源动作验收图、压缩轨道、许可和可重建脚本。[正式入口回归数据](views/f/game-regression/metrics.json) 保留。含新回放和检查文件的 F 区约 385 MiB。A 是动作控制来源，C 仍用于权重和历史关节对照，D 是适配代理和 E 输入，E 为现有可独立运行方案。
- 检查覆盖 19 个直达网址、播放暂停与逐帧、6 个手部场景 × 5 个机位、双高度和 9 段可解码视频。实验室仍有两版 Three.js 同时加载的警告。正式入口日夜、室内外、道具和开合检查无脚本错误，保留着色器 X4122 精度及 X4008 除零警告。实验室 TypeScript、项目 typecheck 和 build 均通过。命令在 [HANDOFF](HANDOFF.md)。
- **现阶段保留 E 作为可部署的技术基础。** 保留它的时钟、视线、相机、坐站支撑、双段 IK、手表与手机、书页和钓具接触、成衣裁片和对照工具。F 作为长期高保真研究母版，继续验证授权、脱离本机服务的姿态驱动、成衣与集显长帧。优先做衣物内部和低形变区域局部简化、变形分区和第一人称裁剪，保留肩腋、肘腕、髋膝和指尖密度。无需立即全身重拓扑或统一减面。
- 若无法获准随游戏分发或求解成本不合适，沿现有 MakeHuman / E 的可用资产独立制作肩胛滑移、胸臂牵引、深屈肘和后腋校正，复用这次手指层的事件设计和目标测量，避免拷贝 Epic 人体、权重或响应数据。当前没有切换正式游戏入口、迁移引擎、提交或推送。
