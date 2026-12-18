# 05.A-R4 / R5 · 模型与复现

## 打开和编辑

直接运行 `pnpm dev --port 5184`，打开 [人物实验室](http://127.0.0.1:5184/body-lab.html)。仓库内已放置 GLB，浏览器无需建模软件、插件、Python 或额外下载。实验数据放在 `art/figure`，由开发服务器按选项提供。生产构建沿用原有入口。

[angler.blend](../art/figure/angler.blend) 中有可编辑的 Angler 骨架、Skin 全身、头模、衬衣、长裤、鞋和形态键。选中骨架进入姿态模式，或选中 Shirt / Pants 检查 Seated、BendL、BendR。源文件同时保留衣物覆盖下的皮肤，检查成衣时可按材质选面隐藏。动作曲线、接触、显示分区、材质和道具在 Three.js 中驱动。源文件使用绑定姿态，没有烘焙时间线。重建前另存手工修改稿，脚本会重写同名产物。

| 文件 | 字节 | 本轮用途 |
| --- | ---: | --- |
| angler.blend | 13,378,441 | Blender 5.2.6 LTS 工作文件 |
| angler.glb | 18,281,096 | R4 / R5 共享，开关衣物与皮肤分区 |
| makehuman.glb | 2,676,624 | 同体型，比较等比臂长与关节蒙皮 |
| quaternius.glb | 471,364 | Standard 候选重定向 |

## 原件与授权

- MakeHuman Community 的 [人体、骨架和默认权重](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data) 与 [MPFB2 的青年男性宏目标](https://github.com/makehumancommunity/mpfb2/blob/232321450cb8f1090efb30dd70465c6749dc94d6/src/mpfb/data/targets/macrodetails/asian-male-young.target.gz) 用于全身比例、关节、蒙皮与指节。使用 CC0 核心数据，参见 [授权说明](https://static.makehumancommunity.org/about/license.html)、[基模](https://static.makehumancommunity.org/about/concepts/basemesh.html)、[骨架与姿态](https://static.makehumancommunity.org/mpfb/developer/rigging_and_posing.html)。本次自行解析 OBJ、JSON、压缩目标数据，无需安装 MPFB，也未将其插件代码打包。兼容性验证范围为这些数据在本机 Blender 5.2.6 下的导入与处理。
- [Quaternius Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html) 作者 Quaternius，CC0 1.0。可核实的 [Standard 镜像来源](https://github.com/programasweights/avatar/blob/main/ASSETS.md) 提供 SuperHero_Male。参见 [随包许可原件](../art/figure/QUATERNIUS-LICENSE.txt)。未取得 Regular Male。去掉附属物、重新定标、保留人体变形链，对映射后无影响的四个点使用最近有效权重。未使用镜像仓库的应用代码。
- [sources.py](../scripts/figure/sources.py) 列出了五个输入的实际下载网址与 SHA-256。任何指纹不符会停下，包括指向 main 的镜像。若已有本地缓存，优先核验并复用。原件和中间文件只存于忽略目录 `.cache`。
- 十四张 PNG 位于 `tasks/assets/character`，保留用户原图，只在选择参考时展示。验收页面中的「参考」亦指向这些原图。人体、衣服与贴图均未投影参考图。

## 从仓库根目录重建

本机在 PowerShell 下实测后台模式、Python API、GLB 导入、导出、清场重导。只使用 Blender 自带 bpy、bmesh、mathutils、NumPy。没有运行高显存离线渲染。

```powershell
python -B scripts/figure/sources.py
$blender = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
& $blender -b --factory-startup --python-exit-code 1 -P scripts/figure/build.py -- --all --dress
& $blender -b --factory-startup --python-exit-code 1 -P scripts/figure/reopen.py
```

`--all` 同时重建两份实验候选，`--dress` 写入成衣和鞋。单独调整裁片时可省去 `--all`。导出器会提示细分后个别顶点有超过四个权重，GLB 取最大的四个并归一化。脚本逐件重新导入，核对骨数和绑定网格。Blender 版本、导出排序与压缩会影响文件指纹。

脚本分工如下。

- `build.py` 做单位转换、关节重定位、全身权重和分区。先整张皮肤细分，再按材质在导出时拆分。保留一个骨架。候选 B 由 `quaternius.py` 导入。
- `tailoring.py` 建立网格和人台头部，`garment.py` 处理纸样、袖窿、滚边、裤裆、鞋楦和修正形态。设计坐标为毫米，转入 Blender 时映射成 (x, −z, y) / 1000，GLB 回到 Y 向上、+Z 朝前的米制人物空间。
- `shoulder.py` 和 `anatomy.py` 处理全身网格与肩带权重。`collar.py` 制作独立的领座和翻领。姿态驱动的修正形变及导出法线由 `correct.py`、`abduction_keys.py` 和 `posed_normals.py` 处理。修改骨位或动作后，先导出一版，再执行 `python -B scripts/figure/sample.py` 更新 `sample.json` 并重建。具体复测见[本轮报告](05-A-study.md)。
- `seat.json` 保存姿势 11 在第 0 秒的髋、腿和膝蒙皮矩阵。若更换下肢骨长、座高或解算方式，先导出一版带衣物的 GLB。开发服务运行时执行 `python -B scripts/figure/seat.py` 重新采矩阵，再运行一次带 `--dress` 的构建，复测接触。座面高度也需同步到 `garment.py` 和 `contact-check.js`。

## 复测

使用现有 Python Playwright、Chromium 与 Pillow 环境，先启动开发服务器。构建后单独开一个终端执行 `pnpm preview --port 5284`。下列命令用于重建 R4、R5 原图录，会写入对应的历史目录。精修复测请用[本轮报告](05-A-study.md)中的独立目录。

```powershell
pnpm typecheck
pnpm build
python -B scripts/figure/baseline.py
python -B scripts/figure/verify.py contact
python -B scripts/figure/verify.py perf
python -B scripts/figure/verify.py shots
python -B scripts/figure/compare.py
python -B scripts/check.py --url http://127.0.0.1:5184/ --out artifacts/05-A-R5/game
python -B scripts/check.py --smoke --url http://127.0.0.1:5284/ --out artifacts/05-A-R5/production
python -B scripts/figure/game.py
```

`baseline.py` 从保留的 R3 入口写入 baseline-recheck，保护首次实拍。两份 compare.html 优先使用原始 baseline，否则读取 baseline-recheck。没有迭代实拍时会略过 initial 图片。Git 默认忽略 tasks、artifacts，跨机浏览图录需要一并复制这两个目录。双卡选择依赖 Windows 与 ANGLE，实际适配器以每次 JSON 中的 gpu 字段为准。
