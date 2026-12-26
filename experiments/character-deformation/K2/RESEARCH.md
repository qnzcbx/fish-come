# GNM v4.0 在《鱼来》中的技术验证

本次在 Windows 本地实跑 Google 的 Body、Head 和 Head Prediction。原生求值、独立参数求解、局部形态键和动作补偿四个阶段分别落盘。完整的[头部拟合记录](head/README.md)、[量测与形变](measure/README.md)和[原头装配](../ABC/README.md)与本报告一起阅读。

## 版本、来源与范围

- 使用 [Google/GNM 源码](https://github.com/google/GNM/tree/69a73d4e70c0daacdb2af9e71cc8e52260868781)，提交 `69a73d4e70c0daacdb2af9e71cc8e52260868781`，本地位于项目 `.cache/gnm/src`。本次读取的 pyproject 包版本为 3.0.0，权重版本为 4.0。直接导入仓库模块。未安装完整的 Notebook、TensorFlow 或 Mitsuba 环境。
- [官方主页](https://google.github.io/GNM/)划分 Shape 和 Prediction。[Body 演示与公式](https://google.github.io/GNM/body/index.html)把身体标为预览版，当前缺训练出的姿态修正。[XR Blocks Head](https://xrblocks.github.io/docs/samples/GNM-Head/)展示独立头与语义调节，未向演示站上传设计图。
- [Body 与 Head 官方权重](https://huggingface.co/google/gnm-v4/tree/8d61589a34a9d2edbaf29a36bf280421f3aab632/v4_0)来自同一修订。两份 NPZ 已用官方 [SHA-256 清单](https://huggingface.co/google/gnm-v4/blob/8d61589a34a9d2edbaf29a36bf280421f3aab632/v4_0/checksums.sha256)核验。[GLR](https://huggingface.co/google/glr-v4) 和 [GMR](https://huggingface.co/google/gmr-v4) 的具体修订及摘要见 [download.py](head/download.py) 和 [cache-manifest.json](head/cache-manifest.json)。
- Google 源码与上述模型卡标注 Apache-2.0，见 [LICENSE](https://github.com/google/GNM/blob/69a73d4e70c0daacdb2af9e71cc8e52260868781/LICENSE)。本地保留[许可副本](GNM-LICENSE.txt)。Three.js 打包许可另见 [THREE-LICENSE](../ABC/web/THREE-LICENSE.txt)。D7、Humanoit、人物设计板、发型与衍生几何沿用项目原有授权边界，本次仅用于本机实验。没有把 Google 许可套用到角色原件。
- CPython 3.12.16，独立环境。NumPy 2.5.5、SciPy 1.18.1、ModernGL 5.13.0、Pillow 13.0.0。[基础环境清单](requirements.txt)和[预测依赖](head/prediction-lock.txt)分离。LiteRT 2.5.0、JAX 0.12.2 走 CPU。Blender 5.2.6 LTS，构建 7ff2de0bb2c1。浏览器为本机 Playwright 启动的 Chromium。

## 读取和前向计算

核对 [Shape](https://github.com/google/GNM/tree/69a73d4e70c0daacdb2af9e71cc8e52260868781/gnm/shape) 的 `gnm_shape_specs.py`、`data/versions/gnm_specs.py`、`gnm_factory_mixins.py`、`gnm_numpy.py`、`gnm_xnp.py`、`gnm_common.py`、`gnm_deformation_rig.py`。变体 BODY、HEAD、OPENXR_HEAD 与存档版本分开。读取本地 NPZ 时校验字段，重建 deformation_rig 五个数组。NumPy 类指定数组后端并计算面积加权法线，共享前向逻辑主要位于 gnm_xnp。零参数示例见 [lab.py](lab.py)，按 [Body Quick Start](https://github.com/google/GNM/blob/69a73d4e70c0daacdb2af9e71cc8e52260868781/gnm/shape/README_BODY.md) 改用本地同版文件。已真实导出缓存 `gnm_body.obj`。原始 Y 极值为 0.258 与 1708.350 mm，裸高 1708.092 mm，A 姿，右手系、米，+X 人物左、+Y 向上、+Z 正前。

1. 身份向量乘顶点身份基并叠加模板，再加表情基。关节绑定位置单独由关节模板及身份基产生。Body 实测 352 维身份，用 `gnm_utils.region_to_component_indices_map` 查得 skel 61、body 100、face 100、teeth 80、hand 8、eyes 3。骨长输入是轴向相对增量，乘 `skeletal_pca_mapping` 才能把标准潜变量变为相关骨长。固定骨架分量不驱动普通关节，眼位随部分身份基协同改变。
2. 控制量为 64 个骨轴局部旋转向量和 3 维根平移，合计 195 个自由度。局部轴角以弧度表达，用模板朝向 B 将旋转向量变换到世界对齐的局部框架，再沿父子关系求前向运动学。身体没有额外神经修正层。
3. 88 条蒙皮变换包含 64 条控制行及 24 条辅助行。对旋转四元数的向量部在长轴投影，求二倍反正切得到轴向 twist。上臂、大腿近端去除自身扭转，前臂和小腿分别由手与足驱动。每段额外三行按 0.25、0.5、0.75 分配。辅助行共享近端轴心，分布来自权重。纯 180° 摆转附近分解可能不稳定，本次动作没有验证该极限。
4. 按每个变形关节的绑定枢轴减去局部原点，再用世界变换与权重线性混合。88×37105 权重逐点和相对 1 的最大偏差为 1.79×10⁻⁷。官方关闭辅助骨的对照通过 `without_helper_joints()` 计算，固定同一组身份、表达、输入骨旋转与根平移。
5. 37,105 顶点、37,000 四边面、74,000 三角面，53 个具名分组。完整工程按面角使用 quad_uvs_udim，1001 皮肤含手头，1002–1005 左右眼内外层，1006 齿龈，1007 舌头。GNM 贴图以顶点色为主。保留 UV 是为了后续绘制，未套用 Humanoit 的皮肤 UV。结构与清单见 [official.json](checks/official.json) 和 [rig.npz](data/rig.npz)。

## 185 cm 身体求解

K0 首次采样取自 J6-R8 第 141 帧的完整 Fitted body。复算改用 [H11 单衣母版](../models/J6-R10/H11-Master.blend)中同一帧的完整人体。出版链、H4 历史原件、J1-02、D7 与后续修正的依据见[来源核对](measure/README.md)。K0 只读取姿势和表情。量测和渲染均未把 H4 初始导出当作 K0，未在不同拓扑间按顶点次序复制。

[solve.py](solve.py) 先估计左右肩、肘、腕、指根、髋、膝、踝及足的长度与比例。以官方骨骼映射列范数作为尺度，对相关方向与边缘标准差同时惩罚。每轮固定当前头顶、足底活动点，按模板基求导，身高残差使用 0.12 mm 的权重尺度。先只解 skel，再联合 body 和 hand。三角边与实际骨段垂面相交，计算四向后扩展到十二向的轮廓支持距离，超大残差降权。该线性化忽略本步截面边参数变化，每轮重取交点。腹部等横截面去除不同母版前后原点的偏差。肩宽、胸宽、腰、骨盆、颈及颅宽加入按设计比例选择的软约束，尤其参考 41d 的肩宽和 41e、41f 的肌肉轮廓。设计图仅作为视觉与比例先验，没有把插画文字直接当成量尺。各骨长标准分与 PCA 分量施加 ±3 边界，结果见 [迭代记录](checks/solve.json)。求解时的轮廓估计与最终三角交线周长定义不同，正式比较只用 [A 姿](measure/metrics.csv)及[垂臂](measure/metrics-rest.csv)。

## 独立 Head 与 Body

[Head 说明](https://github.com/google/GNM/blob/69a73d4e70c0daacdb2af9e71cc8e52260868781/gnm/shape/README_HEAD.md)与[兼容性章节](https://github.com/google/GNM/blob/69a73d4e70c0daacdb2af9e71cc8e52260868781/gnm/shape/README_BODY.md#compatibility-with-gnm-head)分别定义 253 维独立身份与 Body 的残差身份。阅读了 Head、Semantic Sampler 和 [Prediction Notebook](https://github.com/google/GNM/blob/69a73d4e70c0daacdb2af9e71cc8e52260868781/gnm/prediction/demos/gnm_prediction_demo.ipynb)。实际运行使用独立脚本。单帧预测、同人多图、时序跟踪、OpenXR 转换属于不同路径。本次运行同人多图。详见[两种拟合器和 A/B/C 留出检查](head/README.md)。

- [mapping.py](mapping.py) 在标准模板上按鼻区平移粗对齐，对每个连通部分寻找可信边，然后按有向四边面传播一一对应。直接取 Body 的 head 分组升序，只有 5,355 个索引位置一致，粗配平移后平均误配 75.17 mm。重排后 17,821 个唯一顶点覆盖全部 17,662 个四边面，逐维比较 383 个表情基的最大差为 0。见[验证](checks/correspondence.json)和[映射](data/head-to-body.npy)。
- [unify.py](unify.py) 选本地 C 的中性几何，采用 1.015 等比配准，按鼻根定位、允许毫米级整体平移补偿。以眼、口、下颌和面罩等区域加权，正则化重解 Body face、eyes、teeth。1.05 的试配使面罩 RMS 约 4.35 mm，残差受头颅大尺度牵制，收至 1.015 后为 2.97 mm。补偿脊柱第二段以维持精确身高。Body 的身份始终由本模型产生。[转移记录](checks/transfer.json)保留对齐、分区和 68 点值。
- 静息单独求表情，使上下唇接近、眼裂约 8.35 mm。A 姿 `raw` 是绑定空间零表情，`v` 是脚底置零的实拍表情。语义采样器在该提交只注册 V3 解码器。按官方 Head 说明，V3/V4 共享表情基。用它提供微笑、眨眼和张口先验，最后在实际 V4 顶点上根据 68 点的重心位置重新标定强度。转眼与低头用关节旋转。
- [poses.py](poses.py) 读取 K0 对应关节的世界方向，解上肢最短弧与掌面坐标，脊柱与头颈分配俯仰。脚掌保持中立，手指保留 GNM 绑定曲度。两套骨架的 A 姿肘角不同。垂臂后腿轴改变带来 6.79 mm 身高增加，未将人物重新缩放。已记录各姿势的实际方向误差。

## 精修与外观

旧 K2 以 [C 原头](../ABC/originals/07-C.glb) 为拟合目标，计算 [sculpt.py](sculpt.py) 的绑定形态。所有改动都保持原有顶点、四边面与蒙皮顺序。在 Blender 中按相对形态键组织，13 个 C 键默认值为 1，调到 0 即撤销该层。多层在同一顶点上可叠加。下表是每个键内单点最大欧氏位移，不能把各峰值相加当成最终顶点位移。[增量](data/sculpt.npz)和[分区记录](checks/sculpt.json)可供复核。

| 形态键 | 目的 | 峰值 mm |
|---|---|---:|
| C01 Jaw and throat | 向联合头颏下和喉部轮廓靠近，消除 颈前堆积 | 18.61 |
| C02 Eyes and bridge | 恢复眼眶、眼球和鼻根相对位置 | 2.84 |
| C03 Ear and temple | 校准耳前后位置与颞部 | 7.25 |
| C04 Midface and skull | 保留联合头面中、后脑体积，颅顶和颈根渐减 | 12.91 |
| C05 Canthus | 外眼角轻提，扩大眼裂横向跨度 | 2.37 |
| C06 Nasal dorsum | 收鼻翼，延续鼻背，下眼睑向前颧减凸 | 1.46 |
| C07 Lips | 调整口角、唇珠和唇缘前后关系 | 1.46 |
| C08 Jaw contour | 收下颌侧缘，适当后移颏前 | 2.35 |
| C08 Chin length | 首轮头高偏小，颏部下移，向唇部递减 | 4.50 |
| C09 Neck | 收颈侧、理顺颏下至颈前 | 2.91 |
| C10 Shoulder chest | 增加肩外轮廓、胸肌体积及锁骨下落差 | 2.49 |
| C11 Waist pelvis | 补臀后、收束腰髋过渡 | 5.64 |
| C12 Thigh and hand | 收大腿围、增掌宽 | 4.03 |

联合中性 Head 配准后，面罩 RMS 从雕刻前的 2.97 降到 K2 的 1.93 mm，鼻区从 2.22 降至 1.16 mm。上唇从 2.11 变成 2.28 mm。K2 最后一轮为修正头身比放低下颏，颏区到独立头的 RMS 仍为 4.63 mm。这里比较的是中性头几何，不能据此推断对设计图的像素误差。

[look.py](look.py) 将 D7 发卡、发丝和单根眉毛重定位。13 组曲线约抽取 1/20 生成低密度带状发丝，用 [details.py](details.py) 收束挡眼的发梢。发卡沿用项目透明遮罩，所有版本采用同一套整理过的展示发型。K0 身体顶点未改。K0 使用原肤色、眼色的顶点采样并调色。K2 使用独立顶点色、棕色虹膜、唇色和按上眼睑重心点构造的睫缘带，没有复制旧人物 UV 或投影参考板。比较时外观细节仍有差异，几何判断请用灰模。短裤是由每个人物体表截出的单独贴体网格，沿法线留 4.6 mm，随动作更新，未做布料模拟。

## 动作、表情与工程验证

[人体变形统计](measure/motion.csv)只比较 A 姿中心高度 500–1585 mm 的体表面片。K2 在这批姿态上按 [correct.py](measure/correct.py) 生成单独的衰减位移和局部平滑，通常限制在 19.35 mm 内，阅读髋部允许 25.35 mm。A 姿和十个身体姿势复测均为零。代价是垂臂时上臂环、深屈肘时肘环的面积减少。辅助骨本身的差异必须看 [辅助骨对照](measure/twist.json)，不能把 K2 的外部补偿归功于原生模型。

[接触复核](checks/contacts.json)按 9 个表情状态分别检查表面。K2 的上/下唇组与牙、唇与舌、舌与牙、睫缘与角膜未检出三角面相交。闭眼睫缘与皮面为 82 对。K2 半眨为 10 对。眼球和眼睑有接触与局部交叠，BVH 计数不能区分合理贴合和穿透深度。K0 缺少同定义的唇面和牙组，口部代理区域包含内壁，不拿其计数横比。K2 四组闭眼点的垂直间隙约 −0.40 至 −0.44 mm，张口中线约 6.84 mm，微笑约 1.14 mm。左右看时瞳孔组中心分别横移 +4.37、−4.37 mm。微笑唇角可见抬升，面中没有明显大幅鼓包，仍应复查睫缘厚度、双眼皮与低头时上睑接触。见 [K2 表情测量](checks/K2-expressions.json)。

[prepare_blend.py](prepare_blend.py) 对 88 条官方变形矩阵去掉绑定枢轴，按原始权重求各点蒙皮矩阵，逆解动作增量至绑定姿态。[blender_lab.py](blender_lab.py) 把米制 Y 上转换为 Blender 的 Z 上，骨骼矩阵在 19 个指定帧实际驱动网格，形态键分为静态 C、表情 exp 和姿态 fix。24 条辅助旋转采用官方逐帧结果，任意拖动控制骨并不会自动重算 swing-twist。头发与眉毛随头骨，睫缘和短裤按帧烘焙。独立 K2 重开后核对 19 帧，最大位置误差 0.00337 mm，发卡贴图已打包。见[工程回读](../ABC/audit/k2-only.json)和[附件回读](checks/attachments.json)。

## 计算成本

| 项目 | 实测 | 口径 |
|---|---|---|
| [Body 零参数](checks/official.json) | 载入 2.98 s，前向 0.045 s，536 MiB | CPU，含导出和拓扑检查的进程峰值 |
| [骨架与外形](checks/solve.json) | 2.73 s，520 MiB | 11 轮，不含首次模型载入与独立头拟合 |
| [GLR、GMR](head/README.md) | 10 图分别 6.09、28.26 s | 分进程，峰值分别为 288、5537 MiB |
| [官方多图](head/official/C.json) | A / B / C 为 196 / 239 / 201 s | 各 2000 步，JAX CPU，最大进程峰值 945 MiB |
| [本地多图](head/runtime.json) | A+B+C 共 3.79 s，约 302 MiB | 复用已完成的 GLR 缓存，求解自由度较少 |
| [代表帧 GPU](measure/gpu.json) | 专用 0，共享峰值 189.85 MiB | 1820×2380 内部缓冲，PDH 按 PID 抽样 83 次，只覆盖一次代表帧 |
| [Cycles](checks/cycles-cameras.json) | 保留 6 张 | 960×1200，20 采样，CPU，进程内渲染计时 |

峰值均为各进程测量，不能相加当成系统峰值。CPU 求解和 Cycles 未使用 MX330 CUDA。没有覆盖全部任务时段的显存曲线。权重 Body 78,725,750 B、Head 53,838,789 B、GLR 33,359,088 B、GMR 1,872,660,656 B，合计约 2.04 GB。项目 .cache/gnm 连同源码、解释器、依赖和临时产物约 3 GB。本次没有修改任何在线服务或提交人物图像。
