# 鱼来人物研究 · E、F 与 G1

## G1.1　无发母版、眼睑、独立短发与材质

[40a、G1、Head-B 三栏观察](http://127.0.0.1:5184/experiments/character-deformation/gr/) · [无发 A / B](http://127.0.0.1:5184/experiments/character-deformation/gr/#ab) · [眼裂宽度](http://127.0.0.1:5184/experiments/character-deformation/gr/#width) · [单眼微距](http://127.0.0.1:5184/experiments/character-deformation/gr/#micro) · [研究、性能与复现说明](GR1.md)

[Head-A 归档](views/G1.1-Head-A/G1.1-Head-A.blend) · [Head-B 无发](views/gr/G1.1-Head-B.blend) · [Head-B 带发](views/gr/G1.1-185.blend) · [正面双渲染](views/gr/final.jpg) · [表情播放](views/gr/hair-motion.mp4) · [转台](views/gr/turntable.mp4)。Blender 第 10 帧按 F12。当前待审，实验数据只保留在本机。

## G.1　185 cm 人体和外貌候选

[打开 G1 观察页](http://127.0.0.1:5184/experiments/character-deformation/g1/) · [34e 发型对照](http://127.0.0.1:5184/experiments/character-deformation/g1/#hair) · [G1 结果、尺寸、来源和限制](G1.md) · [Humanoit 原生发型](views/g1/native-hair.png) · [三列体型](views/g1/compare.jpg) · [转台](views/g1/G1-360.mp4)

使用 [G1-185-Groom.humanoit](views/g1/G1-185-Groom.humanoit) 继续编辑原生身体、头脸与 Hair Studio 发束。使用 [G1-185-Fit.blend](views/g1/G1-185-Fit.blend) 检查全权重、局部修形、展示短裤和静态发片。研究资产和私人参考仅留本机。G.1 独立于旧 G 的 GPU 蒙皮实验。等待美术验收。

## E、F　历史人体与动作对照

[31 E / H / F 站姿侧面](http://127.0.0.1:5184/experiments/character-deformation/?shot=neutral) · [31 自然垂臂](http://127.0.0.1:5184/experiments/character-deformation/?shot=arms) · [垂臂成衣](http://127.0.0.1:5184/experiments/character-deformation/?shot=arms&cloth) · [站立、坐下和起身](http://127.0.0.1:5184/experiments/character-deformation/?shot=settle&play) · [32 坐姿与成衣](http://127.0.0.1:5184/experiments/character-deformation/?shot=sitting) · [33 同桌回放](http://127.0.0.1:5184/experiments/character-deformation/?shot=linen&play)

[站坐与衣料参考](F.md#posture) · [侧后四视图](views/f/seated-185.jpg) · [座面近景](views/f/seated-contact.jpg) · [垂臂与成衣](views/f/neutral-fit.jpg)

[本轮 F.1–F.5 结论、许可和性能](F.md) · [复现与交接](HANDOFF.md) · [双手伏案俯视](http://127.0.0.1:5184/experiments/character-deformation/?shot=readingTea&over) · [图 29 同桌读书、倒茶和饮茶](http://127.0.0.1:5184/experiments/character-deformation/?shot=readingTea&play) · [腕表特写](http://127.0.0.1:5184/experiments/character-deformation/?shot=fitWatch) · [坐稳倒茶四视图](http://127.0.0.1:5184/experiments/character-deformation/?shot=readPour&play) · [E / H / F 喝茶](http://127.0.0.1:5184/experiments/character-deformation/?compare=EHF&match=surface&shot=tea&play) · [手指三列](http://127.0.0.1:5184/experiments/character-deformation/?hands&shot=rodHand&cloth)

F185、F180 的 [Blender 母版与运行资产](views/f/) 仅在这台电脑的 Git 忽略目录。先开 5184 的 Vite 和 5869 的只读服务。H 是本地原生求解器对照，G 是同一数据的 GPU 试验，W / P 是官方全权重和四权重，F 是 Blender 回导。F 继续依赖本机姿态响应。方向匹配用于解剖对照，表面接触用于持物和支撑。成衣选 E / F，含 H / G / W / P 的组合限 185 白模。观察握姿时可在原指形、重定向和接触精修之间切换。未开启本地 H 服务时仍可看原 A / C / D / E。

[图 30 近读与搭腿](http://127.0.0.1:5184/experiments/character-deformation/?shot=closeRead) · [侧面播放](http://127.0.0.1:5184/experiments/character-deformation/?shot=closeRead&side&play) · [阅读眼位](http://127.0.0.1:5184/experiments/character-deformation/?shot=closeRead&eye) · [贴身网格](http://127.0.0.1:5184/experiments/character-deformation/?shot=paint&grid) · [E / F 衣领](http://127.0.0.1:5184/experiments/character-deformation/?shot=collar)

近读和连续读书默认用贴身彩绘。先暂停，点侧栏顶部「彩绘网格」看肩、肘与腰的变形，点「成衣」检查领口和袖口。[四视图](views/f/close-reading.jpg) · [彩绘、网格与成衣](views/f/paint-fit.jpg) · [头部调整前后](views/f/reading-head.jpg)

## 既有 E.0–E.5

[打开人物实验室](http://127.0.0.1:5184/experiments/character-deformation/) · [E 研究与性能记录](E.md) · [交接和复现](HANDOFF.md) · [参考资料](sources.md)

默认显示 **185 cm 持竿看表 1.200 秒**，左侧 D 为稳定基线，右侧 E 为新候选。保留 A、C 和原 C/D 对照。没有更改游戏入口和正式角色。此处的 E 基线可独立使用。

## 看图与复查

- 点击「前斜 · 腋下」「后仰 · 上臂」或「腋间 · 背侧」会回到原动作。「动作 × 形变」左 D 右 E，上排原动作，下排新动作。逐帧检查时先固定一排，用同一动作对比形变。再固定一列看动作差异。
- 「统一白模」使用同一材质。「轮廓」去掉光照。线框、法线、权重、骨骼与柔光、斜光、轮廓光可以交叉验证。自由视角可旋转和缩放。要对照两种衣着，选「白模 · 成衣」，使用当前方案的最后一具人体。
- H 以 185 cm 原生体型运行，可选 D/H、H/E、D/H/E 或 H。方向匹配优先看关节形态，手脚匹配优先看道具关系。H 缺少匹配本项目的成衣。左侧面板中的 H 专属骨骼权重只对 H 有意义。选择 180 cm 会返回 D/E。
- 本机验收图沿用被忽略的 `views/` 目录。重建图像和数据的命令见 [HANDOFF](HANDOFF.md)。下表都是浏览器实拍或 Blender 视口，不含用户原图。

| 复查目标 | 直接查看 |
|---|---|
| 左腋襞 | [E 修改前后](views/e/axilla-fix.jpg) · [同机位 D/E](views/e/axilla.jpg) · [四格](views/e/axilla-matrix.jpg) · [180 cm](views/e/axilla-180.jpg) · [连续](views/e/axilla.webp) |
| 持竿看表 | [前斜](views/e/rodFront.jpg) · [后仰](views/e/rodLow.jpg) · [前斜四格](views/e/rodFront-matrix.jpg) · [后仰四格](views/e/rodLow-matrix.jpg) · [连续](views/e/rodWatch.webp) |
| 滑动与压缩 | [屈伸叠加旋转](views/e/sweep.webp) · [翻掌](views/e/twist.webp) · [定腕换肘平面](views/e/pole.webp) · [外展](views/e/arc.webp) · [145°](views/e/elbow-145-67.jpg) |
| 生活动作 | [取机 1.007 s](views/e/phone.jpg) · [坐姿看表 1.2 s](views/e/watch.jpg) · [坐姿取机](views/e/seatPhone.webp) · [触屏](views/e/seatTap.webp) · [正翻](views/e/next.webp) · [反翻](views/e/prev.webp) · [提壶、倒茶](views/e/pot.webp) · [饮茶](views/e/cup.webp) |
| 第一人称 | [手机](views/e/phone-eye.jpg) · [手表](views/e/watch-eye.jpg) · [书](views/e/page-eye.jpg) · [竿](views/e/rod-eye.jpg) · [倒茶](views/e/pour-eye.jpg) · [饮茶](views/e/sip-eye.jpg) |
| 下肢与承重 | [落座和起身](views/e/settle.webp) · [伸腿屈膝](views/e/extend.webp) · [掌根](views/e/short-palm.jpg) · [后髋明线](views/e/seam.jpg) · [D 分色](views/e/stitch-D185-bare.jpg) · [E 分色](views/e/stitch-E185-bare.jpg) |
| 实验室 | [界面](views/e/lab.jpg) · [线框](views/e/axilla-wire.jpg) · [法线](views/e/axilla-normals.jpg) · [无光](views/e/axilla-solid.jpg) · [权重](views/e/arm-heat.jpg) · [骨架](views/e/arm-bones.jpg) |
| Blender | [D](views/e/blender-D-surface.png) · [E](views/e/blender-E-surface.png) · [D 权重](views/e/blender-D-upper.png) · [E 权重](views/e/blender-E-humerus.png) · [腋襞](views/e/blender-E-axilla-grid.png) · [肘窝](views/e/blender-E-flex.png) |

---

## C.1–C.3 历史记录

以下为 C/D 当时的界面和数据。当前默认方案和验收路径以页首及交接文档为准。旧版验收程序可以从起始提交恢复到单独位置，请勿直接运行旧生成器覆盖基线。


[打开人物实验室](http://127.0.0.1:5184/experiments/character-deformation/) · [交接](HANDOFF.md) · [真人参考、观察和授权](sources.md) · [验收图及动图](views/)

本轮的推荐候选为 **D**。185 cm 主体与 180 cm 适配版均可编辑，正式场景保持原样。实验沿用仓库的角色实例、动作控制器和采样器。A 是仓库原有整身角色，C 是上一轮最佳实验，D 从 C 的 Blender 文件派生。A 只代表实验中的整身基线，不能据此推断游戏默认载入哪个角色。

## 怎么看

1. 首屏用 185 cm、取机 1.007 s、头顶斜后方和原动作，左 C 右 D。点击「看表 1.200 s」切到坐姿左臂。改为「统一白模」后选肘部，切换「全部」，排除材质差别。第一人称沿用原控制器的眼点，外部视角共用投影方向与比例，关节特写单独对准相应骨点。
2. 「动作 × 形变」左列 C、右列 D，上排原动作，下排新动作。固定一列看动作，固定一排看形变。「白模 · 成衣」使用所选最后一个模型。25、26 用于检查翻书俯视和双侧面。滑块精度 1 ms，逐帧步长 1/60 s，支持 0.1、0.25、0.5、1 倍速。
3. 手动调节左右关节可绕开道具控制器。用定角翻掌、固定手掌换肘平面、屈肘加旋转、抬臂前伸与侧展检查连续状态。单侧测试固定另一侧和呼吸基帧。自由视角可拖动旋转和缩放。形态总开关、肩部、屈肘、膝与坐垫、辅助骨、D 扭转和动作协调可分开诊断。关掉修正后出现的内弯缺口仅用于定位。

| 观察位置 | 实际浏览器画面 |
|---|---|
| 取机 1.007 s | [问题机位](views/phone.jpg) · [右肘 A/C/D](views/phone-elbow.jpg) · [四格](views/phone-matrix.jpg) · [第一人称](views/phone-eye.jpg) |
| 看表 1.200 s | [问题机位](views/watch.jpg) · [左肘 A/C/D](views/watch-elbow.jpg) · [四格](views/watch-matrix.jpg) · [第一人称](views/watch-eye.jpg) |
| 诊断 | [界面](views/lab.jpg) · [线框](views/wire.jpg) · [权重](views/heat.jpg) · [法线](views/normals.jpg) · [无光照](views/solid.jpg) · [骨架](views/bones.jpg) |
| 屈肘 | [30°](views/elbow30.jpg) · [60°](views/elbow60.jpg) · [90°](views/elbow90.jpg) · [90° 加旋转](views/elbow90-roll.jpg) · [120°](views/elbow120.jpg) · [145°](views/elbow145.jpg) |
| 肩与腋 | [正面](views/shoulder-front.jpg) · [侧面](views/shoulder-left.jpg) · [背面](views/shoulder-back.jpg) · [前伸俯视](views/shoulder-top.jpg) · [白模与成衣](views/reach.jpg) |
| 下肢 | [膝](views/knee.jpg) · [膝窝](views/fossa.jpg) · [坐垫](views/support.jpg) · [脚底](views/feet.jpg) · [持竿](views/rod.jpg) |
| 道具 | [触屏前](views/tap-in.jpg) · [接触](views/tap.jpg) · [撤回](views/tap-out.jpg) · [腕表](views/wrist.jpg) · [阅读](views/reading.jpg) · [页角](views/page.jpg) · [25](views/25.jpg) · [26](views/26.jpg) · [180 cm 翻页](views/short.jpg) |
| 连续生活动作 | [站立取机](views/standPhone.webp) · [坐姿取机](views/seatPhone.webp) · [坐姿触屏](views/seatTap.webp) · [站姿看表](views/standWatch.webp) · [坐姿看表](views/seatWatch.webp) · [向后翻页](views/next.webp) · [向前翻页](views/prev.webp) |
| 连续独立测试 | [前臂旋转及松拳](views/twist.webp) · [移动肘平面](views/pole.webp) · [0°–145° 往返](views/sweep.webp) · [举臂与侧展](views/arc.webp) |

动图直接采自同一 WebGL 画布，约 12 帧/秒，标注行列和时间。它们适合看节奏，细部以静帧和实验室慢放为准。原游戏人物整身对照的倒茶回归另见[第一人称](views/tea.jpg)和[侧面](views/tea-side.jpg)。

## 坐姿与圈图核对

两个入口都定位在 **185 cm 坐姿取机 1.200 秒**。「坐姿取机 · 侧面」看全腿，「圈图 · 右膝」看右后斜视特写，改为全身可看原构图。动作菜单选择「站立至落座与起身」「坐姿伸腿与屈膝」可看完整过程。使用左右开关选择主动腿。

| 想检查的位置 | 实拍记录 |
|---|---|
| 圈图同机位 | [当时的 D 与当前 D](views/knee-fix.jpg) · [C/D 半身](views/circled.jpg) · [C/D 局部](views/circled-knee.jpg) · [Blender 右膝](views/blender-oblique.png) |
| 坐姿专项开始前与现在的 D | [正面](views/before-after-front.jpg) · [侧面](views/before-after-side.jpg) · [后面](views/before-after-back.jpg) · [俯视](views/before-after-top.jpg) · [近景](views/before-after-detail.jpg) |
| 两种身高白模与成衣 | [180 cm](views/fit-180.jpg) · [185 cm](views/fit-185.jpg) |
| 投影与衣物 | [站立](views/before-after-base.jpg) · [剪影](views/before-after-silhouette.jpg) · [成衣](views/before-after-shirt.jpg) · [Blender 单腿、双腿、网格、骨架与权重](views/blender-thigh.jpg) |
| 动作 | [站立到坐下再起身](views/settle.webp) · [屈膝到伸腿再收回](views/extend.webp) · [成衣落座](views/seated-load.jpg) · [坐稳](views/seated-settled.jpg) · [伸腿](views/seated-extend.jpg) |

**圈图里的斜痕。** 对照本地腿部照片与 28、29 视频，外侧应当有宽弧，深折痕集中在膝窝。单腿和两腿都能复现斜线。关闭膝部角度样本会打开膝窝。只改股骨扭转或加强膝侧支撑仍有斜线。对比绑定坐标、单项形态、受力后线框和几何法线，发现半角骨接管膝侧时，股骨权重也会趋近于零。旧受力算法把这些点算到座面附近，一处右膝顶点的 Seated 额外纵向位移达 14.4 mm。单独移除这部分错误位移即可消除对角折线。

**网格和受力。** 站立基形按股骨长度定位内外侧肌腹、股直肌、腿后侧腱束与髌骨。屈膝时股骨与胫骨共用弯曲轴，在关节半角空间分别拟合前弧、侧髁与膝窝。在 90°、135° 样本中只约束局部高曲率，不改变拓扑，保留后方挤压。将形变量逆蒙皮写入形态键。沿绑定时的股骨轴隔离座面受力，膝和小腿不再重复压缩。离线审计在膝轴上下 65 mm 的局部采样，D185 每侧 405 点、D180 每侧 418 点，Seated 额外位移均为 0。该数值只说明承重通道隔离成功，实际膝部仍在变形。

**骨盆与承托。** 髋部先下降，触座后再后滚，双膝逐渐展开。按实际衣片取最低支撑点，双脚重新固定后再用两次高度估计承重响应，避免裤片和骨盆位移不等导致悬空。伸腿时髋先抬起，让鞋底越过竖直方向。用同侧短裤下方的腿面或长裤三角形重新求搭腿手的高度和角度。掌根移动后重求臂链。复用上一帧相同支撑姿态和手形的结果。

**数值复核。** [坐姿数据](seating.json)覆盖 C/D、两种身高、白模短裤和成衣共 56 组。落座与伸腿各 6 秒，脚和凳面每 0.1 秒检查，手指每秒抽查。离开凳面范围记为 null。负值表示压入，手部为同侧皮肤或衣料上方的竖直间隙。D 的五种静态坐姿约压入凳面 0.25–0.47 mm，所有采样最深脚底压入 0.08 mm。185 cm 取机左手最近点从 38.86 降至 0.52 mm。伸腿时手部采样最低 −0.09 mm。180 cm 成衣取机最近指端距腿 0.85 mm，掌部最近点约 4.6 mm，掌面没有完全贴合。侧面放大看，成衣后髋处的明线仍有回折，裤管屈膝褶皱偏硬。没有进行逐三角形连续碰撞或软垫仿真。

沿左股骨由髋向膝取截面，比较 185 cm 短裤白模取机的前缘与横宽，单位为毫米。前缘是相对骨轴的高度。短裤覆盖处包含裤片，395 mm 以后切面可能同时切到小腿，不能把数据中的下缘直接解释为大腿厚度。

| 距髋 | 前缘 C → D | 横宽 C → D |
|---|---|---|
| 170 | 103 → 95 | 156 → 168 |
| 235 | 104 → 95 | 154 → 166 |
| 295 | 91 → 92 | 139 → 150 |
| 345 | 79 → 87 | 127 → 132 |
| 395 | 70 → 78 | 114 → 111 |
| 435 | 70 → 72 | 118 → 108 |

## 定位与处理

**拓扑与边界。** Blender 的 Skin 是一张连通皮肤。Biceps 和 Arms 按材质拆分。两种身高 D 的 176 个共同位置，基础法线、骨索引、权重以及所有形态的位置与法线增量在审计精度内一致。A、C 的同一边界也未检出开缝。原 compact 只看位移，会漏掉诸如 Arms / Raise120 约 0.000032 的纯法线变化。它不能解释两处强折线。D 对位置和法线分别检查。见 [GLB 边界](seams.json) 与 [Blender 重读统计](audit.json)。

**局部重布线。** 旧肘弯内外圈间距接近，深屈曲时内侧挤成窄带。用 BMesh 将每肘 29 道、每道 80 点的规则环线重排为 25 道斜向环线。内侧靠近折痕，外侧保留展平距离。沿纵向边插值全部形态和每个 UV 岛的角点。另只溶解后脑和躯干平坦、无缝、同材质区域的点。185 cm 的 Skin 从 66,761 减至 65,768 点，180 cm 为 65,602 点。185 cm 距骨头起点 98 mm 内，肘部 2,641 → 2,309 点，边长中位数 4.19 → 4.42 mm。腕部 3,945 点，膝部从 473 点变为 468 点，后者源于基形移动后统计球边缘跨界。膝周边长中位数约 10.77 mm，不继续减面。浏览器线框为导出三角形，源文件可检查实际四边形。

**权重、轴向扭转及法线。** 旧解让上臂与前臂分别从向下的方向旋转，扭转进入近肘的过窄区域。C 取机时又叠加固定方向的肘部补偿。D 按实际弯曲平面传递上臂坐标系，靠近伸直时淡出平面影响。取末段相对扭转，在前臂、Roll1、Roll2 分别累积分配 9%、34%、67%，末段和手掌保留求解目标。重绘半角骨及 Roll 权重，皮肤与衣片同带处理。每种身高将 2,487 个超过四影响的点收敛至最大四权重并归一。弯曲后从连通皮肤求法线，逆蒙皮后写回导出形态。原始 .blend 中的视口光照与最终 GLB 的姿态法线仍有差别。

**形态。** C 看表同时激活 Elbow90、Check、Reach、Seated 和 Radial。逐项关闭后可区分内弯凹口与过量填出的第二道隆起。D 去掉皮肤专用 Check、Flex、Radial，约束 Reach 的远端影响。按肘窝和肘尖的不同切线重建 90°、135° 曲面，加入随旋转方向、屈肘和腕摆变化的 Spin。重塑三角肌下缘、肩胛下角、前臂斜向肌腹与尺侧缘，保持原体型。单侧外展沿胸骨中线分离 Raise 样本，复合旋转时限制高举样本的贡献。衬衣和明线用邻近皮肤位移场重建 Bend 与 Deep，保留布料余量。膝前支撑和后侧挤压分开，去掉皮肤 Seated 的重复屈膝，坐骨下侧软组织向外让位。坐垫与地面由实际蒙皮点校正，腿链重新求解。

**动作。** 以绝对时间分离头颈、胸腔、肩胛锁骨、主手和支撑手的准备、举起、停留、撤回。保持原物件接触与固定骨长，重新解算肘平面。看表分站坐，回程指节分时放松。翻页跟随纸张，保留掌向和左右手支撑。收机借用 0.126 秒的停留。触屏以同一个点击时刻为中心，按站坐姿势扩展接近和撤回。原动作在按下时准确，途中却会穿过面板。改用手机局部坐标判断指腹到边缘和目标的距离，沿屏幕法线提前避让，接触时逐渐归零，腕点变化后重解臂链。无须在游戏控制器中增加分支。

## 复核与局限

- [Blender 离线采样](blender.json)与 [Three.js 重读](metrics.json)使用同一 90° 测试。在 D185 的 174 点与 D180 的 174 点中全部匹配，最大位置差分别约为 0.000603、0.000404 mm。这验证采样点的导出一致性。指标没有涵盖每个三角形、所有姿态和最终光照。
- [连续扫描](motion.json)按约 30 Hz 含端点采样，185 cm 共 35 组、4,783 个时刻，每个时刻同步检查 A/C/D。左右独立、定角翻掌、固定掌位、举臂、屈肘、坐姿、持竿和生活动作均覆盖。D 最大长骨误差 0.00022 mm，固定手掌换肘平面漂移 0.00001 mm，对侧三个关节位移在记录精度内为零。站立收机 1.8 s 后右掌根最大步长从 78.99 降至 54.08 mm。坐姿触屏关节最大步长从 90.71 降至 72.78 mm，最大旋转步长从 23.27° 降至 20.13°，仍是速度最快的测试之一。
- [接触复核](contacts.json)逐一核对两种身高的 D 成衣。点击时指腹到屏幕目标最大偏差 0.00012 mm，覆盖面板范围的食指末节主权重点最近约 0.27 mm，符合原控制器预留值。翻页过程中双手、看表的左手及持机持竿的右手，掌根与原解最大偏差 0.00006 mm。未逐三角形验证每根手指、纸边和布料碰撞。持竿本身是稳定握姿，另测了持竿看表全过程。
- 取机的宽亮带与看表的双环减弱。斜光下右肘仍有窄亮痕，135°–145° 内侧压缩偏紧。极限外展兼轴转时肩窝还有浅凹，袖口净空及双手搭膝在特定视角仍需细修。下一轮优先增加高屈曲带旋转的局部姿态样本和衣物间隙检查。保留 C 做对照，暂不迁入游戏。

## 性能

同机独立 Chromium，ANGLE D3D11，960 × 540，DPR 1，抗锯齿，185 cm，左侧放松坐姿，单角色画面。每个配置预热 4 次，再计 18 个有效 GPU 查询，使用 EXT_disjoint_timer_query_webgl2。CPU 为角色采样及姿态更新的 10 组批次中位数，每组 10 次，未含绘制、装配或同步回读。耗时表单位为毫秒，其中斜杠前后依次是白模与成衣。查看 [Iris Xe](metrics.json) 和 [MX330](metrics-high.json) 的原始记录可复核设备名、样本数及 p95。

| 方案 | 全资源顶点 / 三角面 | 骨 / 运行时键名 | GLB MiB | 形态数组 MiB | 实绘三角面 | 绘制次数 |
|---|---|---|---|---|---|---|
| A | 149,689 / 293,292 | 74 / 13 | 19.27 | 25.79 | 153,596 / 222,258 | 31 / 40 |
| C | 149,689 / 293,292 | 74 / 21 | 21.13 | 20.63 | 153,596 / 222,258 | 31 / 40 |
| D | 148,696 / 291,306 | 74 / 24 | 21.49 | 28.13 | 151,610 / 222,094 | 31 / 40 |

| 方案 | Iris Xe 下 CPU | Iris Xe GPU | MX330 下 CPU | MX330 GPU |
|---|---|---|---|---|
| A | 0.41 / 0.38 | 2.98 / 3.09 | 0.35 / 0.21 | 1.45 / 1.66 |
| C | 0.68 / 0.50 | 3.86 / 3.98 | 0.67 / 0.58 | 1.96 / 2.06 |
| D | 3.01 / 2.72 | 1.69 / 2.26 | 2.49 / 2.18 | 0.89 / 1.24 |

实绘包含场地、凳子和腕表。GLB 全资源包含互斥的可见分区，形态数组为 CPU 类型化数组的逻辑字节数。D180 全资源 148,530 顶点、290,974 三角面、22,488,820 字节。动作协调另按 12 组、每组 6 次计入动作采样、骨架同步和姿态求解。D 成衣的坐姿看表、站立取机、翻页在 Xe 下分别约 2.08、0.78、1.57 ms，在 MX330 下约 1.18、0.45、1.03 ms。

A 与 C 的面数和调用相同。C 白模在 Xe 上形态权重清零后从 3.86 降至 1.16 ms，移除形态输入后为 1.00 ms。主要成本集中在活动形态的顶点读取。D 用位置与法线的有效位掩码逐顶点跳过空通道，相同网格上从 4.14 降至 1.69 ms，MX330 从 2.13 降至 0.89 ms。该白模机位开启与关闭掩码的 RGBA 读回在 Xe 上完全相同，MX330 有 1 个通道值相差 1 级。该测试没有覆盖所有姿态。掩码使用单精度精确整数，单网格最多 24 个有效通道，依赖当前 Three.js 着色器片段。

D 在放松坐姿需要求两只手和腿面的接触，且要复核骨盆下降后裤片的高度。它的 CPU 成本明显高于 C。使用了最近一次支撑状态缓存，动作循环中骨骼仍会变化。后续应先按蒙皮影响范围缩小支撑三角形集合，分离稳定接触和移动时的精算，再决定是否采用更粗的碰撞代理。GPU 收益不能抵消所有 CPU 成本。

同一机位单独复测 Xe，结果保存在 [metrics.json](metrics.json) 的 repeat 字段。首轮 A 白模、D 成衣的第 95 百分位分别为 73.42 和 149.20 ms。每组 18 个有效样本，按当前取整方式这个分位恰好落在最大值。复测分别为 16.12 和 2.12 ms，D 成衣 GPU 中位数 2.07 ms，CPU 中位数 2.93 ms。长帧并非稳定复现。保留首轮读数，不能据此诊断散热、积灰或硬件故障。

短测受机器调频和背景负载影响，重复轮次可有明显波动。此处没有读取独占显存、温度或长时热稳定性。切换后清空人物，角色缓存用户为空，渲染器统计剩 1 个几何体及 1 张纹理。D 的形态数组比 C 多约 7.50 MiB。面向 2 GB MX330 建议先按可见分区及活动姿态减少常驻形态纹理，控制同时实例数，再考虑远景躯干减面。保留第一人称手指、肘及膝。以上为实验室成绩，不能直接换算成游戏帧率。

## 正式场景回归

未把 D 载入正式场景。[本机回归数据](../../.cache/deform-game/metrics.json)单独保留。开发服务中另跑仓库原有小屋脚本，昼夜、门窗、桌面、背面、入口、水族箱等 12 张截图均已审阅。37 个开合位置、输入、切换质量及移动尺寸通过。Iris Xe 窗前 4 秒完成帧率约 16.0 FPS（1440 × 810，185 次绘制，828,310 三角面）和 28.2 FPS（960 × 540，184 次绘制，769,789 三角面），纹理各 49。页面错误 0，原场景着色器有一组 X4122 精度与 X4008 除零编译警告，未改动该着色器。此组数字与实验室单角色测量分开看。

## 复现

项目根目录启动开发服务，保持开发端口与传入网址一致。浏览器检查需 Python、NumPy、Pillow、Playwright Chromium 和 Windows 微软雅黑。运行时只需 Three.js 与已有资源。

~~~powershell
pnpm exec vite --host 127.0.0.1 --port 5184
~~~

在第二个终端执行。已有 D 可直接跳过构建。重建会覆盖 D 两种身高的 .blend、.glb 和离线记录，手工编辑请先另存。建模使用 Blender 5.2.6 自带 Python，不依赖 MCP 或额外插件。

~~~powershell
$lab = 'experiments/character-deformation'
$blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
& $blender -b --factory-startup -t 2 --python-exit-code 1 -P "$lab/build.py"
& $blender -b --factory-startup -t 2 --python-exit-code 1 -P "$lab/audit.py"
python -B "$lab/seams.py"
$site = 'http://127.0.0.1:5184'
python -B -u "$lab/verify.py" $site all
python -B -u "$lab/verify.py" $site metrics high
python -B -u "$lab/verify.py" $site metrics repeat
python -B -u "$lab/verify.py" $site tea
pnpm typecheck
pnpm exec tsc -p $lab
pnpm build --outDir .cache/deform-dist
pnpm verify --url "$site/" --out .cache/deform-game
~~~

all 可替换为 metrics、capture、fit、sweep、contacts、seating、films 分段运行。tea 单独复用仓库原有场景脚本。views 随 .gitignore 保留在本机，浏览器实拍按固定名称覆盖。八组 before-after、knee-fix 是中间模型清理前留下的同机位对照。Blender 视口图由 MCP 实拍，以上历史对照和视口图不会被脚本覆盖。旧 B 的两份源文件及两份 GLB 已移除，生成器只派生 D。历史 B 和 C 的制作过程可查基线 a50f480。
