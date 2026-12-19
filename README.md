# 鱼来 · 临水小屋

从窗边坐姿开始，按住鼠标或单指拖动环视，单击或轻点物件互动。朝窗外空处按 **E** 起身，沿书桌后方走向房门。场景用米制建模，运行时所需资源都在仓库内。

## 正式人物

[阅读与桌椅校准](docs/05-A-R7-AB-3.md) · [阅读双视图](body-lab.html?life=next&view=reading&t=1.64) · [阅读回放与座距对照](artifacts/05-A-R7-AB-3/compare.html) · [历史坐姿持竿与放松](artifacts/05-A-R7-AB-2/compare.html?view=rod)

[前伸与抬腕专项](docs/05-A-R7-AB-2.md) · [腕表四格实验室](body-lab.html?life=standWatch&view=quad) · [前伸与看表侧面对照](artifacts/05-A-R7-AB-2/compare.html?view=chain) · [前伸与手机侧面对照](artifacts/05-A-R7-AB-2/compare.html?view=device)

[生活动作精修与实测](docs/05-A-R7-AB-1.md) · [生活动作实验室](body-lab.html?life=seatWatch) · [26 组实拍对照](artifacts/05-A-R7-AB-1/compare.html)

[R7.AB 接入与验收](docs/05-A-R7-AB.md) · [180 cm 默认](index.html?character=balanced) · [185 cm](index.html?character=tall) · [临时 R3 基线](index.html?character=r3) · [本机逐帧回放](artifacts/05-A-R7-AB/compare.html)

T 抬腕，B 取出手机，Esc 收回。两种体型共用真实桌面和世界时间。钓鱼期间临时借用旧手臂，归竿后恢复所选体型。

## 人物实验室

下列 R6 实验入口用开发服务打开。[通用核心与实测](docs/05-A-R6.md) · [双人摄影棚](character-preview.html) · [第二体型](body-lab.html?model=tall) · [真实场景负载](character-load.html?model=balanced&shot=down) · [本机浏览器对照](artifacts/05-A-R6/compare.html)

开发服务打开 [body-lab.html](body-lab.html)，可切换 R4 全身、R5 服装、两份候选及 [原版 R3](body-r3.html)。按 H 收起面板。试试 [坐姿持竿](body-lab.html?pose=9&view=8) 和 [第一人称低头](body-lab.html?pose=9&view=14&clean)。

