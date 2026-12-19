# 《鱼来》资产来源与许可

以下植被部分覆盖 01-A-R1 树木、01-A-R2 植被和 01-B 自然地表。正式场景的植被只加载 `public/assets/vegetation/`，树木实验页只展示程序树与花瓶。原有工程自制的 surfaces 仍保留。清单中的 CC0 条目可用于商业游戏、修改与随包再分发，保留来源便于核验。授权只针对相应资产，不涵盖网站、标志或其他用户作品。详见 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)、[Poly Haven 许可](https://polyhaven.com/license) 和 [ambientCG 许可](https://docs.ambientcg.com/license/)。

## 生产资产

|本地文件|作者、来源与许可|处理与用途|
|---|---|---|
|jolcham_oak_bark_01_{Diffuse,nor_gl,Rough}.jpg|Charlotte Baglioni · [Poly Haven](https://polyhaven.com/a/jolcham_oak_bark_01) · CC0|原版 1K JPG，1024 × 2048，树干按约 1 × 2 米一幅映射。以橡树皮统一表现岸边树木，不主张物种级精确。|
|Leaf001_1K-JPG_{Color,Opacity}.jpg|[ambientCG Leaf 001](https://ambientcg.com/a/Leaf001) · CC0|原版 1K JPG，运行时合并透明度，排列正反面、宽叶与窄叶枝梢。叶形有美术调整。|
|woodland.webp|本工程烘焙，阔叶使用以上 CC0 贴图。针叶几何使用 [EZ-Tree](https://github.com/dgreenheck/ez-tree) 1.1.0 的 Pine Medium，针簇纹理由项目绘制。|12 个独立种子，1536 × 1152。用 `src/lab/bake.js` 渲染为一张透明图集。无外部背景图。|
|EZ-Tree-LICENSE.txt|Daniel Greenheck，2024，[MIT 原文](public/assets/vegetation/EZ-Tree-LICENSE.txt)|保留版权及许可声明。生成器由 pnpm 安装，仅实验页和离线烘焙使用。未发现另附生成几何的限制。实验 B 使用包自带预设原材质展示，未将包内图像单独提取或打入生产图集。|

## R2 生产植被

以下七项的来源页均标注 CC0，允许修改、商用和随游戏再分发。正式包只含处理后的 `pond.glb` 与 `pond.webp`。下表说明相应的网格名，源文件、作者和链接见后面的清单。

|来源|正式网格|修改与用途|
|---|---|---|
|tevy 水生植物|white、edge|保留完整睡莲群，调整贴水高度，并从连通叶片中选出外围叶簇。|
|Mint 粉睡莲|pink|压薄叶底、换算尺寸、保形减面。共两株。|
|Poly Haven 勋章菊、蕨类|gold、amber、fern|提取两株勋章菊减面作为岸边低花。取单株蕨叶放回原盆。|
|tevy 野花、香蒲、芦苇|meadow、rush、reed|减面，分组实例化，按岸线与坡度埋根。|

[离线处理脚本](src/lab/harvest.js) 将原始几何转为索引网格，量化法线、UV 和颜色，合并颜色与透明度到一张图集。处理用的 [meshoptimizer 0.24.0](https://github.com/zeux/meshoptimizer/blob/v0.24/LICENSE.md) 由开发依赖提供，按 MIT 许可使用，仅用于离线简化。程序生成的室内插花与岸边细花穗见 [blossoms.ts](src/objects/blossoms.ts)。

## 标本原件与历史候选

下表记录原始实验与许可，已退出树木页的项目只供核查历史来源。各模型按来源页标注的 CC0 使用。GLB 原件仅改文件名，试摆调整在内存中进行。Poly Haven 的 glTF 目录保留 bin、textures 和原始节点，只统一入口名称。实验相机自动适配展示大小，原尺寸、顶点、索引、材质及贴图规格以 [本轮实测清单](artifacts/01-A-R2/lab/assets.json)及 [R1 历史清单](artifacts/01-A-R1/lab/assets.json) 为准。实际尺度采用原文件坐标，Mint 的统一尺寸不能视为植物真实米数。

|文件或目录|来源|选择结果|
|---|---|---|
|oak.glb、willow.glb|Mint [Large Green Oak Tree](https://mint.gg/free-3d-models/large-green-oak-tree)、[Drooping Willow Tree](https://mint.gg/free-3d-models/drooping-willow-tree)|C 组树冠和底面为整体造型，已归档。|
|pink-water-lily.glb|Mint [Pink Water Lily](https://mint.gg/free-3d-models/pink-water-lily) · CC0|原始 19,888 面。单花展示，试摆时压薄底部并调整水线。|
|cattail-reeds-clump.glb|Mint [Cattail Reeds Clump](https://mint.gg/free-3d-models/cattail-reeds-clump) · CC0|原始 18,806 面，带底座，已归档。|
|blue-cornflower.glb、german-chamomile-flowers.glb|Mint [Blue Cornflower](https://mint.gg/free-3d-models/blue-cornflower)、[German Chamomile](https://mint.gg/free-3d-models/german-chamomile-flowers) · CC0|19,700 和 19,686 面。R1 双枝试插已撤下，原件归档。|
|fern_02|Rob Tuytel、Rico Cilliers · [Poly Haven](https://polyhaven.com/a/fern_02)|使用独立植株，保留室内原盆和土面。|
|grass_medium_02|Rico Cilliers · [Poly Haven](https://polyhaven.com/a/grass_medium_02)|适合作小面积岸边特写。|
|flower_gazania|James Ray Cock、Jenelle van Heerden · [Poly Haven](https://polyhaven.com/a/flower_gazania)|用于岸边低层花丛。|
|rock_moss_set_01|Kless Gyzen · [Poly Haven](https://polyhaven.com/a/rock_moss_set_01)|完整岩组只用于检查，后续宜拆石、减面。|
|water-lily-pads.glb|[tevy 睡莲](https://tevy.dev/models/water-lily-pads) · v1 LOD0|叶、花和花苞随群落同步浮动。|
|common-reed.glb、cattail-clump-sparse.glb|[tevy 芦苇](https://tevy.dev/models/common-reed)、[tevy 香蒲](https://tevy.dev/models/cattail-clump-sparse) · v1 LOD0|前者密集，后者适合近岸局部。|
|wildflower-patch.glb|[tevy 野花](https://tevy.dev/models/wildflower-patch) · v1 LOD0|长茎雏菊可作为窗台候选，带杂草的整片模型不进花瓶。|
|potted-aspidistra.glb|[tevy 一叶兰](https://tevy.dev/models/potted-aspidistra) · v1 LOD0|保留盆和叶片原模型，未移动室内道具。|

tevy 文件来自各来源页后缀 `/v1/lod0.glb`。离线池塘烘焙通过 Three.js 自带的 MeshoptDecoder 和 KTX2Loader 读取压缩网格和 Basis 纹理，解码器留在开发依赖中。仅调查的 [林地土壤](https://polyhaven.com/a/forest_ground_04)、[苔石](https://polyhaven.com/a/mossy_rock) 可作后续地表混合材质。[Sketchfab 的睡莲扫描](https://sketchfab.com/3d-models/cc0-water-lily-nymphaea-cv-e7830f486a0248b6b894f3e7a63b8c16) 来自 ffish.asia / floraZia.com。[模型元数据](https://api.sketchfab.com/v3/models/e7830f486a0248b6b894f3e7a63b8c16) 标注 CC0、1,151,811 顶点、1,892,877 面，未引入原模。其他站内模型须逐项核查授权。

[离线烘焙原料清单](scripts/specimens.json) 保存下载地址与 SHA-256。历史清单可查 Git 版本 `b52456a` 和 `feb35d1`。本地原料已清理，重烘焙时按需下载到 `.cache/vegetation/pond/`。执行 `python scripts/specimens.py` 只恢复缺失项，现有文件仅校验。

## 01-B 屋外落叶

[ambientCG Scattered Leaves 003](https://ambientcg.com/view?id=ScatteredLeaves003)、[006](https://ambientcg.com/view?id=ScatteredLeaves006)、[009](https://ambientcg.com/view?id=ScatteredLeaves009) 均为 CC0。[原试铺脚本](scripts/leaves.py) 中提供 1K JPG 下载与逐文件校验。003 用颜色和透明遮罩覆盖墙边，006 用相同通道散落在外围，009 只用颜色在树根处做局部混合。试铺按需下载到 `.cache/vegetation/leaves/`，不打包。正式使用 [litter.webp](public/assets/vegetation/litter.webp)，由 [图集脚本](scripts/litter-atlas.py) 缩小、合成透明度，排列为 1024 × 1024 图集。CC0 允许修改、商业使用和再分发。林缘灌木复用既有 Leaf 001 枝梢图集。独立叶片、叶脉、碎石与小径遮罩由工程生成。

## 01-B-R1 林缘

本轮未新增外部文件。灌木沿用上表 ambientCG Leaf 001 的 CC0 颜色和遮罩，使用项目生成的枝梢图集。背坡疏林复用 woodland.webp 和随附的 EZ-Tree MIT 声明。地表沿用本地 fleck 和上节落叶图集，低草、石块、明暗斑和地形由代码生成。未重新引入归档的标本。

## 仅供算法研究

[tree-gen](https://github.com/friggog/tree-gen)、[Sapling](https://projects.blender.org/extensions/add_curve_sapling) 及 [Modular Tree](https://extensions.blender.org/add-ons/modular-tree/) 均未引入源代码、插件或生成资产。不得将插件许可直接当作自带图库的授权。

## 02.A 手部

[离线加工](scripts/hand-bake.py)校验原件 SHA-256。[实测清单](artifacts/02-A/sources.json)记录源文件尺寸、摘要、骨骼和几何统计。原件留在本机 .cache/hands，发布文件在 public/assets/hands。R7.AB 在临时 R3、失败回退或首次取竿时请求 arm.bin，独立实验室还请求 study.bin 和 study.png。

| 资源 | 来源与许可 | 处理 |
|---|---|---|
| arm.bin | [MakeHuman 社区核心资产](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data)，Data Collection AB、Joel Palmius、Jonas Hauquier 等，CC0 1.0 | 取 3dobjs/base.obj、rigs/default.mhskel 和 rigs/default_weights.mhw 的左手及部分前臂。提取绑定关节和权重，曲面细分，添加肌腱、褶线和甲床颜色，重做扭转区。右手以镜像复用。|
| src/body/pattern.json（05.A-R3） | 同上所列 MakeHuman CC0 1.0 核心资产、作者与固定版本 | scripts/body-bake.py 校验同三份源文件，提取关节、人体横截面与衣片参考尺寸。运行时使用毫米参数和自制亚麻衣片，不分发完整人体或工具代码。原 arm.bin 保持不变。|
| study.bin、study.png | para 的 [FPS Arms (rigged only)](https://opengameart.org/content/fps-arms-rigged-only)，[原始压缩包](https://opengameart.org/sites/default/files/fps%20arms.7z)，条目标注 CC0 | [FBX 读取](scripts/hand-fbx.mjs)提取左侧皮肤、关节、权重与 UV，并转换到同一腕部接口。new_diff.png 原样改名。未打包作者的动作、工程文件及 FBX。|

[MakeHuman / MPFB 许可说明](https://static.makehumancommunity.org/about/license.html)明确区分 MakeHuman 的 AGPL 代码、MPFB 的 GPL 代码与 CC0 核心资产。[生成物和附加素材说明](https://static.makehumancommunity.org/mpfb/faq/can_i_sell_models.html)要求分别核对第三方素材。本工程仅加工以上 CC0 图形数据，允许商业使用、修改和再分发，未引入生成工具代码或社区附加模型。

[MPFB2](https://github.com/makehumancommunity/mpfb2/tree/232321450cb8f1090efb30dd70465c6749dc94d6/src/mpfb/data)、[WRAD ARMS](https://github.com/wwwriks/wrad-arms/tree/f3987244176c33d2c20d4f9e139980af12684d87)（CC0）、[WebXR Generic Hand](https://github.com/immersive-web/webxr-input-profiles/tree/f4992299601614adbfefd398dc8e281556bb7444/packages/assets/profiles/generic-hand)（[包内 MIT 声明](https://github.com/immersive-web/webxr-input-profiles/blob/f4992299601614adbfefd398dc8e281556bb7444/packages/assets/LICENSE.md)）只做离线分析，未分发。衣袖、织物纹理、表壳、皮带、表盘图案和指针由项目自制，表盘文字用设备字体绘制，未随包分发字体。

## 02.B 三维手机与应用

[手机模型、壁纸和图标](src/phone)为本项目程序化生成。机身使用项目现有 Three.js 几何和材质，山水壁纸、应用及商品线稿使用 Canvas 路径绘制，文字由设备字体渲染。未引入外部模型、图片、商标、字库或系统界面。右手共享上表中的 CC0 MakeHuman 网格与权重，在独立骨架上镜像和调整姿态。衣袖与腕表沿用 02.A 自制资源。未增加运行时依赖。

## 02.C 生活动作与声音

[生活物件](src/life)沿用现有青瓷、书册、钢笔与收音机模型，手部沿用 02.A 记录的 CC0 网格与 02.B 镜像骨架。新增页画、手记文字、液面、蒸汽图案、旋钮与指针均由项目自制。文字在设备本地绘制，不分发字体。

[声音入口](src/life/audio.ts)使用 Web Audio 的振荡器、滤波噪声、增益包络与空间声源合成杯托碰响、注水、饮茶、纸张、衣袖、开关、旋钮和电台底噪。未采样外部录音、歌曲或广播，未连接电台服务，无新增第三方媒体授权或运行时依赖。显卡遥测仅读取本机驱动接口，不分发驱动文件。

## 03.A / 03.B　环境录音

逐项核对以下 OpenGameArt 作品页的许可栏，各项均标为 [CC0](https://creativecommons.org/publicdomain/zero/1.0/)。链接为作品页，文件名为实际取用的附件。游戏从 `public/assets/ambience/` 读取，不联网取声。

|作者与来源|原附件|成品|用途|
|---|---|---|---|
|Thimras · [Park Ambiences](https://opengameart.org/content/park-ambiences)|park_ambience_birds.wav|birds.ogg|近树与对岸间歇鸟声|
|Thimras · [Park Ambiences](https://opengameart.org/content/park-ambiences)|park_ambience_river.wav|shore.ogg|轻声水岸底层|
|Thimras · [Park Ambiences](https://opengameart.org/content/park-ambiences)|park_ambience_wind.wav|leaves.ogg|树冠与岸边芦苇|
|syncopika · [Cricket Sounds](https://opengameart.org/content/cricket-sounds)|cricketsounds090613.wav|night.ogg|夜间虫声|
|Ogrebane · [Rain Gutter Loop](https://opengameart.org/content/rain-gutter-loop)|rain-gutter-loop_0.mp3|roof.ogg|屋内屋顶落雨|
|Kresiek The Furry · [AMB Rain Loop 1](https://opengameart.org/content/amb-rain-loop-1)|amb_rain_loop_1.ogg|rain.ogg|远雨、池面与树叶，独立空间位置与播放相位|

加工脚本 [environment-sound.py](scripts/environment-sound.py) 读取 `.cache/weather/`，前三份 WAV 只需开头约 11 MB。用 FFmpeg 去掉首秒，各取 32 至 48 秒，逐条高低通、混为单声道、响度目标 −21 LUFS、峰值上限 −3 dBTP，24 kHz、首尾交叉淡化 2 秒、Vorbis q4。六份成品合计约 1.34 MB。运行时单声源经 Web Audio 定位后汇入立体声总线。蛙声、屋内木响、风、帘布、玻璃、水滴、溅水和雷声为项目内程序合成。

## 04.A · 淡水鱼

2026-12-18 取得 [Nachat’s Aquarium / なちゃっと水族館](https://cda-social.github.io/aquarium/)（なちゃっと / @nachat_dayo，cda-social 发布）的 [Fish Kit](https://cda-social.github.io/aquarium/models-gallery.html)。按[官方清单](https://cda-social.github.io/aquarium/kit/manifest.json)获取下列文件。路径相对于 `https://cda-social.github.io/aquarium/`。文件均按原始字节计算 SHA-256。

[随包许可](public/assets/fish/LICENSE.txt)明确涵盖套件的模型、图像、代码及脚本，[CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/legalcode)。Three.js 由项目单独安装，遵循 MIT。验收用 Playwright、NumPy、SciPy、Pillow、FFmpeg 仅作本机工具，各自许可独立。其他页面、站点 UI 和环境资产未纳入。

银鲫原型 ginbuna → 手记鲫，真鲤 magoi → 鲤，motsugo → 麦穗鱼，yaritanago → 日本鱊，dojou → 泥鳅。原件在本机 `.cache/04/`，可按 [校验清单](scripts/fish-source.json)以 [提取脚本](scripts/fish-source.py)重取。套件仅用于离线装配、实拍和对照。经 [烘焙脚本](scripts/fish-bake.py)把高模与低模转换为 `public/assets/fish/<标识>-{0,1,2}.bin`，原图集导出 near / far 两级 WebP，头、盖图原样保留。补口腔、口须和左右腹鳍，加载时按物种调整形体，重写中线变形、材质和实例驱动。plates 缩略图来自精修模型实拍。供独立鱼类实验室及未来复用，未进入小屋首屏。详见[物种对应](docs/04-A-assets.md)。

|原始路径|字节|SHA-256|
|---|---:|---|
|fish/v2/ginbuna.glb|455192|`4b56a9dc45a27f7159d78c5a2226b34f51b0f5bf2cca33d9b4dd666cfb5b81c1`|
|fish/v2/ginbuna_lo.glb|303240|`d712b7bb29e24a1cbb65878f0ea6485f8dbc77b4717c2ae87ff7f768e1fd2ce6`|
|fish/v2/ginbuna_head.webp|44108|`61e5a730d826c576651153f204e1009413dee57bcc070e275fe0f65ab189af2c`|
|fish/v2/ginbuna_cover.webp|16498|`c72f93be3fa8fcd4e130f82199d02339a7f692fab546ae34dae5489df3a3c1b5`|
|fish/v2/magoi.glb|452716|`9478c0ae301fb6e6f0f22355f93add73cc913c424bdde27a22b96f638de43129`|
|fish/v2/magoi_lo.glb|302088|`95d084a6e973808c18febfed65e6145b6c5bdbf9439039f6c12f725ebb600fab`|
|fish/v2/magoi_head.webp|34268|`9dcd66d6f4ced94490420989dff15ee17c4af99f507a9020fa148c1cf6abaa48`|
|fish/v2/magoi_cover.webp|12880|`5fee58d99266c2b4eab8f77be43dcc6b4122ab2f77511f44165717747de7e85c`|
|fish/v2/motsugo.glb|431564|`9d469576077e1af1a8775beae0a8369513b616cc3627bc3cc492ec02ab473881`|
|fish/v2/motsugo_lo.glb|282700|`3dffe24929402e5c3c40c9b860250257dba53ff9cff1f10c070adf2e36350186`|
|fish/v2/motsugo_head.webp|29998|`c2936c8d6a5dc4381ed9a9a49ade4ef219878d6a89d8ec28ec889a9e31bfddfb`|
|fish/v2/motsugo_cover.webp|9566|`7584f2e827ec60c8590a1af89574c6f1ce41376feb62bc5acc431a2e4a00f68f`|
|fish/v2/yaritanago.glb|434252|`40127d8e9990dff5b4b4f273af2a7d78489a713a0b75d1855733cc89e5e4d6de`|
|fish/v2/yaritanago_lo.glb|285988|`07514042deb491bb68ab747d1fbbfd23a7c4a48b9a8dcdbf878a06af2c9fd06c`|
|fish/v2/yaritanago_head.webp|33510|`38d63759ffc3c233b733ee50e941cca032651d432cc3f57de4396167faf3194b`|
|fish/v2/yaritanago_cover.webp|10716|`609bbe36a6dfb9b739628cdf61f8b298e883b11b0223e8142a622edab316dcd5`|
|fish/v2/dojou.glb|400064|`0762a69476ece3ce5d3eb77d24b07ce304e78dfe79fc81d5b30517c632752e25`|
|fish/v2/dojou_lo.glb|255812|`694aed9b906566f9e64cd1e3f3e70932da036a7ce3901ebc5adb61b4f0613bd8`|
|fish/v2/dojou_head.webp|16754|`4dc5c6bc8fc8940937f3bcdee077ec357699384705d58f706295dc5d523a816a`|
|fish/v2/dojou_cover.webp|5382|`5d857aafd07deadaf1ec768893f9bf87d0c3a44dcf9f8d6ee732bc234bbadfcd`|
|kit/fish/README.md|9465|`212a04239aa3227b5c3a71926482e4429cab0d6c5a89b67426cc86f0b66d57e8`|
|kit/fish/LICENSE.txt|1179|`9293a9587d7fe2d8037ba10beef10d04d89c7e1c50cc87dcb82b4ace0ac00dd0`|
|kit/fish/fish-kit.js|627617|`96796b67e6ba9cd200d48a8050c10d8590048de4333c8972c07d6bb43371793c`|

## 04.A-R1 小屋植被派生贴图

复用本清单所列 CC0 原件。在仓库启动开发服务后，运行 `python -B scripts/cabin_atlas.py` 可重新生成。浏览器 WebP 编码实现可能影响重建指纹。

- `public/assets/vegetation/sprays.webp` 来自 [ambientCG Leaf 001](https://ambientcg.com/a/Leaf001) 的 Color 和 Opacity。用原程序固定种子 321 绘制正反枝梢，导出 2048 × 1024 透明 WebP，质量 0.96。两档共用，源图保留作失败回退。
- `public/assets/vegetation/bark-*.webp` 来自 Charlotte Baglioni 的 [Poly Haven Jolcham Oak Bark 01](https://polyhaven.com/a/jolcham_oak_bark_01)。Diffuse、nor_gl、Rough 各自缩为 512 × 1024，质量 0.95，仅供轻量入场。高档仍使用原 JPG。

|文件|SHA-256|
|---|---|
|bark-Diffuse.webp|d93ae152efbaef58e49513267032b740a4590eac4f90c35bb5910990bdd52361|
|bark-nor_gl.webp|98bcfcadba5e1841d59e7305e20e71328f276ee6e0188c95a8e9824d34420779|
|bark-Rough.webp|045139d5bd3abd533c2651a65403602bedc6ea2495ca81e6a366cf05f1306679|
|sprays.webp|12184ca7a62a29d0ead077d726b0ca8d6ad4c2ebb3bbf97f65b0399bfa2fdc42|

## 05.A-R4 / R5 人物实验室

- MakeHuman Community 的 [人体、默认骨架和权重](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data)，以及 MPFB2 的 [青年男性宏目标](https://github.com/makehumancommunity/mpfb2/blob/232321450cb8f1090efb30dd70465c6749dc94d6/src/mpfb/data/targets/macrodetails/asian-male-young.target.gz)。使用 [CC0 核心数据](https://static.makehumancommunity.org/about/license.html)，重定标、重绑、细分、替换头模，生成 art/figure 下的 makehuman.glb、angler.blend 和 angler.glb。未引入插件程序。
- Quaternius 的 [Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html)，Standard 免费版 SuperHero_Male。[镜像说明](https://github.com/programasweights/avatar/blob/main/ASSETS.md) 与 [原包 CC0 许可](art/figure/QUATERNIUS-LICENSE.txt)。重定标、映射骨架、补权重后导出 quaternius.glb，仅作实验比较。
- [下载地址与原件哈希](scripts/figure/sources.py) · [用途、派生处理和复现方法](docs/05-A-R4-assets.md)。用户提供的十五张美术参考图未制作成模型贴图，也不随正式构建分发。

## 05.A-R6 人物运行版

- [第二体型](art/figure/runtime/tall.glb) 和 [固定成衣版](art/figure/runtime/balanced.glb) 分别从上述 angler.blend 与 angler.glb 派生。沿用同一组 MakeHuman 和 MPFB2 的 CC0 核心图形数据，以及项目自制的衣装、材质与修正。保留原有来源和许可记录。未将生成工具代码、Quaternius 候选或用户提供的 01–15 参考图打入派生资产。
- [体型重定标](scripts/r6/variant.py) · [裁剪与重排](scripts/r6/pack.py) · [本机源文件及输出 SHA-256](artifacts/05-A-R6/architecture/pack.json) · [资产用途与复现](docs/character-assets.md)。参考图仅用于本机对照，未取得外部分发授权。

## 05.A-R7.AB 正式运行版

生产构建按内容摘要输出上述 balanced 与 tall 两份既有派生文件，沿用 R6 的来源和许可。16 号坐姿看表参考与问题截图只用于本机观察。此次没有增加外部模型、材质、字体或运行库。
