# 原版 K2 的复核与重建

只看结果可直接打开[独立工程](K2-185-GNM.blend)。下列命令从当前 K2 目录运行。已安装的源码、权重、环境位于项目根目录的 .cache/gnm。换机器时可用 [bootstrap.ps1](bootstrap.ps1) 准备环境。重新下载和求解头部另见[独立头记录](head/README.md)。

## 复核现有文件

~~~powershell
$env:OPENBLAS_NUM_THREADS='2'
$env:PYTHONUTF8='1'
$env:PYTHONDONTWRITEBYTECODE='1'
$py=Join-Path (Resolve-Path '../../..') '.cache/gnm/venv/Scripts/python.exe'
$bl='C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
$bg=@('-b','--factory-startup','--disable-autoexec','--python-exit-code','2')
& $bl @bg ../models/J6-R10/H11-Master.blend --python k0/export.py -- --check-k0
& $py sculpt.py --check
& $py bake.py --check
& $bl @bg K2-185-GNM.blend --python blender_lab.py -- --verify
~~~

第一步只读打开 H11 母版，逐数组核对 K0 原有 19 个姿态和 6 组附件，并复查关节表。不会写回 K0 的抽样数据或来源记录。第二、三步在内存计算并对比 13 组形态增量、骨架与 19 个姿态，后一步把 Blender 重新打开的顶点误差写入 checks/reopened.json。

## 重新生成

以下步骤更新同名实验文件。在保留现有求解结果 data/transfer.npz、K0 抽样、三颗原头与分区映射时，可由 sculpt.py 开始。若要重算身份参数，先运行下段。K0 源工程只读。

~~~powershell
& $py lab.py
& $py mapping.py
& $bl @bg ../models/J6-R10/H11-Master.blend --python k0/export.py --python k0/masks.py --python k0/strands.py
& $py measure/body.py K0
& $py solve.py
& $py unify.py
~~~

保留现有 19 个动作修正时，略过带 --uncorrected 的一步和 correct.py。中间姿态只用于修正计算。

~~~powershell
& $py sculpt.py
& $py bake.py --uncorrected
& $bl @bg --python measure/correct.py
& $py bake.py
& $py measure/body.py
& $bl @bg --python measure/motion.py
& $py measure/twist.py
& $py measure/verify.py
~~~

重建附件与打包时，用 web/export.py 从网格临时生成 webdata 中的逐帧坐标及关节文件。下段完整重做工程并回读。日常使用只需两个静态 GLB 和独立工程。

~~~powershell
& $py web/export.py
& $bl @bg --python contacts.py
& $py prepare_blend.py
& $bl @bg --python blender_lab.py
& $bl @bg K2-185-GNM.blend --python blender_lab.py --python audit_accessories.py -- --verify
& $bl @bg K2-185-GNM.blend --python portrait.py
~~~
