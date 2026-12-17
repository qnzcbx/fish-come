# 鱼来 · 临水小屋

在窗边坐下，按住鼠标或单指拖动环视。按 **R** 回到窗前。场景用米制建模，运行时所需资源都在仓库内。

## 启动

本机验证环境为 Node.js 22.22.2、pnpm 11.1.2、支持 WebGL2 的 Chromium。首次启动需编译着色器和采集桌前反射。

```powershell
Set-Location C:\Code_Home\2_projects\fish-coming
pnpm install
pnpm dev
```

打开终端给出的本地地址。集显可加 `?q=low`。用 `pnpm typecheck` 检查类型，`pnpm build` 输出 dist，`pnpm preview` 本地预览生产包。生产包支持环视和复位，开发面板、自由相机及验收接口仅在开发服务启用。

| 开发键 | 用途 |
|---|---|
| H | 显隐面板、帧率和渲染统计 |
| F | 自由相机开关。WASD 移动，Q/E 下降和上升，Shift 加速。无碰撞约束 |
| R / 1 | 回到坐姿，保留光照及开合状态 |
| 2–5 | 室内、桌面、茶具、临水外观 |
| 6–9 | 回看入口、台灯、外门、鱼缸 |
| N / L | 昼夜切换 / 台灯开关 |
| O | 同时开合入口门、窗扇、抽屉和饵盒盖 |
| P | 高画质和轻量模式切换 |

开发服务加 `?white` 可进入比例白模。白模用简化占位体检查尺度，细部净空以成品实测为准。

## 验收与复现

[报告和截图](artifacts/01-A/verification.md) · [概念图滑动对照](artifacts/01-A/compare.html) · [渲染指标及网格包围盒](artifacts/01-A/metrics.json)

启动 `pnpm dev --port 5291 --strictPort`，另开终端运行下列命令。浏览器验收需要 Python Playwright 和匹配的 Chromium。本机使用 Python 3.10、playwright 1.64.1。普通游览或构建无需 Python。

```powershell
python scripts/check.py --layout
python scripts/check.py --white
pnpm verify
```

传 `--url http://localhost:5173/` 可以改用其他端口。完整验收会更新 12 张 PNG 和 metrics.json。生产包可在预览服务运行时用 `python scripts/check.py --smoke --url http://localhost:4173/` 复测。

## 实现边界

React 挂载画布、载入提示和隐藏工具栏。Three.js 在 src/core.ts 管理帧循环、GPU 同步及卸载。src/player.ts 管理输入，src/plan.ts 定义占地与机位，src/world 负责建筑、室内陈设与可替换的池岸，src/objects 放置桌面模型，src/rendering 负责材质、光照和后处理。

使用自制几何、Canvas 图案和 public/surfaces 下的本地纹理。需要重制材质时，安装 numpy、scipy、Pillow 后在根目录运行 `python scripts/surfaces.py`，会改写生成贴图。概念图仅供比对。未启用环境音、钓鱼、手表或手机系统。

