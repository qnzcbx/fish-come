# 鱼来 G.1-R1　无发头部审阅

本页记录归档时的 Head-A。当前 Head-B、短发、材质和复现流程见 [GR1.md](GR1.md)。工程、参考图和截图只在本机使用，未接入正式游戏。

[40b 三栏观察页](http://127.0.0.1:5184/experiments/character-deformation/views/G1.1-Head-A/gr/#bare) · [眼部近景](http://127.0.0.1:5184/experiments/character-deformation/views/G1.1-Head-A/gr/#eyes) · [可编辑 Blender 工程](views/G1.1-Head-A/G1.1-Head-A.blend)

| 观察项 | 当前证据 |
| --- | --- |
| 参考与两套渲染 | [正面](views/G1.1-Head-A/views/gr/portrait.jpg) · [无发六视图](views/G1.1-Head-A/views/gr/bare.jpg) · [俯仰和半身](views/G1.1-Head-A/views/gr/angle.jpg) |
| 眉眼 | [40b、上次审阅和本轮](views/G1.1-Head-A/views/gr/comparison.jpg) · [同光照下睑局部](views/G1.1-Head-A/views/gr/rim.jpg) · [正斜侧与白模](views/G1.1-Head-A/views/gr/rim-angles.jpg) |
| 开合与视线 | [眨眼近景](views/G1.1-Head-A/views/gr/eye-lids.jpg) · [九种表情](views/G1.1-Head-A/views/gr/expression.jpg) · [15 秒连续演示](views/G1.1-Head-A/views/gr/bare-motion.mp4) |
| 鼻唇、耳廓与侧面 | [结构近景](views/G1.1-Head-A/views/gr/structure.jpg) · [双侧轮廓测量](views/G1.1-Head-A/views/gr/profile.json) · [布光复查](views/G1.1-Head-A/views/gr/lighting.jpg) |
| Blender Cycles | [平视](views/G1.1-Head-A/views/gr/GR-bare.jpg) · [斜侧](views/G1.1-Head-A/views/gr/GR-three.jpg) · [正侧](views/G1.1-Head-A/views/gr/GR-profile.jpg) · [眉眼](views/G1.1-Head-A/views/gr/GR-eyes.jpg) · [闭眼](views/G1.1-Head-A/views/gr/GR-close.jpg) |

## 输入和版本

以 views/g1 中的 G1-185-Fit.blend 和用户导出的 G1-185-Official.glb 为输入，保留 G1-185-Fit.humanoit 与 G1-185-Groom.humanoit。已用 Humanoit MCP 读取原生脸部和眼睛参数，试过两组眼睑组合后恢复原值。记录见 [原始参数](views/G1.1-Head-A/views/gr/controls.json)、[原生预览](views/G1.1-Head-A/views/gr/humanoit.png)、[轻放松](views/G1.1-Head-A/views/gr/eye-native.png) 和 [较强放松](views/G1.1-Head-A/views/gr/eye-relax.png)。新眼球、眉毛和睑缘修形在独立的三维模型中生成。没有安装 SAFE-Hair，没有引入外部人物或贴图。原资产的研究用途和授权限制沿用 [G1 记录](G1.md)。

40b 只用于独立参考格、比例和双侧轮廓分析。40c 的九格用作表情参照。参考相机、焦距与视角无法精确反推，图中均使用近似机位。上一次审阅图和本轮的灯光不同，单独的下睑小图采用相同光照。

## 眉眼与轮廓

G1 平视时上睑较高，旧观察页还额外让眼球上转，并在眼球局部坐标上叠加了固定高光。单靠原生放松形态容易使上睑压得太低。本轮同步移动眼球、眼眶和眼角，重新设置上睑的遮挡、下睑厚度、眼眶色和虹膜层次。两眼中心间距从前版的 62.7 mm 调至 66.9 mm，数值来自三维模型。观察页的角膜高光随主光和相机方向变化，Blender 使用可反射的柔光箱。

上一版将静息下睑的位移与眨眼权重耦合，在虹膜外侧产生突然上折。本次分开控制睑缘与眼下隆起，使用 gr/section.py 沿正面切片检查眼球前方可见皮肤。在模型横坐标 40.5 mm 处，下睑从 1729.37 mm 落到 1728.49 mm。闭眼后上睑原有断续黑线来自静息自定义法线，仅在眼周回到随表面运动的法线。新眉毛的根部坐标取自眉骨三角面，形态变化时按重心权重随动。

本次眉眼复查没有重塑鼻梁、鼻尖或下巴。profile.json 每个数组依次为 40b 左侧、右侧、原 G1、本轮，数值为相对于角膜前缘的头高百分比，纵向以眼线和头高归一化。鼻尖两侧参考为 14.56 和 14.08，当前为 14.73。轻微超出参考，仍需结合侧面观感判断。

眼睑开合与垂直视线分别驱动，设计参考 [Eyelid kinematics for virtual characters](https://onlinelibrary.wiley.com/doi/10.1002/cav.354/abstract)。角膜、眼白与眼周遮挡分开处理，参考 [Epic Digital Humans](https://dev.epicgames.com/documentation/en-us/unreal-engine/digital-humans?application_version=4.27)。微笑加入颊部变化，参考 [Apple cheekSquintLeft](https://developer.apple.com/documentation/arkit/arfaceanchor/blendshapelocation/cheeksquintleft)。三维观察页采用局部色层、原有微表面、实时反射近似，Blender 沿用原有皮肤散射并加独立摄影棚。两套显示有明暗差异。

## 检查与限制

- 原人体保留 54,412 个顶点、1,185 根骨骼和 51 个非空原始面部形态。新工程在人体上增加 9 个相对形态。Blender 第 10–18 帧是九个预设，24–384 帧为 15 秒联动。第 10 帧可按 F12 查看实际灯光。
- [眼睑检查](views/G1.1-Head-A/views/gr/lid-check.json) 使用局部 BVH 排除共享顶点的面片，九个静态预设与连续曲线含终点的 361 个采样、185 组不同权重均未检出眼睑自身相交。[Blender 回读](views/G1.1-Head-A/views/gr/GR-audit.json) 另记眼球和皮肤的接触面、牙齿和口腔接触。接触面计数不能直接等同于可见穿模。唇缘和口腔内部仍有相交，尚未通过所有表情的口腔验收。
- 与 40b 相比，外眼角和内眦边界仍偏利落，皮肤较均匀，眉梢密度和眼神松弛度保留给用户审阅。发型草稿不在当前观察页展示。带发测试、完整双显卡性能评估与正式交付整理待后续阶段。
- 本阶段清理了 20 份本次生成的重复编码和调试截图、4 份 Python 缓存，合计 4,053,940 字节。未删除原始工程、恢复副本、私有参考或过往验收图。

## 复现归档

完整的旧流程见[快照原文](views/G1.1-Head-A/GR.md)，如需重建请在单独副本中操作。当前代码和重建步骤见 [GR1](GR1.md)。
