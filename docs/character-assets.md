# 人物母版和派生资源

|用途|文件|范围|
|---|---|---|
|可编辑人体母版|[angler.blend](../art/figure/angler.blend)|Skin 连续全身，保留所有隐藏区、74 骨、权重、UV、修正键和独立衣片。单独隐藏衣服即可编辑人体。|
|美术与骨架实验|[angler.glb](../art/figure/angler.glb)|完整白模、训练服、成衣。保留 makehuman、quaternius 两个旧候选。|
|实时固定成衣|[balanced.glb](../art/figure/runtime/balanced.glb)|移除永久遮挡区域，保留头耳、手指、鞋底和服装。第一人称由运行时切换。|
|第二体型|[tall.glb](../art/figure/runtime/tall.glb) · [本机可编辑副本](../artifacts/05-A-R6/body-variants/tall.blend)|同一母版离线拟合，完整皮肤与衣物。副本在忽略目录，可由脚本重建。|

R7.AB 的 [游戏适配层](../src/characters/game/avatar.ts) 用 Vite 的 ?url 引用两份运行版。构建生成带摘要的独立文件，正式页面只请求所选体型。balanced 为 12,932,420 字节，tall 为 20,209,272 字节。已有的植被 pond.glb 单独使用。Blender 母版、白模标本和替代候选留在离线目录。完整母版的 Blender 动作由运行时程序驱动，未烘焙到 NLA。重建母版前保留手工修改的副本，依照 [原始流程](05-A-R4-assets.md) 和 [专项定型](05-A-study.md) 操作。当前母版无需重建。

```powershell
python -B scripts/figure/sources.py
$blender = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
& $blender -b --factory-startup --python-exit-code 1 -P scripts/r6/variant.py
python -B scripts/r6/pack.py
```

第二体型的 [Blender 脚本](../scripts/r6/variant.py) 按腿、躯干、手臂权重处理全部网格与形态键，脚踝附近不拉长，髋部上移约 37.5 mm，肩点上移 50 mm、左右各展开 5 mm。腰部收窄约 5.2%，骨盆约 1.8%。手腕横截面保持，手指末端沿纵向再伸展。头模和衣物同批拟合，回读 GLB 检查骨架。修正法线仍沿用母版的动作采样作近似。腰部、领缝着色和复杂抓握若继续扩大尺寸差异，需要按体型重新采肩带矩阵和裁片坐标。

[打包脚本](../scripts/r6/pack.py) 从最终 GLB 读取稀疏修正，按材质分离 Crown 和 Arms，去掉覆盖区域和绝对分量不超过 1e−6 的无效通道。重排 accessor、bufferView、逆绑定矩阵及二进制偏移。未减面或替换已校正法线。[输入输出 SHA-256、各键有效顶点及面数](../artifacts/05-A-R6/architecture/pack.json)。每个有效通道仍会占整块 GPU 数组纹理。服装共用一次下载与骨架，未来拆单品时必须提供同版逆绑定矩阵和覆盖区清单。

成衣模式用 Shirt 系列替代 Body、Biceps、Neckline，Pants 替代 Shorts、TrainingShorts 和 Legs，鞋替代 Feet。可见腕部和手保留 Arms。Crown 与耳可单独隐藏。替换头部时读取 master.json 中的 ring 和 seam，保留母版 130 个共享边界点及 Neck 到 Head 的原混合权重。按父骨 Head 和 +Z 朝向放置新头，重新校准 Eye，检查转头时的颈缘法线。第一人称保持同一骨架并隐藏替换件。未加入脸部、表情或头发。

材料与再分发范围见 [第三方清单](../THIRD_PARTY_ASSETS.md) 和 [MakeHuman 核心资产许可](https://static.makehumancommunity.org/about/license.html)。生成器程序、第三方角色和用户参考图不随两份派生 GLB 分发。
