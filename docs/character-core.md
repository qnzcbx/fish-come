# 人物核心使用说明

运行 [双人摄影棚](http://127.0.0.1:5184/character-preview.html)。只需仓库现有的 Three.js 和 ES 模块构建环境。运行时不需要 Blender。核心只导入 Three.js、GLTFLoader、SkeletonUtils 和自身模块。

## 最小示例

以下代码位于 src 下，调用方已有 scene、camera 和帧循环。第二体型可把 angler 换成 tall。

```ts
import { createInstance } from "./character-core";
import { angler } from "./characters/angler/profile";

const request = new AbortController();
const actor = await createInstance(angler, request.signal);
scene.add(actor.root);
actor.root.position.set(1, 0, 2);
actor.playAnimation("idle");
actor.setGaze(camera.position);
actor.setHandPose("R", "grasp");
actor.blendTo("reach", 0.45);

// 每帧在渲染前调用一次，参数为秒
function advance(dt: number) {
  actor.update(dt);
}

// 卸载时释放，尚未加载完成则提前调用 request.abort()
function unmount() {
  actor.dispose();
}
```

## 接口与空间

- 米制，右手系，+Y 向上，人物前方 +Z，人物左侧 +X。根节点放在支撑地面，使用平移和旋转。用 `world(localPoint)` 和 `local(worldPoint)` 变换位置。体型通过离线拟合。骨长与安装点取绑定骨架，配置里的 dimensions 为量测记录，直接改数值不会重塑网格。
- `bones.Head`、`joint("Hand","R")`、`fingerChain("L",2)` 与 `eye()` 提供真实节点、指节名及世界眼点。姿态使用相对绑定系的四元数，角度参数为度。根节点转动后，下一帧先重取根矩阵。视线目标是世界点的快照，移动目标可每帧更新。
- `setPose("sit",0)` 固定帧，`playAnimation("transition")` 六秒循环起坐，`blendTo` 以当前关节和修正值为起点做平滑插值。动作类型见 [clips](../src/character-core/motion.ts)。`sample(layer,t)` 供外部时间轴直接控制，例如 `actor.sample(sampleAction(9,t),t)`。手动采样和内部 update 选择一个时间源。time 为采样秒，clip 表示内部播放通道。长帧推进最多 0.1 秒。
- `setIKTarget("R",point)` 指定人物局部腕点。完整约束用 `setContactTarget("R",{at,q,pole,grip})`，q 为相对绑定姿态的掌旋转，pole 为局部肘弯方向，grip 为指形。再次调用时省去目标即可清除。物件固定在世界中时每帧把世界锚点转换为 local。不可达时不会拉长骨骼。可比较 state.limbs.R.goal 与 hand。持续约束优先于片段目标，显式 setHandPose 优先于道具指形。角色切换前清除不用的目标。
- `setVisibility(true,true)` 进入第一人称，关闭头、耳与原颈片，保留领内颈片和完整双臂。第二参数 false 恢复外部观察。隐藏时 update 跳过。全量资产支持 setOutfit 的 clay、training、clothed，固定成衣裁剪版只允许 clothed。setAppearance 的颜色为手臂顶点色乘数。腕表等由适配层装配，独立摄影棚仅显示基础衣装。
- `attachAccessory("badge","HandL",node)` 使用骨骼局部变换。detachAccessory 返回原对象，配饰的资源由提供方管理。表带需要末段扭转与腕点共同决定位置，可参考 [道具适配](../src/characters/angler/props.ts)。
- 同地址同时持有的角色只下载、解析和预处理一次。模板持有几何、纹理、原材质、绑定数据，外部不得改写。实例各自拥有骨骼、形态数组、动画、材质、手势和 IK。实验室权重图使用私有几何副本。最后一位释放时同步清除已完成的模板，仍在下载时中止请求，解析中的返回值由回收分支处理。单个等待者取消不影响其他人。释放后重新创建会重新解析。

## 骨架与求解顺序

[基准骨长与矩阵](../artifacts/05-A-R6/body-variants/master.json) 和 [第二体型](../artifacts/05-A-R6/body-variants/tall.json) 以 Blender 骨架空间记录 head、end、length、parent、rest。Blender 向量 (x,y,z) 映为运行时 (x,z,−y)。局部 +Y 沿骨头至尾，X/Z 由保存的滚转矩阵给出。Rest 与 Bind 同姿，逆绑定矩阵见 GLB skin.inverseBindMatrices。掌骨为指链父级。D11–D13 是拇指，D21 至 D53 为其余四指，两侧后缀 L、R。主要语义映射见 [joints、paired](../src/character-core/index.ts)。

1. 按动作时间确定呼吸、髋高、坐姿、躯干、头朝向。腿以固定踝点和前外侧膝极向量求两骨链。坐姿时脚底高度含鞋底 22 mm。
2. 锁骨先带动肩点。上臂和前臂先做 FK，搭膝、抓物或显式接触再用腕点和极向量解肘。默认肘朝外、下、后，展收使用各侧独立方向。肩胛按解算后的肱骨前送和上旋联动。
3. Elbow、Knee 取相邻旋转中点，Roll1–3 分配前臂旋转的 1/3、2/3、全量。拇指按 Z、Y、X 顺序组合，其余指先指定弯曲和张角，再补偿绑定节轴。左右镜像在掌坐标中处理。
4. 形态权重一次编译关联。Raise45、Raise、Raise120 随外展角分段混合，Reach 逐臂取伸展量，Radial 在屈肘 8–33° 进入、44–83° 退出，Bend 为上臂与前臂夹角除以 2.2 弧度，Check 取抬腕进度平方，Flex、Grip、Seated 由动作、握形和坐下进度决定。形态由 meshes 各自的 morphTargetInfluences 读取。
5. 过渡期对骨骼局部旋转、位置和形态键共同插值。随后刷新世界矩阵，适配层装配物件，最后由 Three 提交蒙皮。过渡期间 state 为目标解，硬接触需读取最终骨点；持续握竿采用同一接触层采样，避免整段动作切换。实验室 23 验证坐姿、呼吸、右手持竿和左手抬腕共存，24 验证提壶握姿。

预设范围为外展 0–120°，屈肘约 10–128°，旋臂测试 ±78°，目标视线水平 ±70°、俯仰 −40 至 50°。这是已采样的动作范围，手动调试和任意 IK 并未提供全身碰撞保证。新角色需要同一语义骨架、绑定方向和服装分区，其他骨架应先离线重定向。

## R7.AB 连续动作输入

[运动求解](../src/character-core/motion.ts) 的可选 Support 使用人物局部空间，+Y 向上，+Z 向前。位置和座高用米，角度用度。调用方先由世界根变换的逆矩阵求双踝目标，再传入 sit、height、lean、twist、bank、pelvis、offset、stride 和 advance。双脚分别接受踝点、脚掌俯仰、朝向和趾角。未传 Support 时保留摄影棚和实验室的片段行为。

Contact.at 为局部腕点，q 为腕骨相对于绑定姿态的旋转增量。weight 控制接触插值，arc 给出中途的弧线偏移，pole 选择肘部弯曲平面，curl 与 grip 分开指定握合量和指姿。via 指定中间掌向，rollCenter 选定连续的前臂旋转区间。用 state.limbs[side].goal 与 hand 的距离核对可达性。手部不能靠骨长缩放接触目标。

世界物件、按键、时钟、相机与碰撞由 [适配层](character-integration.md) 提供。穿衣网格的保守视锥裁剪仅供单镜头、无人物反射与阴影的第一人称通道。切到外部相机时先恢复可见部件。共享资源按实例持有，撤销使用 AbortSignal，销毁使用 dispose。外部挂件由其所有者释放。
