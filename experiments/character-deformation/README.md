# 鱼来 · D7 人物基底

**[D7-185-Crest.blend](models/D7-185-Crest.blend) 是已确认的头部母版。** 从第 141 帧另存副本开展后续编辑。按 F12 查看窗光下的静息状态，或打开[六视图](models/review.html)逐张放大。

[![D7 头部六视图](models/preview/D7-185-Crest.png)](models/review.html)

## 编辑位置

- `Fitted body` 包含 86 个形态键，`Individual brow hairs` 保存眉形。编辑时保留顶点顺序、UV 和蒙皮权重。
- `Baked hair cards` 与 13 组曲线共同组成碎盖。额前看 Forelock 和 Hairline，鬓角看 Sideburn，发顶看 Crest，耳后看 Flow 和 Behind ear，后枕看 Occipital，颈后看 Nape。工程已打包 22 张贴图。
- [Humanoit 原生母版 N](models/H4-185-Body-N.humanoit) 用于核对体型。最终面部修形和发型保存在 Blender 母版中。

| 帧 | 141 | 142 | 143 | 144 | 145 | 146 | 147 | 148 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 状态 | 静息 | 半眨 | 闭眼 | 浅笑 | 微笑 | 张口 | 下颌转动 | 复位 |

## 原件与验证

[原始资料](models/source/)包括 K、L、M 原生存档、[身体控件中文图解](models/source/Body-ZH.html)、N 的[全权重导出](models/source/N-DCC.glb)、[四权重导出](models/source/N-Portable.glb)及[顶点映射](models/source/N-to-native.u16)。映射按 GLB 顺序用小端无符号 16 位整数记录 56,742 个顶点对应的 54,412 个原生编号。

备份时复制整个 `models/`。工程、原件和预览图在 Git 忽略范围内。私人参考保留在 `tasks/assets/character/`。资料来源见 [Humanoit](https://github.com/azakhary/humanoit) 和[上游许可清单](https://github.com/azakhary/humanoit/blob/main/LICENSES.md)。

从 `experiments/character-deformation` 运行[后台检查](models/verify.py)，核对原件、贴图和第 141–148 帧。脚本不会回写母版。

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
& $blender -b --factory-startup --disable-autoexec --python-exit-code 2 models/D7-185-Crest.blend --python models/verify.py
```

在命令后追加 `-- minus90 hero plus90 left crown rear` 可补齐缺少的单张渲染，已有图片会跳过。
