# 资料、授权与采用边界

人体和衣物均从仓库既有母版派生。Blender MCP 用于本机视口检查，构建只需 Blender 自带 Python。素材来源沿用[项目授权台账](../../THIRD_PARTY_ASSETS.md)、[R4 输入记录](../../docs/05-A-R4-assets.md)与[原件指纹](../../scripts/figure/sources.py)。参考素材 01–30 仅在本地观察，不作纹理，不随实验导出。

## 候选

本表把公开阅读、原理学习、自行实现、取得资产和正式分发分开判断。公开可看不代表取得文件或有权分发。无论上游许可如何，本轮没有把实验模型加入游戏。

|候选与出处|许可、实际访问与可用范围|选择|
|---|---|---|
|[MakeHuman 核心数据](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data)、[授权](https://static.makehumancommunity.org/about/license.html)、[绑定资料](https://static.makehumancommunity.org/mpfb/developer/rigging_and_posing.html)|项目已有基模、骨架和默认权重按 CC0 核心数据处理，可改造并商用。程序与社区另行上传的资产须分别判断。已在 Blender 打开历史候选与现役衍生母版。|保留其全身结构、手部细分和体型参数。历史裸网格不直接替换现有角色。|
|[MPFB](https://extensions.blender.org/add-ons/mpfb/) 与[青年男性宏目标](https://github.com/makehumancommunity/mpfb2/blob/232321450cb8f1090efb30dd70465c6749dc94d6/src/mpfb/data/targets/macrodetails/asian-male-young.target.gz)|项目使用已有 CC0 数据衍生物。GPL 插件代码未引入。扩展页所列 4.2 起的版本要求不足以确认 5.2.6 全功能兼容。实测范围为母版和 bpy 脚本。|已有体型可离线生成，无须为运行端安装插件。|
|Quaternius [Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html)、[作者发布页](https://quaternius.itch.io/universal-base-characters)、[下载版本](https://quaternius.itch.io/universal-base-characters/purchase)|作者标注 CC0，可商用。实际打开的是仓库现有的 SuperHero_Male 衍生 GLB，见[原许可](../../art/figure/QUATERNIUS-LICENSE.txt)及[镜像说明](https://github.com/programasweights/avatar/blob/main/ASSETS.md)。目录列有 Regular 男版。Standard 与含绑定源文件的 Source 分开提供。本机访问下载页连接关闭，未取得 Regular 文件或购买 Source。|SuperHero 适合观察低面数的肩臂分面，胸腰比例不合本项目。Regular 只列待测候选。|
|Blender Studio [写实人体基模](https://studio.blender.org/training/realistic-human-research/use-of-base-meshes/) 与 [Rain](https://studio.blender.org/characters/rain/v3/)|公开说明有署名要求，按 CC BY 条款保留作者、来源、许可及改动说明。基模作者 Julien Kaspar，Rain 署名 Blender Foundation / studio.blender.org。仅查阅公开介绍，网页直接访问受限，未取得工程。正式引入前应核对具体下载版本的随附许可。|前者更接近成年人体，适合研究肩胛环线。后者适合研究控制骨与变形骨分离，不能直接替换现役绑定。|
|[GDQuest Open 3D Mannequin](https://github.com/gdquest-demos/godot-3d-mannequin)|仓库列明源码 MIT、美术 CC BY 4.0，署名 GDQuest and contributors。只研究控制器和可替换角色的分工。|能用于跨角色设计参考。本轮没有复制代码或移植 Godot 工程。|
|[SMPL](https://smpl.is.tue.mpg.de/)|模型和工具要求注册并接受对应协议。仅研究公开的形状与姿态分离思路，未使用其网格、模型参数或训练数据。|未获得商用整合许可，排除正式分发。|

## 原 C 基线使用的技术原理

- 对照[肩部环线讨论](https://blender.stackexchange.com/questions/415/what-is-the-ideal-topology-for-a-shoulder-joint)和 [Blender Studio 绑定课程](https://studio.blender.org/blog/learn-to-rig-like-the-blender-studio/)，检查肩峰覆盖、胸腋襞延伸、肘尖外弧与内侧压缩带。沿肌肉走向保留连续边环，内外弯使用不同的辅助骨权重。这里的毫米尺寸来自当前骨架测量与试验。
- [Kavan 等人的双四元数蒙皮论文](https://users.cs.utah.edu/~ladislav/kavan07skinning/kavan07skinning.pdf)与 [Blender 骨架修改器](https://docs.blender.org/manual/en/4.3/modeling/modifiers/deform/armature.html)解释体积保持及极端旋转的限制。实验由 Blender 求两种结果，自行实现残差筛选、内弯投影和逆变换。对照[修正平滑](https://docs.blender.org/manual/nl/5.2/modeling/modifiers/deform/corrective_smooth.html)，本次只在关节邻域对位移做邻接平均，保留静态几何细节。
- [Lewis 等人的姿态空间形变](https://www.scribblethink.org/Work/PSD/PSD.pdf)、[示例驱动蒙皮课程](https://www.skinning.org/example-based.pdf)和 [Epic Pose Driver](https://dev.epicgames.com/documentation/unreal-engine/pose-driver-in-unreal-engine)用于判断修正驱动维度。原 C 按实际骨段夹角在两个姿态样本间插值。只有屈伸单轴时不需要 RBF。若加入旋前、肩外旋和复合负载，可按四元数角距离建立多维样本，届时需要检查近邻外推与左右镜像。
- 对照 [glTF 规范](https://github.com/KhronosGroup/glTF/blob/main/specification/2.0/Specification.adoc)、[蒙皮教程](https://github.khronos.org/glTF-Tutorials/gltfTutorial/gltfTutorial_020_Skins.html)、[形态目标](https://github.khronos.org/glTF-Tutorials/gltfTutorial/gltfTutorial_018_MorphTargets.html)、[Blender 5.2 导出器](https://docs.blender.org/manual/nl/5.2/addons/scene_gltf2.html)及本地 Three.js 的 `skinning_vertex.glsl.js`。运行时沿用四权重矩阵蒙皮。先在绑定空间应用形态，再由骨矩阵变形。Blender 的体积保持开关与驱动器逻辑不会随这里的 GLB 自动运行。

## 本轮实际观察及取舍

- 27-real-forearm-rotation.mp4中约 4.3 秒握拳，4.4～4.5 秒拇指先脱开，4.6 秒四指逐渐展开，4.7～4.8 秒掌面展开，4.9～5.5 秒指间保留自然差异。背景电脑和枕头跟镜头转，不能直接用屏幕角度。手臂三张照片与 28 号图显示外弧连续，折痕在内侧局部。29、30 号显示锁骨、肩胛前移与左右不等的承托。
- [MDPI 图 2](https://www.mdpi.com/2076-3417/11/9/3753) 真人标记点随前臂旋转的位移不等，促成 Roll 分段与 Spin。 [NTU](https://github.com/shahroudy/NTURGB-D) 看过论文插图及动作表，25 点不足以还原扭转，未下载受限数据。 [多伦多大学](https://www.dgp.toronto.edu/~map/pubs/sca2005/) 看过论文及 forearm_Solid、upperArm_AngleView_Solid、lowerLeg_Solid 动画连续帧，借鉴前臂滑动、肘窝挤压和小腿侧腹。 [蒙皮课程](https://www.skinning.org/)、[MetaHuman 扭转](https://dev.epicgames.com/documentation/en-us/metahuman/authoring-swing-and-twist-in-maya)及 [RBF](https://dev.epicgames.com/documentation/metahuman/authoring-rbf-in-maya?lang=en-US) 用于复合姿态驱动。没有直接使用外部模型。
- 已看公开图片的来源包括 [肘屈伸及旋前后](https://e3rehab.com/elbow-range-of-motion/)、[肩胛](https://ijspt.scholasticahq.com/article/31727-current-views-of-scapular-dyskinesis-and-its-possible-clinical-relevance)、[抬肩图解](https://fitnessandhealthpromotion.ca/exercise-database/entry/36662/)、[坐姿看表](https://vinceperri.com/work-with-vince)、[站姿看表](https://depositphotos.com/br/photos/olhando-no-rel%C3%B3gio.html)、[取机](https://dantri.com.vn/suc-khoe/de-dien-thoai-trong-tui-quan-khien-quy-ong-bi-yeu-20201108083006051.htm)、[持机](https://duan24h.net/2023/le-anh-nuoi.html)、[翻页](https://www.estacio.br/blog/conteudo-gratuito/como-ler-mais-rapido)、[屈膝坐姿](https://www.hospitalsenhedmidt.dk/patientvejledninger/center-for-planlagt-kirurgi/knaovelser-for-oget-bevagelighed/)。坐姿肘较低、站姿横过胸前，手先握边缘再抬机，翻页需另一手支撑。 [公开负重弯举视频](https://github.com/raxor555/Bicep-Curl-Counter) 的前四秒从低位、上提、顶端到回落，轴心有小幅移动，腕部受器械约束。仅参考屈曲次序，日常动作的用力程度按轻负载处理。
- 23 号图用于核对站坐表盘相对前臂的方向与支撑手位置。24、25、26 号图用于核对手在页角与桌边的高度、另一手的支撑、肩线及侧面前倾。保留已有纸张控制器和物件坐标，只重求握点之前的臂链。真人手臂照片用于判断浅折线的宽度和分布，不作为模型纹理或轮廓模板。

### 新增上身视频

本机逐帧解码 27-upper-body-motion-reference-neenvee.mp4，共 2221 帧，720 × 1280，60 fps。每五帧留一帧，按每秒三帧慢放，结合局部连续帧观察。用躯干、锁骨与肘点的相对位置判断运动，忽略镜头位移和参考者体型。未标定镜头，未反推精确骨角。

| 时间 | 观察 | 影响 |
|---|---|---|
| 0–5 秒 | 两手先分开，肘向外后方调整，手在躯干前靠拢时肩线随负重一侧先走。 | 取机先准备肩带，托手与主手的肘平面幅度分开。 |
| 11–15 秒 | 约 12.3 秒拇指侧开始滚动，腕掌翻面时近肘肌腹移动慢，腕围没有突然改变。 | 以弯曲平面为起点传递轴向旋转。Roll 末段保留表带朝向，Spin 偏移随屈曲、腕摆与旋转变化。 |
| 17–23 秒 | 约 18 秒双手先至面前，肘随后抬到头侧，21 秒后肘先降、前臂再放下。 | 让视线早于抬腕，放下阶段减小肩部抬升，手指顺次松开。深弯用单独的内外弧切线。 |
| 23–27 秒 | 侧身后伸时胸廓转动，后肩和上背形成一条变化的弧，肩头没有整体沿手腕方向滑动。 | 胸腔和肩胛分别调整，肱骨绕实际肘平面旋转，保留肩胛内缘。 |
| 28–37 秒 | 高举时两侧腋襞展宽，肘外张后折回，躯干转侧，最后两侧并非同帧停止。 | 将双侧 Raise 样本沿胸骨中线拆分，单侧抬臂独立驱动衣物和皮肤。复合轨迹仅作关节检查，未复制真人动作或外形。 |

上述公开资料用于研究。没有下载受限动作库、移植人物或分发参考媒体。私人素材仅在本地处理。形态参数来自本项目模型的实验，不是对真人的医学测量。

### 落座和伸腿的补充实拍

两段文件均在本机用 OpenCV 顺序解码，未上传。28-seated-motion-shorts-el-puncho.mp4 为 720 × 1280、60 fps、1,038 帧。29-seated-thigh-knee-deformation-neenvee.mp4 为 720 × 1280、约 59.97 fps、1,170 帧。分别从 0 秒和 0.5 秒起按时间戳抽取约 12 fps 的序列，按 3 fps 慢放，复查局部相邻帧。以下只用到约 4 秒前的动作。衣物遮挡和透视不允许从画面推算真实三维角度。

| 片段 | 观察与动作差异 | 改动 |
|---|---|---|
| 28，0–0.75 s | 站立有重心偏移，随后胸廓前移、髋向后，膝盖开始分开。 | 复用已有 transition，保持双脚支点。躯干前倾和屈髋在落座受力以前开始。 |
| 28，0.75–1.5 s | 约 1 秒手掌贴近大腿，髋继续下降。臀部受到支撑后，裤片下缘沿座沿展开，肩胸随后回正。 | 分开屈髋进度、骨盆后滚和座面校准，用实际短裤或长裤下缘取支撑。手掌与指端分别对腿面求距离。 |
| 28，1.5–4 s | 入座后继续调整骨盆和两膝的方向，后半段腿距增加，两侧不完全对称。 | 膝向随外展缓慢改变，保留左右微差。以小屋坐凳和阅读桌为约束，不复刻宽椅上的最大开度。 |
| 29，0.5–2.4 s | 屈膝时膝上内侧和大腿外侧的丰满处不在同一高度。前缘顺向膝盖变窄，膝后是局部折叠。 | 单腿检查发现原模型短裤下方过早收细，髋前有高点。将相对体积从高点分向股直肌、内外侧肌腹和腿后侧，重设髌骨上下的过渡。 |
| 29，2.4–4 s | 约 2.7 秒开始伸展，膝盖逐渐离开原高度，膝上肌腹走向改变，膝窝展开。画面下部受布料遮挡。 | 屈伸按骨段夹角驱动，髋先给脚跟让出空间。另一只脚留在地面。坐姿支撑与伸膝形态单独处理。脚底净空用本项目鞋型和地面测量。 |

没有采用参考者的肌肉量、面部、衣物或具体动作数据。实拍局部仅用于观察，交付图只含项目自身的角色与场景。

### 圈出的右膝

在本地查看了 tasks/assets 下的「画圈的地方.png」和「用户的腿.jpg」。照片里大腿前缘转向膝盖形成宽弧，膝后才出现较深的挤压，膝盖外侧没有贯穿的对角折线。照片有近距离透视和遮挡，仅用于观察转折部位，未按照片复刻腿围或提取纹理。

用右后斜视、严格侧视、单腿遮罩和线框复现取机 1.200 秒。只关掉膝修正可以减弱斜线，但会打开膝窝。修改旋转轴后仍能看见亮带。用 Blender 对照同一个膝侧点，发现坐姿受力形态还在移动该点。单独屏蔽膝部受力增量后斜线消失。因此在基础网格距膝的轴向坐标上划定承重范围，重建股骨髁外弧和局部折线，限制髌骨上缘的扰动。见[圈图角度的同尺度前后照](views/knee-fix.jpg)。
## E 的观察与对照边界

以下均为本地研究。没有上传照片、视频、模型或测量数据。人体基模、正式服装、装备和骨骼的来源仍见本页的项目授权台账。D 的改动由本项目的实验脚本重放，E 不含 H 的顶点、身份参数、姿态表或权重。

### 体表观察

| 本地参考与公开材料 | 动作中的可见变化 | E 的处理 |
|---|---|---|
| 23–26 号看表和翻页，27 号真人上身 0–5、17–23、23–27、28–37 秒，[Ludewig 等的肩带运动观察](https://pmc.ncbi.nlm.nih.gov/articles/PMC2657311/) | 收拢时前腋襞从胸部延到肱骨，后襞较低。前伸时肩胛贴着胸廓向外滑。外展时锁骨和肩胛一起转，转轴和幅度随平面变化。放下时三角肌外缘从肩峰下延，止点下方仍有肱肌体积。| 在锁骨空间分离摆动与轴转。胸廓空间读前举和侧展，不从手机、竿或手表标签推断。收回过厚的后束和中段，保留后襞和肩胛的斜向过渡。|
| 27 号真人上身 11–15 秒、独立前臂旋转视频，28 号屈肘、29 号前伸、30 号坐姿照片，[OpenStax 上肢肌群图解](https://openstax.org/books/anatomy-and-physiology/pages/11-5-muscles-of-the-pectoral-girdle-and-upper-limbs) | 用力弯曲时肱二头肌的前侧隆起向肩移动，肱三头肌保持通向肘尖的长弧。翻掌时前臂近肘的斜线和手背方向同时变化。深屈时肘窝被两侧软组织遮挡，外弯仍是圆弧。| 以屈曲、旋转、前举联合控制短缩和侧移，卸力时归零。保留半角骨、三级前臂扭转和独立手腕。深屈单独约束半角面内的切向余量。|
| 28 号落座 0–4 秒、29 号伸腿 0.5–4 秒及用户腿部照片，[坐姿接触研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC2861146/) | 髋先屈曲，腿外展后臀下才压平。膝上前侧渐收，膝前突出的部分随伸膝显露，外侧肌腹和膝窝折叠不同步。| 保留 D 的承重和髌骨修正。对长裤明线从边界环重新取路径，解算承重时它与裤片的相对高度。对成衣掌根和指腹分开求交。|

只借用动作关系，不按参考照片复制肌肉量、面孔或身份。视频静帧、原始圈图和真人照片不进入页面或交付图。关于形态插值参考 [SIGGRAPH 形变课程](https://www.skinning.org/example-based.pdf)、[SMPL 原理](https://files.is.tue.mpg.de/black/papers/SMPL2015.pdf)及 [STAR 局部驱动](https://is.mpg.de/uploads/publication_attachment/attachment/618/star_paper.pdf)。未取得或使用这些论文中的训练资产。论文与图解只用于设计观察角度和可检验的假设，文中实验数字来自本机。

### Humanoit

本机研究的是 [Humanoit 29ef3b4](https://github.com/azakhary/humanoit/tree/29ef3b4d429ff6211194d36fe369158e784d0e1c)。已阅读 [编辑器](https://github.com/azakhary/humanoit/blob/main/docs/editor.md)、[数据包](https://github.com/azakhary/humanoit/blob/main/docs/packages.md)、[浏览器及 MCP](https://github.com/azakhary/humanoit/blob/main/docs/browser-and-mcp.md) 和 [许可清单](https://github.com/azakhary/humanoit/blob/main/LICENSES.md)。上游原创代码采用 [MIT](https://github.com/azakhary/humanoit/blob/main/LICENSE)，署名、版权和依赖声明随原始安装保留。此许可不概括全部第三方模型、表格或数据。按用户确认的[内容条款](https://www.unrealengine.com/eula/content)只在本机开展 H185 对照。导出另有确认窗口，按用户决定已取消。没有导出、分发或向游戏引入 H 的 GLB。所有含 H 的图像、编辑器文档、依赖和配对状态均留在仓库外。

| 追踪入口 | 实际作用与取舍 |
|---|---|
| `src/app/models.js → epic/index.js → blend.js / shape.js → refine.js / contour.js / proportions.js → stance.js` | 拟合体型后再按局部坐标调节截面。宽度和深度是两个自由度，肩和腕的锚点独立。E 使用自身肱骨和原网格区域求坐标，保留已有骨长。|
| `posing/index.js → correctives.js / shoulders.js / skin.js` | 全局体型坐标改变稀疏影响。局部旋转先投影，再由摆动核和辅助骨分担旋转。平衡两侧响应仍允许单侧独立激活。H 适配器调用官方原生求解，保留拟合后的完整稀疏行。E 使用两根近端骨和连续解析权重，无需加载第三方 RBF 系数。|
| `posing/legs.js / clearance.js`、`motion/sitting.js`、`dynamics/contact.js` | 足底锚点、按骨段建立的接触区域以及坐姿落脚分别处理。H 手动通道对照关闭自动避让与地面重定位，防止二次改变指定末端。没有调用其独立坐姿控制器、衣物动力学或脚压模拟。|
| `extremities/hand-detail.js`、`extremities/angles.js` | 肌腱局部响应来自形变和长度变化。E 保留掌骨、指节和原手部逻辑，只对受力支撑求解腕角。未在轻量角色上增加肌腱贴图或额外手指骨。|
| `rig/body-fit.js → reduce.js`、`rig/influences.js` | 原生可读取多组影响，普通四影响路径需要重新约束权重。上游可按动作误差优化子集，且需处理加载器对第一组权重的归一化。本轮 H 的四影响实验只做了按权重排序、截取和归一化，不能等同官方导出质量。|

[05-res-e1、05-res-e2 与腋间的缝](../../tasks/assets/)仅用于同机位比较。后者通过 D 画面中的肩背、表盘和竿身重合校准视点，未将截图用作模型表面或页面背景。
