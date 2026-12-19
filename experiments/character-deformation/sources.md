# 资料、授权与采用边界

本次只从仓库已有资产派生实验母版，未下载新的外部模型，未安装插件。素材来源沿用[项目授权台账](../../THIRD_PARTY_ASSETS.md)、[R4 输入记录](../../docs/05-A-R4-assets.md)与[原件指纹](../../scripts/figure/sources.py)。参考图 01–26 仅在本地观察，不作纹理，不随实验导出。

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

## 使用的技术原理

- 对照[肩部环线讨论](https://blender.stackexchange.com/questions/415/what-is-the-ideal-topology-for-a-shoulder-joint)和 [Blender Studio 绑定课程](https://studio.blender.org/blog/learn-to-rig-like-the-blender-studio/)，检查肩峰覆盖、胸腋襞延伸、肘尖外弧与内侧压缩带。沿肌肉走向保留连续边环，内外弯使用不同的辅助骨权重。这里的毫米尺寸来自当前骨架测量与试验。
- [Kavan 等人的双四元数蒙皮论文](https://users.cs.utah.edu/~ladislav/kavan07skinning/kavan07skinning.pdf)与 [Blender 骨架修改器](https://docs.blender.org/manual/en/4.3/modeling/modifiers/deform/armature.html)解释体积保持及极端旋转的限制。实验由 Blender 求两种结果，自行实现残差筛选、内弯投影和逆变换。对照[修正平滑](https://docs.blender.org/manual/nl/5.2/modeling/modifiers/deform/corrective_smooth.html)，本次只在关节邻域对位移做邻接平均，保留静态几何细节。
- [Lewis 等人的姿态空间形变](https://www.scribblethink.org/Work/PSD/PSD.pdf)、[示例驱动蒙皮课程](https://www.skinning.org/example-based.pdf)和 [Epic Pose Driver](https://dev.epicgames.com/documentation/unreal-engine/pose-driver-in-unreal-engine)用于判断修正驱动维度。当前按实际骨段夹角在两个姿态样本间插值。只有屈伸单轴时不需要 RBF。若加入旋前、肩外旋和复合负载，可按四元数角距离建立多维样本，届时需要检查近邻外推与左右镜像。
- 对照 [glTF 规范](https://github.com/KhronosGroup/glTF/blob/main/specification/2.0/Specification.adoc)、[蒙皮教程](https://github.khronos.org/glTF-Tutorials/gltfTutorial/gltfTutorial_020_Skins.html)、[形态目标](https://github.khronos.org/glTF-Tutorials/gltfTutorial/gltfTutorial_018_MorphTargets.html)、[Blender 5.2 导出器](https://docs.blender.org/manual/nl/5.2/addons/scene_gltf2.html)及本地 Three.js 的 `skinning_vertex.glsl.js`。运行时沿用四权重矩阵蒙皮。先在绑定空间应用形态，再由骨矩阵变形。Blender 的体积保持开关与驱动器逻辑不会随这里的 GLB 自动运行。