[肩颈与动作精修](docs/05-A-study.md) · [半身前伸](body-lab.html?pose=1&view=40&clean) · [外展四视图](body-lab.html?pose=2&view=33&clean) · [肩背俯视](body-lab.html?view=28&clean) · [本机精修对照](artifacts/05-A-study/compare.html#12)

[人体与动作](docs/05-A-R4.md) · [服装与实测](docs/05-A-R5.md) · [离线重建与授权](docs/05-A-R4-assets.md) · [本机实拍对照](artifacts/05-A-R5/compare.html)

## 鱼类实验室

开发和生产预览均可进入 [fish-lab.html](fish-lab.html)。选择鲫、鲤、麦穗鱼、日本鱊或泥鳅，拖动旋转，滚轮缩放，Shift 加拖动平移。同步对照上排原资产、下排精修，也能切换到 LOD 0 与 2。个体差异可切到实际体长。群游测试提供 1 至 200 尾的同种或混合批次。

鱼类按需加载，小屋尚未启用鱼群。详见 [04.A 实现与验收](docs/04-A.md)、[配布目录](docs/04-A-assets.md)和本机 [实拍图录](artifacts/04-A/index.html)。

## 启动

本机验证环境为 Node.js 22.22.2、pnpm 11.1.2、支持 WebGL2 的 Chromium。首次启动需编译着色器和采集桌前反射。

```powershell
Set-Location C:\Code_Home\2_projects\fish-come
pnpm install
pnpm dev
```

打开终端给出的本地地址。集显可加 `?q=low`。用 `pnpm typecheck` 检查类型，`pnpm build` 输出 dist，`pnpm preview` 本地预览生产包。生产包支持坐姿、站立、行走和交互。正式游戏隐藏调试面板及验收接口，环境实验室使用单独的入口。

## 03 窗前的时间与天气

游戏按设备本地时间运行。天气从晴天开始，随时间自行变化。左右窗扇可分开点击，门窗开合影响声音，台灯保留手动选择。场景加载后点一下或按键启用声音，**V** 静音，**-** 和 **=** 调整总音量。希望关闭闪电亮光可以用 `?no-flash`，与轻量模式合用为 `?q=low&no-flash`。

- 打开同一服务下的 [环境实验室](environment-lab.html)，点「昼夜回放」或「天气回放」。建议先试「暮色」和「大雨」，开左窗，再切换到「睡莲」「积水」机位。「本地」恢复设备时间，「恢复自动」恢复天气演变。滑杆只影响相应参数，时间倍率不改变手部动作或声音。
- [世界时间和空间声音](docs/03-A.md) · [天气与性能验收](docs/03-B.md) · [第三方素材](THIRD_PARTY_ASSETS.md)。本地对照册在 `artifacts/03-A/compare.html` 与 `artifacts/03-B/compare.html`，含逐帧回放和主混音录音。
- [02.C-R2 手臂与袖管修正](docs/02-C-R2.md) 保留独立对照册 `artifacts/02-C-R2/compare.html`。手部实验室 20 至 28 号机位检查生活动作，29 号检查肘部。

## 02.C 窗前日常

- 指向物件后单击或按 **E**。茶杯和茶壶可以在书桌前坐着用，也可以在桌前近处站着用。拿杯后按 **E** 喝一口，按 **Esc** 放回。点茶壶自动补到安全水位，再次按 **Esc** 可中止倒茶。
- 点手记右页向后翻，左页向前翻。翻完停留片刻，按 **E** 可暂停阅读倒计时，按 **Esc** 离开。钢笔可见，暂不书写。
- 走到边柜前，点收音机中央下方的开关。左旋钮调音量，右旋钮调频道，点到尽头后反向。**V** 切换全局静音，**-** 和 **=** 调整总音量。生活动作声音由本地合成，电台以三种噪声模拟调谐。
- 持杯时 **B** 或 **T** 先归还茶杯，再取手机或看表。桌面动作期间暂停移动和环视。

[动作说明与实测](docs/02-C.md) · [手部实验室](hands-lab.html) 的生活视角从 20 开始。实拍存于本机 `artifacts/02-C/`，直接打开其中的 `index.html` 可离线回放。

## 02.B 随身手机

按 **B** 或点右上角手机取出，再按一次收回。**Esc** 取消，**T** 从手机切回腕表。坐着和站着都能用。举起手机时会释放鼠标锁定并暂停移动、环视和场景拾取。时间与腕表共用同一来源。

直接点手机屏幕，滚轮或上下拖动浏览列表，点左上角返回，点底部小屋回主页。通知已读状态保留到本次会话结束。商城提供鱼饵、渔具和生活用品的样品浏览，购买暂未开放。

[动作与界面回放](artifacts/02-B/replay.html) · [实现、实测和复现](docs/02-B.md) · [手部实验室](http://127.0.0.1:5293/hands-lab.html)

## 02.A 手部与腕表

进入小屋后，点击右上角腕表或按 **T** 看表。再点一次或按 T 放下，Esc 取消。抬腕时暂停移动、转头和物件操作，恢复后仍在原位。若离墙太近，先退开一步。看表和手机共用世界时间，开发预览也同步。

[手部实验室](http://127.0.0.1:5293/hands-lab.html) 与游戏使用同一个服务，也可以在实际启动地址后加 `/hands-lab.html`。选择手型和姿态，拖动进度、旋转观察。选关节查看权重与微调，左手的前臂、袖口和表带机位可检查佩戴位置。右手为镜像对照，不戴表。

[技术报告及复现](docs/02-A.md) · [离线逐帧回放](artifacts/02-A/replay.html) · [抬放循环](artifacts/02-A/cycles-mx.json)

## 01.B.R1 物件交互与林缘

鼠标指向可操作的物件时，光标变为手形。点击台灯灯罩或底座、门板或把手、两侧活动窗、抽屉、鱼饵盒和座椅即可互动。中间的固定玻璃会挡住后方物件。若窗把手被窗框挡住，可以点露出的活动玻璃。瞄准椅背的横档或坐垫可坐下。锁定鼠标后，屏幕中心出现小点，命中目标时多一圈细环，按左键或 E 操作。

[林缘滑动对照和实际往返路线](artifacts/01-B-R1/compare.html) · [测试与复现](docs/01-B-R1.md) · [拾取记录](artifacts/01-B-R1/input.json)

## 探索小屋

| 正式操作 | 用途 |
|---|---|
| 鼠标拖动 / 单指滑动 | 观察。双击画布或按 M 锁定鼠标，Esc 或再次按 M 释放 |
| T / 右上角腕表 | 查看或放下腕表，Esc 取消 |
| B / 右上角手机 | 取出或收回手机。点击屏幕操作，拖动或滚轮浏览列表 |
| WASD | 站立后前后左右行走，斜走速度不叠加 |
| 左键 / 触屏点按 | 操作点中的物件。普通鼠标单击留出 280 毫秒识别双击，拖动松手不操作 |
| E / 点击屏幕下方提示 | 执行当前动作。坐着看向远处起身，回到椅背后看向椅子坐下 |
| G | 暂停并隐藏动态落叶，再按恢复。静态积叶保留 |
| R | 坐姿复位视角。开发版还可从任意位置回到窗前 |

**路线**　起身后转身，面对入口，离门约一步半时按 E。门向室内打开，若提示退开，后退一步再操作。穿过门洞直下三级台阶，往左或右均可绕到池边。窗前树右侧的开阔岸段是预留钓位。返回后走到椅背后方，俯视座椅按 E。触屏支持观察、点按物件和提示，移动轴接口已预留，未配置虚拟摇杆。

[实测活动范围](artifacts/01-B-R1/plan.png) · [历史 01.B 对照](artifacts/01-B/compare.html) · [历史 01.B 报告](docs/01-B.md)

| 开发键 | 用途 |
|---|---|
| H | 释放鼠标并显隐面板、帧率和渲染统计 |
| C | 显隐碰撞轮廓、玩家、拾取包围盒和交互锚点，配合 F 从外部观察 |
| F | 进入自由相机，退出时返回原玩家视角。WASD 移动，Q/E 下降和上升，Shift 加速。无碰撞约束 |
| R / 1 | 回到坐姿，保留光照及开合状态 |
| 2–5 | 室内、桌面、茶具、临水外观 |
| 6–9 | 回看入口、台灯、外门、鱼缸 |
| N / U / L | 预览 10 点或 21 点 / 恢复本地时间 / 台灯开关 |
| O | 坐姿或从坐姿切出的检视机位中同时开合入口门、窗扇、抽屉和饵盒盖 |
| P | 高画质和轻量模式切换 |

开发服务加 `?white` 可进入比例白模。白模用简化占位体检查尺度，细部净空以成品实测为准。

## 01.A.R2 水岸与窗前（历史）

以下对照命令在 R2 版本 624cf0d 的独立副本中复现。当前开发服务直接打开 trees.html 即可，无需下载原料。

[植被标本室](http://127.0.0.1:5293/trees.html) 支持旋转、缩放、换光和风动。菜单提供桤木、橡树、垂柳、两种 EZ-Tree 和现用花瓶。正式场景只加载处理后的资源。详见 [R2 报告](docs/01-A-R2.md)、[资产授权](THIRD_PARTY_ASSETS.md) 和 [本地滑动对照](artifacts/01-A-R2/compare.html)。

```powershell
pnpm dev --port 5293 --strictPort
# 另一终端运行。验收环境需要 Python Playwright、Chromium、Pillow 和 NumPy。
python scripts/trees.py
python scripts/check.py --url http://127.0.0.1:5293/
python scripts/r2.py after mx
# 可选的落叶试铺会下载三套素材，仅使用颜色和透明遮罩。
python scripts/leaves.py
```

要复现对照，在另一个目录用基线 b52456a 启动 5294 端口的 Vite，保持 5293 运行新版。旧版和新版各自加载各自的 public。以下命令在新版目录执行。

```powershell
$env:R2_URL='http://127.0.0.1:5294/'
python scripts/r2.py before mx
Remove-Item Env:R2_URL
python scripts/grove-samples.py xe
python scripts/grove-samples.py mx
python scripts/r2-report.py
```

`r2.py` 使用开发入口，默认选择低功耗 GPU，传 mx 请求高性能 GPU。连测脚本支持用 R1_BASE、R1_URL 覆盖两版地址，追加 reverse 交换顺序，GROVE_OUT 指定输出目录。对照页可离线打开。

仅重烘焙池塘时先运行 `python scripts/specimens.py` 获取七组原料到 `.cache/vegetation/pond/`，再运行 `python scripts/harvest.py`。后者会从已校验的标本重建并覆盖 pond.glb 和 pond.webp。`python scripts/trees.py bake` 会覆盖 woodland.webp。一般验收无需重烘焙。

## 01.A.R1 树木与林岸

[历史报告](docs/01-A-R1.md) · [原对照页](artifacts/01-A-R1/compare.html)。要重做含旧 C 组及双枝试插的 R1 实验，请在 b52456a 的独立副本中使用该版本的脚本及清单。

## 原有场景验收与复现

[报告和截图](artifacts/01-A/verification.md) · [概念图滑动对照](artifacts/01-A/compare.html) · [渲染指标及网格包围盒](artifacts/01-A/metrics.json)

启动 `pnpm dev --port 5291 --strictPort`，另开终端运行下列命令。浏览器验收需要 Python Playwright 和匹配的 Chromium。本机使用 Python 3.10、playwright 1.64.1。普通游览或构建无需 Python。

```powershell
python scripts/check.py --layout
python scripts/check.py --white
pnpm verify
```

传 `--url http://localhost:5173/` 可以改用其他端口。完整验收默认在 artifacts/01-B-R1/regression 更新 12 张 PNG 和 metrics.json。可用 --out 指定新目录，保留 01-A 的原始记录。生产包可在预览服务运行时用 `python scripts/check.py --smoke --url http://localhost:4173/` 复测。

## 实现边界

React 挂载画布、载入提示和隐藏工具栏。Three.js 在 src/core.ts 管理帧循环、GPU 同步及卸载。src/player.ts 管理输入和自由相机，src/walk 管理玩家、交互、地形与碰撞，src/plan.ts 定义占地与机位，src/world 负责建筑、室内陈设与可替换的池岸，src/objects 放置桌面模型，src/rendering 负责材质、光照和后处理。

使用自制几何、Canvas 图案、public/surfaces 和 public/assets/vegetation 下的本地纹理。需要重制材质时，安装 numpy、scipy、Pillow 后在根目录运行 `python scripts/surfaces.py`，会改写生成贴图。概念图仅供比对。手部绑定、衣袖和腕表由 src/hands 管理。手机机身与应用由 src/phone 管理。世界时间、天气和环境声在 src/environment，暂未实现钓鱼玩法。

### 小屋启动与回归

`pnpm dev --host 127.0.0.1 --port 5293` 后打开 [小屋](http://127.0.0.1:5293/)，轻量入口加 `?q=low`。单独诊断加 `?profile`，在控制台读取 `startup.report()` 的阶段与逐帧计数。主性能对照关闭该参数。构建、基线隔离、浏览器采样和视觉回归步骤见 [04.A-R1](docs/04-A-R1.md)。所有新产物位于 `artifacts/04-A-R1/`，勿覆盖历史目录。

## 04.B 与 04.C　池塘和野生鱼

[池塘实验室](http://127.0.0.1:5293/pond-lab.html) 与正式入口共用水面、鱼群、时钟和天气。实验室可查看水深、栖息地、障碍、鱼体轨迹与局部惊扰，普通入口保持原有控制。

查看 [水域与光学](docs/04-B.md)、[生态与接口](docs/04-C.md)、[实测数据](docs/04-BC-performance.md)。本机验收文件位于 `artifacts/04-B/`、`artifacts/04-C/` 和 [统一观察簿](artifacts/04-BC/index.html)，这些目录继续由 Git 忽略。
