# 鱼来人物研究交接

2026-12-20，C.1–C.3 已从暂停点恢复，当前推荐候选 D 仍隔离在 experiments/character-deformation/。基线为 a50f480。未经迁移，不改正式游戏，不自动提交、推送或打标签。查看[任务原文](../../tasks/05-research-C.md)、[实验报告和复现命令](README.md)、[参考记录](sources.md)与仓库 AGENTS.md。

## 从当前成果接手

- 从项目根目录运行 `pnpm exec vite --host 127.0.0.1 --port 5184`，打开[实验室](http://127.0.0.1:5184/experiments/character-deformation/)。已有模型可以直接使用。首屏复现 185 cm 站立取机 1.007 秒，第二个按钮是坐姿看表 1.200 秒。先看左 C、右 D，再用「动作 × 形变」分离动作解与网格差异。
- 输入母版为 [C185](models/C185.blend) 和 [C180](models/C180.blend)，A 来自项目既有的 art/figure/angler.blend 与 artifacts/05-A-R6/body-variants/tall.blend。旧 B 由历史版本保留，当前生成器及页面均已移除它。用 `git show a50f480:experiments/character-deformation/build.py` 可以查历史制作方法。
- 本轮源文件为 [D185.blend](models/D185.blend)、[D180.blend](models/D180.blend)，运行时为 [D185.glb](models/D185.glb) 和 [D180.glb](models/D180.glb)。它们是本机未提交资产，注意保留。重建只由 [build.py](build.py) 完成。手工改动先另存，不能只在 Blender 中直接导出覆盖 GLB，脚本还会处理姿态法线。
- [pose.ts](pose.ts) 负责扭转分配、形态、座面和单关节测试。[motion.ts](motion.ts) 负责时间、躯干和肩臂协调、触屏净空。[studio.ts](studio.ts) 负责共用采样器、多画面、角色切换和着色器。[main.tsx](main.tsx) 与 [style.css](style.css) 为界面。继续复用 src/lab/figure/session.ts、src/character-core 与 src/characters/game 的控制器。
- [audit.py](audit.py) 重读源网格和 GLB，[seams.py](seams.py) 查材质交界。[measure.ts](measure.ts) 与 [verify.py](verify.py) 在 Chromium 实拍并覆盖更新 [views](views/)、[接触](contacts.json)、[动作](motion.json)、[集显](metrics.json)、[独显](metrics-high.json)。私有素材只用于本机观察，未引入外部网格或动画，不要提交抽帧。验收图按现有忽略规则本地保留。
- 控制热负载，浏览器性能测试、Blender 后台重建和正式场景回归分开运行。Vite 下运行完整游戏回归时避免修改源文件触发页面重载。

## 暂停点及后来完成的部分

暂停前已看用户的手 1–3、两张问题截图及 23–26、28–30 号图，解码真人前臂视频 383 帧，检查 4.3–5.5 秒。已完成双肘第一次重排、初步半角和权重、形态法线与两轮 Blender 导出。重启后又观察新增上身视频全部时段及公开弯举片段，结合 Blender MCP 和 Three.js 对照迭代。最终抽帧、工作图和临时诊断文件未作为资产保留。

肘部环状隆起来自重复姿态补偿与扭转分布。材质交界顶点相符。后续完成深屈曲切线、膝窝及坐姿受力、衣物联动、单侧肩部、动作协调、独立四格、连续测试、运行时形态读取优化。触屏原版本在点击瞬间对准，接近和撤回时会穿面。新动作在手机坐标中提前调整左手目标，屏幕和道具保持不动。固定时刻与连续画面的区别在 [触屏动图](views/seatTap.webp) 和 [接触记录](contacts.json) 中可检查。

## 坐姿专项

- 另看 28 号落座、29 号伸膝视频、圈图及本地腿部照片。实验室「坐姿取机 · 侧面」「圈图 · 右膝」均为 185 cm、1.200 秒。动作菜单另有落座起身、坐姿伸腿，选侧控制主动腿。比较[圈图前后](views/knee-fix.jpg)和[坐姿专项前后](views/before-after-side.jpg)。两者的左列取自不同的历史时点，均保留原始浏览器结果的对照，无需常驻中间模型。
- [support.ts](support.ts) 处理骨盆承重、双脚、膝向和掌根目标，[surface.ts](surface.ts) 计算腿面及指端间隙。[seating.ts](seating.ts) 生成[两种身高坐姿扫描](seating.json)，可用 verify.py 的 seating 子命令单跑。肩、肘、髋、腿与穿衣共用一套版本，仍只有 A、C、D。
- 先看[真实 Blender 视口](views/blender-thigh.jpg)，再看[落座](views/settle.webp)和[伸腿](views/extend.webp)。膝侧的对角线与坐姿校正越界有关。在 build.py 的 leg_profile 中，不能由股骨权重反推髋部范围，膝关节同样会出现低股骨权重。audit.py 新增双膝受力形态隔离检查。
- 为节省空间，验收图只保留稳定文件名。verify.py 可复拍 A/C/D 及动态对照。before-after 系列、knee-fix 和 Blender 留证是历史采样，重新运行脚本不会伪造旧状态。

## 后续优先级

1. 在 135°–145° 极限屈肘叠加内外旋，复查肘窝折痕和袖口。针对高举复合轴转补较少的方向样本，避免增加所有网格的常驻通道。肩窝仍有浅凹，搭膝时手指与膝面有局部间隙。
2. 继续检查坐姿触屏的大幅往返和道具边缘。现有指尖检验只遍历食指末节主权重顶点，未做所有手指和三角形的连续碰撞。控制器接触位姿对齐也不能证明纸边完全无交叠。
3. 若后续要评估进入游戏，先做可见性分区和常驻数据检查。MX330 单人物短测无法代表高温下长时间的完整场景，也不能据此确认 2 GB 余量。当前先保留实验入口。

## 本机 Blender MCP

已安装上游 [MCP for Blender](https://github.com/ahujasid/mcp-for-blender) 发布包 2.6.7，使用本机 Python 3.10.10 虚拟环境和 Blender 5.2.6 LTS，插件 2.9，协议 22。没有改项目依赖。用户级 `~/.codex/config.toml` 的 blender 条目走标准输入输出，指向 `%LOCALAPPDATA%/MCP-for-Blender/venv/Scripts/python.exe`。Blender 端在 `%APPDATA%/Blender Foundation/Blender/5.2/scripts/addons/blender_mcp.py`，随 Blender 图形界面自动启动，仅监听 127.0.0.1:9876，禁止远程，遥测同意项关，服务环境 DISABLE_TELEMETRY=true。启用脚本安全检查与本地工具白名单，用户环境 BLENDERMCP_NO_UPDATE_CHECK=1。云端生成和在线素材搜索未开放。

Codex 及 Blender 的原配置备份位于 `%LOCALAPPDATA%/MCP-for-Blender/backup-before-install/`。重启后本会话已能读取场景、用受限 Python 操作模型、分别检查权重和骨架，以及通过 look 读取真实视口。已将实验室的关节变换传回 D185 检查。保留[肘部白模](views/blender-elbow.png)、[肘部四边形](views/blender-wire.png)、[ElbowR 权重](views/blender-weights.png)、[膝部](views/blender-knee.png)。这些是本机视口留证，verify.py 只重新生成浏览器图。连接前核对正在响应的文件和未保存状态，勿覆盖正在编辑的工程。
