# 07 原头 A、B、C 与 K2 的面部记录

[07 原始对照图](../../ABC/originals/07-Head.jpg)　·　[A、C 接入结果](../../ABC/review.html)　·　[旧 K2 与新 K2-C 的区别](../../ABC/why/README.md)

**A、B、C 是三套独立的零表情头部网格。** A 使用 41h 无发参考，B 使用 41a 带发参考，C 同时使用两组。带发描述的是设计图，三个网格均没有头发。旧 K2 将 C 作为拟合目标，另加面部雕刻和静息表情。新组合直接接入 A、C 两套原头，保留五官形状。

| 组别 | 网格与系数 | 视图参数、权重与投影 | 41h / 41a 右前留出误差 |
|---|---|---|---:|
| A | [A.npz](A.npz) | [A.json](A.json) | 5.77 / 5.57 px |
| B | [B.npz](B.npz) | [B.json](B.json) | 5.83 / 5.51 px |
| C | [C.npz](C.npz) | [C.json](C.json) | 5.71 / 5.48 px |

每份 NPZ 使用官方 GNM Head v4 的顶点顺序。v 为米制坐标，f 为零基三角面索引，identity 和 identity_names 分别保存身份系数与名称。每头 17,821 个顶点、35,324 个三角面，含眼、耳、齿、舌和颈部。独立头的颈根有开口。

## 如何复核

- [裁框与原件指纹](crops.json) 记录设计图的等比拆分。单格 828 × 828，编号 0 至 5 依次为正面、左前、左侧、右前、右侧、后方。41k 仅作观察，两个右前视图未参与身份求解。可查看 [GLR 点位](glr/41h_0.jpg) 和 [C 留出投影](checks/C_41a_3.jpg)。
- [本地求解](fit.py) 联合使用 [GLR](glr.json)、[手标点](marks.json) 与 [轮廓](outlines.json)。各视图共享身份，表情和弱透视相机分别求解。[官方求解分支](official.py) 使用 [GMR](gmr.json) 初值、PnP 和 FirstOrderFitter，输出保存在 [official](official/)。另见 [官方三组对照](official/compare.jpg) 和 [不同求解方法](methods/compare.jpg)。
- [留出复测](holdout.json) 固定几何，只用 GLR 估计相机。表中列出 41h 的 31 个与 41a 的 28 个可见手标点的平均投影误差。各组差距较小，结果适用于这两张设计板。旧 K2 静息表情为 5.86 / 5.82 px，零表情和静息表情分别记为 K2_raw 和 K2_v。
- [K0 与旧 K2 的解剖对照](anatomy/compare.jpg) 使用统一正交相机。两套网格拓扑不同，各自标记可见体表并记录[三角面与重心坐标](anatomy/points.json)。正面按颅顶到颏底 478 px 归一后，K0 / K2 的双眼外眦间距为 203.0 / 217.0 px，口角宽为 96.8 / 103.4 px。41h 的相应读数为 216 / 104 px。

## 本地使用

在 fish-come 根目录执行。已有网格可直接查看。下列命令按需运行，会覆盖相应输出。第一组只重绘原头对照，沿用原相机和固定光照。

```powershell
$cache = (Resolve-Path '.cache/gnm').Path
$py = "$cache/venv/Scripts/python.exe"
$h = (Resolve-Path 'experiments/character-deformation/K2/head').Path
& $py -B "$h/compare.py"
& $py -B "$h/compare.py" official
& $py -B "$h/compare.py" methods
```

重新核对已冻结的 K0 和 K2 体表时，依次运行 `facecheck.py`、`anatomy.py`。只需重建 07 到全身的四列对照时，运行 `experiments/character-deformation/ABC/why/board.py`。

从源图重建拟合需要官方 [GNM 源码](https://github.com/google/GNM/tree/69a73d4e70c0daacdb2af9e71cc8e52260868781)、项目的 3.12 环境和 [权重清单](cache-manifest.json) 中的 Head 权重。已有预测数据时可以从 `fit.py` 开始。完整顺序如下。

```powershell
& "$cache/uvpkg/bin/uv.exe" pip install --python $py --target "$cache/pred/deps" -r "$h/prediction-lock.txt"
& $py -B "$h/download.py"
& $py -B "$h/prepare.py"
& $py -B "$h/marks.py"
& $py -B "$h/predict.py" glr
& $py -B "$h/predict.py" gmr
& $py -B "$h/fit.py"
foreach ($name in 'A','B','C') {
    & $py -B "$h/official.py" $name 2000
}
& $py -B "$h/holdout.py"
```
