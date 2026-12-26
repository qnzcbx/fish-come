# 陈彦然 · K2 原版

[A、C 头身对比](../ABC/review.html)　·　[独立 K2 工程](K2-185-GNM.blend)　·　[K0 母版](../models/J6-R10/H11-Master.blend)　·　[原始头模](head/README.md)

这里保留的是原版 K2，含拟合后精修的脸、原有发型、骨架和动作。新接入 A、C 原头的四套静态模型在 [ABC 工程](../ABC/ABC-185.blend)。[前后面部对照](../ABC/boards/05-Why.jpg)解释了原版 K2 和新 K2-C 的区别。

原版 K2 在 A 姿高 1850 mm，垂臂时因腿轴变化为 1856.79 mm。新四组以垂臂时 1850 mm 为准。独立 K2 共 88 根骨骼，身体有 33 个形态键。19 帧均已重新打开并[核对顶点](checks/reopened.json)和[附件](checks/attachments.json)。骨骼和姿态修正按指定帧求得，任意姿态下的穿插仍需检查。

| 帧 | 内容 |
|---|---|
| 1–3 | A 姿、站立、垂臂 |
| 4–8 | 前伸、抬臂、屈肘、旋腕、看表 |
| 9–11 | 坐姿、阅读、坐姿看表 |
| 12–16 | 半眨眼、闭眼、微笑、浅笑、张口 |
| 17–19 | 左看、右看、低头 |

| 原版 | 正面 | 斜前 | 微笑 | 静态 A 姿 |
|---|---|---|---|---|
| K0 | [图](renders/K0-heroC0.jpg) | [图](renders/K0-heroC1.jpg) | [图](renders/K0-heroC2.jpg) | [GLB](webdata/K0.glb) |
| K2 | [图](renders/K2-heroC0.jpg) | [图](renders/K2-heroC1.jpg) | [图](renders/K2-heroC2.jpg) | [GLB](webdata/K2.glb) |

[技术记录](RESEARCH.md)　·　[身体测量](measure/README.md)　·　[局限](ISSUES.md)　·　[复算](REPRODUCE.md)　·　[GNM 许可](GNM-LICENSE.txt)
