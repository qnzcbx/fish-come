# 鱼来人物研究交接

## E.0–E.5　2026-12-20

本轮起点 `797fda5cda6ab389cfe4cb26aed81f16d1dacbbb`。完整任务见 [05-research-E](../../tasks/05-research-E.md)。先看 [README](README.md)、[E 研究结论](E.md)、[资料与许可](sources.md)。D 是稳定基线，E 是隔离候选。未改正式游戏、未提交或推送。

- 可编辑文件为 [E185.blend](models/E185.blend)、[E180.blend](models/E180.blend)，浏览器加载 [E185.glb](models/E185.glb)、[E180.glb](models/E180.glb)。源文件保留绑定和形态键，动作在运行时求解。[build_e.py](build_e.py) 使用 D 母版与 [build.py](build.py) 的通用函数。**不要单独运行 build.py 覆盖 D**。C 用于重放 D 四权重裁剪前的原始影响及复查历史膝关节。
- 最新追查点为用户文件 `tasks/assets/腋间的缝.png`。点击「腋间 · 背侧」，默认 185 cm、1.200 s、原动作、柔光。[E 修改前后](views/e/axilla-fix.jpg)保留了当时版本的视觉基线，重跑 capture 不覆盖。两种高度共用局部过渡带，避免重新叠加旧前伸键和肌腹位移。
- [verify.py](verify.py) 只生成 E 的验收结果。数据为 `e-*.json`，本机截图在 `views/e/`。原 C/D 的 JSON 和顶层图片保持原状。H 图片留在本机研究目录。原版 C/D 验收程序见起始提交。
- 后续优先看上臂前举时的局部拉伸、深屈肘斜光、快速触屏的速度和成衣右掌支撑。下一轮建议只动拉伸最高的边环，在三张固定机位及两种高度下盲比。保持四权重，暂缓全身减面和正式迁移。

### 启动

在 fish-come 根目录运行。已有服务无需重复开。D/E 浏览不需要 H、Blender 或 MCP。

```powershell
pnpm exec vite --host 127.0.0.1 --port 5184 --strictPort
```

[实验室](http://127.0.0.1:5184/experiments/character-deformation/) 使用原控制器作为目标。可选的 H 对照服务在另一个终端运行 `node experiments/character-deformation/local-h185.mjs --serve`，仅接受本机实验室的源。换端口可另设 H185_ORIGIN。服务读取本机已安装的数据包和 `%LOCALAPPDATA%\Humanoit\research\H185-fit.humanoit`。页面按需加载，切出 H 时释放资源。无需额外导出。

### 重建和验证

使用 Blender 5.2.6、项目依赖、本机 Python 的 Playwright、Chromium 和 Pillow。只验收已生成模型时跳过 build_e.py。生成前请另存手工修改的 E 文件。fixtures 生成临时姿态供 Blender 比较，运行 weight_study.py 后可以清理。

```powershell
$lab = 'experiments/character-deformation'
$blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
$site = 'http://127.0.0.1:5184'
& $blender -b --factory-startup -t 2 --python-exit-code 1 -P "$lab/build_e.py"
python -B "$lab/verify.py" $site fixtures
& $blender -b --factory-startup -t 2 --python-exit-code 1 -P "$lab/weight_study.py"
python -B "$lab/seams.py" --e
python -B "$lab/verify.py" $site capture
python -B "$lab/verify.py" $site stitch
python -B "$lab/verify.py" $site contacts
python -B "$lab/verify.py" $site seating
python -B "$lab/verify.py" $site sweep
python -B "$lab/verify.py" $site sweep 180
python -B "$lab/verify.py" $site films
pnpm exec tsc -p $lab
pnpm typecheck
```

下一组前三条需要 H 本机安装。后四条可略去 withH 只测 D/E。计时串行运行，核对输出中的设备名。

```powershell
& $blender -b --factory-startup -t 2 --python-exit-code 1 -P "$lab/tapes.py"
python -B "$lab/verify.py" $site native
python -B "$lab/verify.py" $site hfilms
python -B "$lab/verify.py" $site metrics withH
python -B "$lab/verify.py" $site metrics high withH
python -B "$lab/verify.py" $site metrics repeat withH
python -B "$lab/verify.py" $site metrics high repeat withH
python -B "$lab/verify.py" $site paired
python -B "$lab/verify.py" $site paired high
```

### Humanoit 原生编辑器与 MCP

上游独立安装于 `%LOCALAPPDATA%\Humanoit\source`，Node 22。工程名 H185。已在隔离浏览器里验证配对、命令调用、参数读写、工程保存和视口截图。原 Codex 设置备份留在本机 Humanoit 根目录，勿上传。新工具未出现时手动重启 Codex。仅使用实验室不需要重启。保留原 Blender MCP。

若需要在重启后使用编辑器，进入安装的 source 目录，在独立终端分别运行 `node companion/main.mjs` 和 `node scripts/start-editor.mjs`。两个终端均使用 HUMANOIT_HOME 指向安装根目录内的 data，HUMANOIT_PACKAGES_ROOT 指向其下的 PrivateAssets/Companion/Packages。原生对照页本身不依赖这两个服务。

待 [编辑器](http://127.0.0.1:5848/editor) 就绪，从项目根目录运行 `python -B experiments/character-deformation/open_h185.py` 打开配对过的浏览器配置。必要时选择已有 H185 工程。Companion、编辑器和只读对照服务分别使用本机 5868、5848、5869 端口。用户授权本机原生研究，选择跳过额外的 Unreal Engine 导出协议，**未导出受限 GLB**。

---

## 历史交接 C.1–C.3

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
