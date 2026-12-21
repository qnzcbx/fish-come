# 鱼来 G1.1　Head-B 无发精修、独立短发和材质

这是本机美术候选。G1、Head-A、Head-B 分开保留，尚未得到最终美术认可。所有参考图均显示在独立的格子里，不参与角色贴图或三维渲染。

[打开带发三栏](http://127.0.0.1:5184/experiments/character-deformation/gr/) · [40b 无发](http://127.0.0.1:5184/experiments/character-deformation/gr/#bare) · [A / B 并排](http://127.0.0.1:5184/experiments/character-deformation/gr/#ab) · [宽度试验](http://127.0.0.1:5184/experiments/character-deformation/gr/#width) · [双眼](http://127.0.0.1:5184/experiments/character-deformation/gr/#eyes) · [单眼微距](http://127.0.0.1:5184/experiments/character-deformation/gr/#micro)

| 建议审阅次序 | 直接查看 |
| --- | --- |
| 无发母版 | [40b、Head-A、Head-B 同机位](views/gr/head-front.jpg) · [眉眼](views/gr/head-eyes.jpg) · [斜侧与侧面](views/gr/head-side.jpg) · [无发六视图](views/gr/bare.jpg) |
| 眼睑 | [四档近景](views/gr/width-eyes.jpg) · [完整正脸](views/gr/width-faces.jpg) · [45°](views/gr/width-side.jpg) · [外眦白模](views/gr/width-white.jpg) · [第二轮](views/gr/shape-trial.jpg) |
| 微距 | [单眼原图](views/gr/macro-b.jpg) · [柔光、白模和侧光](views/gr/macro.jpg) · [眼睑六态](views/gr/eye-lids.jpg) · [两种渲染器的睁闭眼](views/gr/paired.jpg) |
| 双渲染 | [无发正面](views/gr/portrait.jpg) · [带发正面](views/gr/final.jpg) · [带发动态关键帧](views/gr/render-hair.jpg) · [鼻唇、耳廓](views/gr/structure.jpg) |
| 发型和表情 | [40a 六视图](views/gr/look.jpg) · [40d 六视图](views/gr/hair-structure.jpg) · [发束与引导线](views/gr/hair-macro.jpg) · [40c 无发](views/gr/expression.jpg) · [40c 带发](views/gr/express-hair.jpg) |
| 光照和运动 | [无发侧光](views/gr/lighting.jpg) · [带发八种光照](views/gr/light-hair.jpg) · [无发连续表情](views/gr/bare-motion.mp4) · [带发连续表情](views/gr/hair-motion.mp4) · [360°](views/gr/turntable.mp4) |
| 身体回归 | [头颈和全身](views/gr/body-scale.jpg) · [原有姿态和转头](views/gr/poses.jpg) · [看表](views/gr/move-watch.jpg) · [喝茶](views/gr/move-cup.jpg) · [持竿](views/gr/move-rod.jpg) · [伏案](views/gr/move-desk.jpg) |

## 可恢复的工程

- [G1 原母版](views/g1/G1-185-Fit.blend) 及 [Humanoit 原生参数](views/g1/G1-185-Fit.humanoit)、[官方绑定](views/g1/G1-185-Official.glb) 均保留。原生文件表达基础人体和参数。后续模型里的分层角膜、局部雕形、眉睫、发片和着色不在原生文件里。
- 先归档 [G1.1-Head-A.blend](views/G1.1-Head-A/G1.1-Head-A.blend)，再改工作区。归档保留上游、生成代码、观察数据、形态键、绑定、材质与截图。[文件清单](views/G1.1-Head-A/manifest.json) 对 115 个文件逐项校验。[归档页](http://127.0.0.1:5184/experiments/character-deformation/views/G1.1-Head-A/gr/) 使用自己的模型目录。路径改为指向快照，仍由本机 Vite 提供 Three.js 和私人参考图。独立重开并渲染第 10 帧，[复现核对](views/gr/archive-check.json) 中网页平均 RGB 绝对差为 0，Cycles 约为 0.00042，满量程 255。
- [无发 Head-B](views/gr/G1.1-Head-B.blend) 和 [带发 Head-B](views/gr/G1.1-185.blend) 是两个完整可编辑工程。第 10 帧按 F12 查看摄影棚材质。工作台线框角膜只用于定位。0–9 是 G1 检查姿态，10–18 是九个表情，24–384 是 15 秒测试。不要将离散姿态之间的插值作为连续动作使用。
- [先前记录](GR.md) 中的原生眼睑试验、最初的下睑折点和历史工程归 Head-A。新一轮沿用已保存的 Humanoit 参数和用户导出的 A 姿全权重文件，未代签任何协议。

## 怎样判断眼型

原 G1 的上睑位置偏高，旧观察页还有向上转眼的补偿和固定反光。下睑、眉峰和眼角阴影让目光显得更紧。上轮已经去掉额外上转，校准眉弓、眼窝和眼球位置，修过虹膜外侧的折点。Head-A 仍有眼裂偏短、睑褶近似等宽、内眦边界发硬、角膜和虹膜混成一层的问题。下面的数字用来解释图上的差异。

[40a、40b 和 A 的归一化局部](views/gr/normalized.jpg) 取正面平视，优先对齐瞳心，以眼线处脸宽复核。生成图没有真实相机和眼球参数。参考列在原图正面格等比放大四倍后手工估读，单位为该裁切图的像素，眼角和睫毛附近有数像素至十余像素的不确定性。放大不增加原图信息。模型列单位为毫米，镜头为平行投影，瞳心轻微会聚，以左右球心距离 66.9 归一化。

| 项目 | 40a 约 | 40b 约 | Head-A | Head-B |
| --- | ---: | ---: | ---: | ---: |
| 瞳距或球心距 | 570 | 570 | 66.90 | 66.90 |
| 眼线处脸宽，排除耳朵 | 1,210–1,250 | 1,210–1,250 | 143.26 | 143.28 |
| 单侧眼裂宽，含内眦软组织 | 274 | 282 | 30.12 | 32.27 |
| 眼裂宽 / 瞳距 | 48% | 49% | 45.0% | 48.2% |
| 最大高度 | 82 | 84 | 9.45 | 9.01 |
| 宽高比 | 3.34 | 3.36 | 3.19 | 3.58 |
| 两内眦间距 | 310 | 298 | 36.14 | 35.03 |
| 外眦离中线 | 429 | 431 | 48.19 | 49.78 |
| 外眦相对内眦上移 | 22 | 28 | 3.36 | 1.78 |
| 虹膜、瞳孔直径 | 108、42 | 108、42 | 12.37、4.90 | 12.37、4.90 |
| 虹膜中央垂直可见比例 | 约七成 | 约七成至四分之三 | 75.9% | 72.8% |
| 上睑盖住虹膜的高度 | 约 28 | 约 29 | 2.76 | 3.09 |
| 中心线上、下露白 | 上无，下很窄 | 上无，下约 0–4 | 0、0 | 0、0 |
| 眉下缘到上睑中央 | 约 89 | 约 92 | 9.20 | 9.52 |
| 中央上睑至褶皱 | 约 17 | 约 18 | 3.20 | 2.68 |

参考的内眦褶宽约 7–8，至中央约 17–18，外段可见约 23–27，随后淡出。40a 有刘海遮挡眉梢。40b 下睑在瞳孔附近平缓下沉，内段折回泪阜，外段略抬高。模型下睑在距中线 26、30、34、38、42 mm 的高度，减去 1700 mm 后，A 为 28.24、27.28、26.97、27.53、29.25，B 为 28.08、27.25、27.03、27.27、28.12。B 的外段下降，卧蚕最高处和睑缘分开。褶宽由中央睑褶点与可见上缘求差，宽度取内外软组织的同一对顶点。眼裂高度由 [切片](gr/section.py) 估计眼球前方皮肤的遮挡，未计睫毛。视角、深色根部和眼角黏膜会改变观感。[原始测量](views/gr/comparison.json)

## 控制变量与取舍

| 第一轮 | 总宽 mm | 最大高度 mm | 观察 |
| --- | ---: | ---: | --- |
| A 原宽 | 30.119 | 9.445 | 眼尾偏紧，留作基准 |
| B 加宽 5% | 31.625 | 9.445 | 眼尾展开，眼角体积较完整 |
| C 加宽 8% | 32.529 | 9.444 | 宽度更接近参考，侧向软组织开始变明显 |
| D 加宽 10% | 33.131 | 9.444 | 外端灰暗三角区增大，眼白没有等比例增加 |

第一轮把增量约 21% 分给内侧、79% 分给外侧，靠近中央衰减到零，外眦随眶壁后收。眼球半径 13.32 mm，虹膜、瞳孔、眼心、平视、相机、灯光和材质不变。切换时使用同一份归档模型与独立位移，保持睫毛跟随。眼角本来就在眼球投影外，继续拉长会放大黏膜和暗部。[四档测量](views/gr/trials.json)

第二轮从 +5% 出发，分别改变高度、下睑曲率、上睑遮盖和眦倾角。单纯增高会重新显得惊讶，加大遮盖容易困倦，降低外眦能缓和上挑。最终宽度权重先取 +6.7%，再加入内眦包裹，测得总宽增加 7.14%。它比 40b 的估计值更扁长，仍要结合双眼、侧面及动态看。网页中试验 A–D 与存档 Head-A、成品候选 Head-B 是两套标记。

## 实际阅读与制作

- [Disney 的动态眼睑研究](https://studios.disneyresearch.com/2015/07/27/detailed-spatio-temporal-reconstruction-of-eyelids/) 与[正文](https://la.disneyresearch.com/wp-content/uploads/Detailed-Spatio-Temporal-Reconstruction-of-Eyelids-Paper.pdf)关注皮肤翻卷、遮挡和褶皱展开。这里保留原网格，在半闭点加入弧线补偿，按闭合量逐步松开上睑褶和阴影，睫毛根随动。下睑体积向脸颊过渡，平视时的隆起不会原样挤到闭眼接触面。
- [Disney 的眼球分区采集](https://studios.disneyresearch.com/2014/11/19/high-quality-capture-of-eyes/) 与[正文](https://la.disneyresearch.com/wp-content/uploads/High-Quality-Capture-of-Eyes-Pub-Paper.pdf)将不同光学表面分开研究。这里把半透明反光层单列到眼球子物体，在其后放入带径向起伏、外环和色差的深棕色虹膜。独立遮挡眼球高光和巩膜，外眦、内眦和水线有不同色温、粗糙度。未模拟完整折射和泪液流动。
- [Detailed Eye Region Capture and Animation](https://onlinelibrary.wiley.com/doi/10.1111/cgf.14642) 的[开放论文](https://diglib.eg.org/bitstreams/c4aa41cd-140d-4b70-a002-b852f3646735/download)将开合程度和视线联合考虑。这里将上下视跟随乘以剩余开度，完全闭合时回归同一接触形态。[Blender Studio 眼部章节](https://studio.blender.org/training/facial-rigging/chapter/eyes/)、[局部控制](https://studio.blender.org/training/facial-rigging/eyelids-local-controls/)和[眼睑跟随](https://studio.blender.org/training/facial-rigging/eyelids-follow/)只使用公开课程说明。沿内眦、睑板和外眦分区调节跟随，保留网页独立开关。没有复刻科研采集流程或使用课程资产。
- [眼睑结构与内眦褶](https://www.researchgate.net/publication/281469924_The_Asian_Eyelid_Relevant_Anatomy)用于区分逐渐隐入内眦和外段较宽的褶皱。以 40b 的实际形状做选择，不将一种形态当作人群定式。[睑缘厚度研究](https://link.springer.com/article/10.1007/s00417-023-05990-w)、[Quad Draw 拓扑示例](https://www.cs22.space/quad-draw)和[数字人泪线材质](https://manual.reallusion.com/character-creator-4/content/enu/4.0/15_digital_human_shader/eyes/Digital-Human-Tearline-Shader.htm)分别帮助区分睑板厚度、内层面环和反光带。保留睑内原有面环，不额外描一条黑线。
- [Blender 发束聚拢](https://docs.blender.org/manual/en/4.0/modeling/geometry_nodes/hair/guides/clump_hair_curves.html)和 [Three.js 材质接口](https://threejs.org/docs/pages/Material.html)用于检查导线周围的聚散、深度和透明边缘设置。所有纹理、朝向和发片均在本地重新生成。

## 真实渲染观察

上睑早期方案在外侧留下水平折线，压低得太多后又出现波浪。最后在较宽范围沿弧线下降，把睫毛根部和褶皱最深处错开。中途检测到闭眼时上、下睑碰撞，调整上睑最后几帧的间隙，并让下缘额外位移在闭合时退出。保持角膜外形，虹膜向后凹，主灯驱动高光。眉毛按眉弓三角面重心坐标附着，毛干由靠内上扬逐渐改为外梳，眉尾减密。缩短部分睫毛、减弱尖端重量。极近景仍可察觉细带和少量台阶。

鼻根、鼻尖两侧和鼻翼边缘只作局部起伏。人中第一轮亮成两条线，减小柱状起伏和反光后复查。唇峰稍高，下唇有轻微体积，嘴角收住，颏侧和颊部连接更圆，耳轮与耳垂做小范围宽度和血色变化。保留原先对照侧脸得到的鼻梁和颏点。[轮廓数据](views/gr/profile.json) 中四列是 40b 左侧、右侧、G1、Head-B，单位为相对角膜前缘的头高百分比。鼻尖为 14.56、14.08、13.97、14.75，侧面仍略高于参考。不能根据这一个数判定侧脸相同。

正面统一正交投影和 323 mm 方形取景，中心高 1717 mm，避免用焦距掩盖脸型。相同姿态、形态增量和线性色层，按 sRGB 显示，网页无额外电影曲线，Cycles 为 Standard、曝光 0、伽马 1。网页用半球光与四盏方向光，Cycles 用环境填充和面积灯。正面主灯方向分别约为 (−0.37, 2.07, 5) 与换轴后的 (−0.095, 0.558, 1.37)，后者灯盘直径 0.395 m。鼻尖和眉心高光在第一轮偏亮，随后降低灯功率、调整环境光和高光。网站采用局部色层、原法线细节、分区粗糙度和柔和漫反射，Cycles 额外计算散射、反射和接触阴影。皮肤沿颈侧连续混合。眼周角法线随变形重算，Blender 的 UV 切线已检查，发卡另存切线和手性。

同机位 804 px 实渲抽样，[对照数据](views/gr/comparison.json) 的顺序为 Cycles、Three.js。脸颊平均 RGB 约 (225,175,159) 与 (218,170,155)，额头约 (239,198,179) 与 (224,187,168)，颈部约 (170,131,115) 与 (190,151,135)。两种渲染仍能看出差别，尤其额面亮度、鼻下和颈根自阴影。白模用于观察体积，去掉透明反射层会直接看见虹膜浮雕，不能依此判断最终眼神。

## 短发层次与来源

1. [Humanoit 原生研究发型](views/g1/G1-185-Groom.humanoit) 和既有 [G1 导线](views/g1/guides.json) 分开保留。G1 对照栏与“旧版”开关仍会加载原先的本机派生预览。它们只限本机研究，导出格式变化不改变上游限制。
2. 本次按 40a 和 40d 手定主路径，用 [hair.mjs](gr/hair.mjs) 独立构建头皮覆盖、发根、顶层、旋向、侧扫、刘海、鬓角、后枕和飞翘。构建器不读取 G1 导线。共 360 条引导线，2,002 张静态发片，含底层 108,391 个顶点、137,412 个三角面。每束用 11、17 或 22 段，横向三列，宽度、偏移、发尾长度和曲率错开。软化耳周收口，压回原先悬空的后枕束，偏分处加交叉发束。头骨不随发型缩放。顶视发现覆盖层小孔，改为三角扇封顶，按真实头皮投射覆盖层。初始控制点有 33 个在皮外，沿原发流或头皮射线定位起点，目标埋入约 1.5 mm，再逐渐展开卡片。
3. [纤维图集](views/gr/fibers.png) 用自绘 16 列程序纹理。网页采用墨黑色变化、各向异性和沿主发流的方向高光、深度写入、透明裁剪及多重采样覆盖。在实色背景上恢复画布不透明度，避免浏览器再与网页底色混合。Cycles 将同一张图打包入工程，使用独立的透明度和粗糙度节点。逆光下的轮廓碎发仍比参考粗，侧光下可见卡片分组。没有动力学和远景 LOD。
4. 在带发工程中取消隐藏 GR.Guides，编辑多段线后退出编辑模式。运行 [export_guides.py](gr/export_guides.py) 生成同目录 guide-edited.json。原始 [guide.json](views/gr/guide.json) 按根、腹、梢保存控制点，单位毫米，以眼线为高程零点。运行 `node gr/hair.mjs --from-guides` 让编辑结果生成新发片，再复建带发工程。只修改控制点时保持样条数不变。曲线与发片是分步烘焙关系。装备数据来自原人体，独立设计的发束不会自动让整个人物获得商用授权。未使用 SAFE-Hair。

## 绑定、动态和接触

原人体保留 54,412 个顶点、1 个 UV 层、1,185 根骨骼，其中 843 根以 FACIAL 命名。最多 15 组顶点权重，原 51 个非空表情保留，人体增加 9 个相对键，总数连 Basis 为 69。牙齿另有一个适配键。新眼球有自己的旋转中心和动画通道，眉睫从人体形态读权重。原生眼球和眉睫在工程里隐藏保留。网页用人体采样和局部形态驱动，不显示口内独立齿列。唇齿检查在 Blender 内进行。

- [眼睑检查](views/gr/lid-check.json) 在双侧局部排除共享顶点的面片，九个静态预设和 361 个连续采样最终有 184 组不同权重，未检出眼睑自身交叉。连续演示依次包含约 0.7 秒眨眼、左右和上下视、4–6 秒阅读、约 6.5 秒抬眼、9 秒浅笑、11 秒转头和放松。网页另外提供自然眨眼循环、手动闭合和水平垂直视线。转头方向以 40c 远望格为准。
- [Blender 回读](views/gr/GR-audit.json) 有眼球和眼窝内壁的交叠。近景看睑缘接触与眼白遮挡，没有发现明显的闭眼漏白。这一检查不证明整个眼球曲面和皮肤之间处处留有物理间隙。手动滑块的任意组合未穷举。
- [唇齿复核](views/gr/follow.json) 把发生交叠的嘴部面片中心沿正面射线与最外层唇面比较。平视和阅读时牙齿相关面片的深度中位数约 15.9 mm，微笑约 13.5 mm，四个抽查帧均未进入最外侧 0.5 mm。闭唇自身交叠有一部分仍靠近表面，微笑时也存在。静息截图没看到露齿，不能据此通过张口或说话验收。
- 抽查 25 个姿态帧中头骨逆矩阵与发片世界矩阵的乘积，相对第 10 帧的矩阵元素最大绝对差约 2.4×10⁻⁷。身体 1570 mm 以下的新增局部形态增量为零。另在独立后台对该骨架做看表、喝茶、持竿和坐姿阅读的头颈回归。道具是临时占位几何，发型和视线可复核，手指抓握、水面、书页接触和桌椅受力不在此次回归结论中。测试不写回母版，见 [regression.py](gr/regression.py)。

## 单角色绘制与开销

| 实测或几何统计 | G1 对照 | Head-B |
| --- | ---: | ---: |
| 中性头颈皮面顶点 / 三角面 | 22,443 / 44,804 | 22,469 / 44,858 |
| 眼部及眉睫顶点 / 三角面 | 28,516 / 26,688 | 51,524 / 71,600 |
| 发片数 | 896 | 2,002 |
| 发型顶点 / 三角面，含头皮 | 45,976 / 58,583 | 108,391 / 137,412 |
| 无发 / 带发提交的三角面 | 171,754 / 230,337 | 193,050 / 330,462 |
| 无发 / 带发绘制次数 | 8 / 9 | 8 / 9 |
| 无发 / 带发可见材质 | 6 / 7 | 8 / 9 |
| 无发 / 带发纹理估算 MiB | 134 / 136.67 | 128 / 138.67 |
| 人体局部形态位移字节 | 1,925,700 | 2,475,900 |
| 独立眉睫形态位移字节 | 2,265,984 | 2,801,520 |

头颈皮面在站姿按 1595 mm 以上的顶点和三个顶点都在范围内的三角面计数。跨界点因修形而改变，原人体拓扑没增加。实际绘制仍提交完整身体。两边均使用三张 4096×2048 贴图，G1 另有两张 768×768 贴图，发片分别为 1024×512 和 2048×1024。纹理按每像素四字节外加约三分之一 mipmap 估算，只计算每栏可见材质中直接引用的独立纹理，未计显存驻留、渲染缓存和整个实验室的多模型预加载。位移按 22,925 个点、三通道 32 位数组，G1 七项、B 九项计算。对照数据另有试验增量，不能将表内数字当作整页总内存。

两块显卡都在本机实测。Chromium 经 ANGLE D3D11 报告设备名。单角色 768×768、同一机位与参考柔光，每组预热 5 帧、采样 24 帧取中位数。每格为 **CPU 更新 ms / GPU 绘制 ms**。CPU 用浏览器计时，0 表示低于计时分辨率。GPU 使用 EXT_disjoint_timer_query_webgl2，排除无效查询和未回读结果。每三次提交等待回读，最终各组均有 24 个有效样本。播放采样覆盖阅读和抬眼。两项都不含截图，不能相加直接推算游戏帧率。

| 显卡和机位 | G1 静态 | B 静态 | G1 播放 | B 播放 |
| --- | ---: | ---: | ---: | ---: |
| MX330 无发头部 | 0 / 1.29 | 0 / 2.07 | 6.2 / 2.03 | 7.0 / 3.12 |
| MX330 无发半身 | 0 / 1.20 | 0 / 1.91 | 5.4 / 1.94 | 6.4 / 2.96 |
| MX330 带发头部 | 0 / 4.14 | 0.1 / 7.74 | 5.9 / 7.57 | 6.4 / 9.45 |
| MX330 带发半身 | 0 / 3.20 | 0 / 3.74 | 5.1 / 4.08 | 6.5 / 4.91 |
| Iris Xe 无发头部 | 0 / 2.61 | 0 / 2.41 | 5.8 / 3.33 | 8.1 / 2.31 |
| Iris Xe 无发半身 | 0 / 2.71 | 0 / 2.11 | 5.7 / 3.58 | 6.6 / 2.54 |
| Iris Xe 带发头部 | 0 / 4.99 | 0.1 / 5.51 | 5.8 / 5.14 | 7.8 / 6.21 |
| Iris Xe 带发半身 | 0.1 / 3.74 | 0 / 4.10 | 9.1 / 4.22 | 6.6 / 3.69 |

[MX330 实测](views/gr/perf-high-performance.json) · [Iris Xe 实测](views/gr/perf-low-power.json) · [早期连续提交记录](views/gr/queue.json)。早期未限制在途帧数的测试中，MX330 带发近景播放曾读到 77.91 ms，部分组仅收到 11 个有效样本。该轮还没封顶补根。队列、设备负载和功耗状态均可能影响结果，无法分离原因。保留异常轮次，不把本次短测当成持续性能保证。网页把逐帧法线重算改为按相同面序直接在浮点数组累加，减少对象调用。后续优先减少远景发片叠层和不可见眉睫，再考虑将形态混合移交 GPU。

## 审美判断与下一步

40b 眼裂比例较 A 更接近了，眼角形状仍偏干净，尤其侧面眼尾、卧蚕转折和眉头疏密。40a 的唇峰、面中红润感和眉眼放松度比当前更明显。40c 的微笑和从书中抬眼仍可加强脸颊与眉间联动。40d 两侧的零散翘发、头顶不对称和后颈渐短层次更自然，当前发卡在极近景、斜逆光和自由转动时仍有硬梢和细碎闪动。下一轮先由用户判断无发眼神、鼻唇侧影和额头留白，再细化外眦、眉峰与鬓角。技术检查通过不等同于美术定稿。

## 清理与复现

清理前核对 Git 状态、旧文档、工作代码和归档 SHA-256。删除实验目录内 103 个临时构建输出、23 张已经逐文件确认与 Head-A 快照相同的重复图、20 张测试截图或转码检查帧以及 9 个 Python 缓存，共 155 个文件、58,999,049 字节，约 56.3 MiB。空的构建子目录同时移除。保留已交付的 GR-bare.blend 原路径、独立 Head-A、G1、F185、原生项目、私人参考和必要的输入。没有关闭或写入用户交互中的 Blender 窗口。

清理后重开 A、B 与带发版，检查工程的 69 个键、1,185 根骨骼、图像引用和 360 条引导线，校验 Head-A 的 115 个文件。网页遍历宽度按钮、单眼、视线、闭合、播放与暂停、参考、转台、材质和手机尺寸，控制台未报错。另以五个姿势比较 G1、A、B、+5%、+10% 网格的优化法线和 Three.js 原重算法线，逐元素最大差为 0。Python 语法、模块语法、观察页独立 Vite 构建、根目录与实验目录类型检查及项目构建均通过。正式游戏源码未改，未提交或推送。

仓库根目录运行 `pnpm dev --port 5184`。以下是已验证的生成顺序，在实验目录用 PowerShell 执行，环境包括 Blender 5.2、Python、NumPy、SciPy、Pillow、Playwright Chromium、Node、Three.js 和 FFmpeg。本机输入在 views/g1、views/G1.1-Head-A 和 tasks/assets/character。GR 的模型数据、环境遮挡和图片将重新生成，手工编辑过的工作工程先另存。

```powershell
$b = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
$env:PYTHONDONTWRITEBYTECODE = '1'
python -B gr/archive.py
node gr/save-motion.mjs
python -B gr/experiment.py
python -B gr/model.py
& $b -b --factory-startup --disable-autoexec --python-exit-code 1 -P gr/shade.py
python -B gr/model.py --shade
& $b -b --factory-startup --disable-autoexec --python-exit-code 1 -P gr/lid_audit.py -- --animation
& $b -b --factory-startup --disable-autoexec views/g1/G1-185-Fit.blend --python-exit-code 1 -P gr/build.py -- --bare
& $b -b --factory-startup --disable-autoexec views/gr/G1.1-Head-B.blend --python-exit-code 1 -P gr/inspect_scene.py
node gr/hair.mjs
python -B gr/test.py hair
& $b -b --factory-startup --disable-autoexec views/g1/G1-185-Fit.blend --python-exit-code 1 -P gr/build.py
& $b -b --factory-startup --disable-autoexec views/gr/G1.1-185.blend --python-exit-code 1 -P gr/inspect_scene.py
& $b -b --factory-startup --disable-autoexec views/gr/G1.1-185.blend --python-exit-code 1 -P gr/regression.py
python -B gr/test.py bare eyes look movie
python -B gr/review.py width second finish groom turn motion
python -B gr/proportions.py
python -B gr/ui_test.py
python -B gr/bench.py
```

归档重放可另外在后台打开 views/G1.1-Head-A/G1.1-Head-A.blend 运行 gr/verify_a.py，再用系统 Python 执行同一脚本比较图像。测试页需要 5184 端口，生产构建不打包私有研究数据。
