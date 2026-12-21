# 鱼来人物研究交接

## G1.1　Head-B、独立发型和材质待审

先看 [GR1.md](GR1.md) 和 [对照实验室](http://127.0.0.1:5184/experiments/character-deformation/gr/)。[Head-A](views/G1.1-Head-A/说明.md) 已和原生参数、官方绑定、脚本及观察数据一并归档并独立重开。不要从现行代码覆盖快照。保留原 G1 入口与以前的恢复副本。

工作工程为 [Head-B 无发](views/gr/G1.1-Head-B.blend) 和 [Head-B 带发](views/gr/G1.1-185.blend)，第 10 帧 F12。编辑 GR.Guides 后使用 gr/export_guides.py 和 gr/hair.mjs --from-guides。自制发束独立于原生预览。观察页 A / B 为无发同机位，四个宽度档基于 A，最终 B 另有角度、褶皱与材质改动。

继续审阅 40b 外眦、眉峰和下睑过渡，40d 发梢疏密、耳上与后颈收口。口腔和闭唇仍有交叠。道具图是独立头颈回归，不能用来证明完整桌椅与手部接触。不要将本机研究资产直接接入正式游戏。

## G.1　2026-12-20

先看 [G1.md](G1.md) 和 [G1 实验页](http://127.0.0.1:5184/experiments/character-deformation/g1/)。以 views/g1 内的 G1-185-Groom.humanoit、G1-185-Official.glb 和 G1-185-Fit.blend 为准。第 0 帧是绑定，第 2 帧为自然站立，第 7 帧检查坐姿。旧 G 标签仍用于 GPU 蒙皮，F185 和 F180 仍是对照。

原生工程的发型由本机 Humanoit Hair Studio 制作，按编辑器标记仅作非商业研究。未安装 SAFE-Hair。官方身体 GLB 在制作发型前由用户导出。Blender 的形态键、手部精修、展示裤和观察页的发片分别管理。私人文件全部本机忽略。独立后台构建和验收，避免在使用中的 Blender 场景批量导入或清理。当前阶段停在美术验收，不自动开始下一阶段。

## F.1–F.5　2026-12-20

先读 [F 的验收结果、局限和许可](F.md)。起点 `7f87f92`。旧记录中「未导出」是 E 阶段的状态。F 阶段用户已在官方界面自行导出匹配的两份 A 姿绑定，后续本机使用不需要再点协议。不更改正式入口或引擎。不要把受限模型、截图、系统凭据或私人视频放进 Git。

### 后续动作的检查顺序

按用户反馈，改动作前先找相关解剖或运动研究和真实动作，区分放松、过渡和发力时的帧。记下时间、视角和能看清的特征。衣物先核对纤维性质、实穿图和同类实现，再从肩、袖窿、前襟和裤缝的受力方向开始适配。保存来源链接与观察，私人参考仅在本机查看。

在 Blender 对照第 0 帧与动作实验室等比例侧面，检查腿长、脚底、骨盆和锁骨。关掉成衣观察彩绘体表，再开成衣和腕表。正、侧、后分别看，包含起始、中间和落稳的帧。判定接触时同时测左右臀部、座面和可见衣物。肌肉和布料效果、三角形相交、骨点误差分别记录。见 [F 的动作和衣料笔记](F.md)。

### 直接查看

本机已有文件时只需两个进程。在项目根目录启动，已运行时不要重复开。Blender 和编辑器 UI 均可关闭，5869 服务需要本机授权安装、数据和历史项目。

```powershell
pnpm exec vite --host 127.0.0.1 --port 5184 --strictPort
# 另一个终端
node experiments/character-deformation/local-h185.mjs --serve
```

- [31 E / H / F 站姿侧面](http://127.0.0.1:5184/experiments/character-deformation/?shot=neutral) · [31 自然垂臂](http://127.0.0.1:5184/experiments/character-deformation/?shot=arms) · [垂臂成衣](http://127.0.0.1:5184/experiments/character-deformation/?shot=arms&cloth) · [站立、坐下和起身](http://127.0.0.1:5184/experiments/character-deformation/?shot=settle&play) · [32 坐姿与成衣](http://127.0.0.1:5184/experiments/character-deformation/?shot=sitting) · [33 同桌回放](http://127.0.0.1:5184/experiments/character-deformation/?shot=linen&play)。图 31 的垂臂、站坐起身和图 32 支持 `&height=180`。站坐起身的三台相机共用一次求解，可追加 `&cloth` 看成衣，或直接看[六秒成衣回放](views/f/standing-sitting.mp4)。图 32 追加 `&paint` 或 `&cloth` 切换单一侧视，默认并列同帧的成衣和贴身姿态。
- [图 30 近读与搭腿](http://127.0.0.1:5184/experiments/character-deformation/?shot=closeRead) · [侧面播放](http://127.0.0.1:5184/experiments/character-deformation/?shot=closeRead&side&play) · [阅读眼位](http://127.0.0.1:5184/experiments/character-deformation/?shot=closeRead&eye) · [贴身网格](http://127.0.0.1:5184/experiments/character-deformation/?shot=paint&grid) · [E / F 衣领](http://127.0.0.1:5184/experiments/character-deformation/?shot=collar)。图 30 可暂停在俯视、侧面、眼位和搭腿四个画面。图 29 和图 30 的 F 默认是贴身彩绘，保持同一时刻可在顶栏切换彩绘、网格和成衣。网址可加 `&cloth` 或 `&grid`。[四视图](views/f/close-reading.jpg) · [搭腿回放](views/f/close-reading.mp4) · [材质切换检查](views/f/paint.json)
- [图 29 同桌连续动作](http://127.0.0.1:5184/experiments/character-deformation/?shot=readingTea&play) 用同一桌椅和书、杯、壶演示读书、倒茶、饮茶及翻页。[伏案俯视](http://127.0.0.1:5184/experiments/character-deformation/?shot=readingTea&over) 从两手轻搭左右下角开始。正文可见，取壶、端杯和正翻共用右手落点，反翻由左手完成。看[俯视与第一人称对照](views/f/desk-rest.jpg)。追加 `&height=180` 切换体型，`&quad` 打开四视图，`&eye` 切到第一人称。侧栏可直接跳到 8 个时刻。需要换角度时点「自由」，拖动画面后再按这些时刻对比，摄影机位置会保持不变。 [六帧](views/f/reading-six.jpg) · [全程](views/f/reading-tea.mp4) · [跨动作检查](views/f/desk.json)
- [腕表](http://127.0.0.1:5184/experiments/character-deformation/?shot=fitWatch) 可切换「表盘」「表带侧面」「表扣」。[腕表特写](views/f/watch-fit.jpg) · [成衣](views/f/cloth-fit.jpg) · [网格检查](views/f/fit.json)。动态适配在浏览器运行，旧 Blender 母版只留原端杯预览。
- [坐稳取壶](http://127.0.0.1:5184/experiments/character-deformation/?shot=readPour&play) 支持追加 `&height=180`。0 秒读书，1 秒握壶，2 秒提起，3 秒倒水，5 秒放回。点击单机位退出四视图。 [离线视频](views/f/reading.mp4)
- [三人同框](http://127.0.0.1:5184/experiments/character-deformation/?compare=EHF&shot=tea&match=surface&play) · [全权重/四权重/回导](http://127.0.0.1:5184/experiments/character-deformation/?compare=WPF&shot=tea&match=joint) · [180 成衣](http://127.0.0.1:5184/experiments/character-deformation/?compare=EF&height=180&match=surface&shot=extend&cloth) · [手指重定向验收](http://127.0.0.1:5184/experiments/character-deformation/?hands&shot=pageHand&cloth)。
- 手部预设包括 `rodHand`、`cupHand`、`pageHand`、`penHand`、`swipeHand`。选择「第一人称」看自然视野，「眼位看手」以眼睛为原点追手。「自由」可旋转缩放。H 来源限 185。加入 F 的接触对照共享场景布置。
- [F185.blend](views/f/F185.blend) · [F180.blend](views/f/F180.blend) 可直接在 Blender 打开。0 帧看绑定，37 帧看端杯骨骼预览。Outliner 中恢复「04 · 服装」内对象的眼睛可见性。「05 · IK 目标」与对应骨约束默认关闭。「06 · 导入附件」里的原短裤另存。手工修改母版前另存，重建命令会覆盖同名母版。

### 缺失文件时重建

1. 在本机恢复 `%LOCALAPPDATA%/Humanoit/research/H185-fit.humanoit`、Companion 数据和匹配源码。用官方界面由使用者处理协议。保持同一项目参数，动画绑定、A 姿、全权重和 Portable 分别放到实验目录 `views/f/H185-animation.glb` 和 `views/f/H185-portable.glb`，核对 [原始大小与 SHA-256](F.md)。不要用静态快照、第一份不匹配的导出或从浏览器临时目录猜测的其他 UUID。
2. 使用 Blender 5.2.6、Node、pnpm、本机 Python 3.10 的 NumPy / SciPy、Playwright Chromium 和 FFmpeg。依赖未装时在项目根目录执行 `pnpm install`。已有 `models/D*.glb`、`models/E*.blend`、`models/E*.glb` 及游戏基础资产是输入。
3. 以下从项目根进入实验目录，首次只构建 185。离线已有 `handcraft/motions.bin`、LICENSE、NOTICE 时跳过下载。需要研究手部原件才加 `--preview`，脚本只取固定版本已列哈希的文件。

```powershell
Set-Location experiments/character-deformation
$blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
python -B pack_hands.py
python -B audit_f.py views/f/H185-animation.glb views/f/H185-portable.glb
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P build_f.py -- 185
python -B verify_f.py compare
# 对照合格再制作第二体型
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P build_f.py -- 180
python -B audit_f.py views/f/F185.glb views/f/F180.glb models/E185.glb
# 可选，写出当前接触解对应的 25 个母版姿态。加 clip 重建时会覆盖相应文件。
python -B verify_f.py bake
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P build_f.py -- 185 clip
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P build_f.py -- 180 clip
# 可选，核验两份 Handcraft 源动作
python -B pack_hands.py --preview
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P handcraft_view.py
```

4. 双服务运行时依次验收。输出在 `views/f/`。脚本覆盖同名测量和截图，保留对比时先另存所需 JSON。双显卡按 `gpu` 字段判断实际使用的设备，不能只凭启动参数。计时不与截图、编码或构建同时跑。

```powershell
python -B verify_f.py links
python -B verify_f.py posture
python -B verify_f.py transition
python -B verify_f.py desk
python -B verify_f.py fit
python -B verify_f.py outfit
python -B verify_f.py closeup
python -B verify_f.py deskfilm
python -B verify_f.py compare
python -B verify_f.py hands
python -B verify_f.py sweep
python -B verify_f.py capture
python -B verify_f.py handcheck
python -B verify_f.py movie
foreach ($test in 'cold','performance','handperf','fitperf') {
  python -B verify_f.py $test
  python -B verify_f.py $test high
}
python -B verify_f.py repeat high
Set-Location ../..
pnpm exec tsc -p experiments/character-deformation
pnpm typecheck
pnpm build
python -B -X utf8 scripts/check.py --url http://127.0.0.1:5184/ --out experiments/character-deformation/views/f/game-regression
```

5. 桌面时间轴见 `desk-cycle.ts`，物件路径及抓放见 `tea.ts`。贴身彩绘与三厘米网格见 `body-paint.ts`。手表切面、衣物和相交检测见 `watch-fit.ts`、`fabric.ts`、`fit_audit.py`。调整姿态映射看 `native.ts`、`hand-layer.ts`，GLB 和着色器看 `runtime.ts`、`palette.ts`，衣物看 `tailor_f.py`。表面压入和目标误差分开检查。新动作先复测 E / F 的手脚与视线，再看第一人称和成衣。下一轮优先隔离可发行的修正器，补足袖口、极限伸腿及物件接触测试。若不能独立部署，继续用 E 的自有绑定重做局部肩带与后腋修正。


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
