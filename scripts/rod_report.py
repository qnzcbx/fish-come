"""由浏览器原值、测试记录与固定步长样本生成 05.A 数据页。"""

from pathlib import Path
import math, json

root = Path("artifacts/05-A")


def get(name):
    return json.loads((root / (name + ".json")).read_text(encoding="utf8"))


def pct(values, q=0.5):
    v = sorted(x for x in values if x != None)
    return v[max(0, math.ceil(len(v) * q) - 1)] if v else math.nan


def intervals(a):
    return [j - i for i, j in zip(a, a[1:])]


def spread(v):
    return " / ".join(f"{pct(v, q):.2f}" for q in [0.5, 0.95, 0.99])


def table(names, rows):
    return "\n".join(
        ["|" + "|".join(names.split(",")) + "|", "|" + "---|" * len(names.split(","))]
        + ["|" + "|".join(str(x) for x in r) + "|" for r in rows]
    )


def med(rows, j):
    return pct([r[j] for r in rows])


def render():
    sim = get("sim")
    cycle = get("cycles")
    soak = get("soak")
    route = get("walk/route")
    frames = [
        x
        for x in get("soak-frames")["frames"]
        if soak[0]["now"] <= x <= soak[-1]["now"]
    ]
    main = []
    gpu = []
    startup = []
    cold = []
    deltas = []
    for card in ["mx", "xe"]:
        for q in ["high", "low"]:
            key = card + "-" + q
            data = get("perf/" + key)
            label = ("MX330" if card == "mx" else "Iris Xe") + (
                " 高" if q == "high" else " 低"
            )
            before, after = [get("initial/" + v + "/" + key) for v in ("base", "final")]
            cold.append(
                [
                    label,
                    round(before["visible"]),
                    round(after["visible"]),
                    round(before["gpu"]),
                    round(after["gpu"]),
                ]
            )
            for s in ["window", "rack", "bank"]:
                l, r = [v["scenes"][s] for v in [before, after]]
                startup.append(
                    [label, dict(window="窗前", rack="竿架", bank="岸边")[s]]
                    + [f"{med(l, i):.0f} → {med(r, i):.0f}" for i in [2, 3]]
                    + [f"{med(l, 9):.2f} → {med(r, 9):.2f}"]
                )
            states = data["sets"]
            for s, rows in states.items():
                v = rows["frames"]
                name = dict(
                    empty="空手", repeat="再次空手", hold="悬挂", waiting="水中"
                )[s]
                rod = [r[8] for r in v]
                main.append(
                    [
                        label,
                        name,
                        len(v),
                        spread(intervals([r[0] for r in v])),
                        f"{med(v, 9):.2f}",
                        int(med(v, 2)),
                        int(med(v, 3)),
                        f"{pct([r['cpu'] for r in rod]):.2f}"
                        if s in ["hold", "waiting"]
                        else "—",
                        f"{pct([r['frameCost'] for r in rod]):.2f}"
                        if s in ["hold", "waiting"]
                        else "—",
                    ]
                )
                if card == "mx":
                    gpu.append(
                        [label, name, *rows["device"].splitlines()[-1].split(", ")[1:]]
                    )
            pair = [states[x]["frames"] for x in ["empty", "repeat"]]

            def delta(i):
                return (
                    med(states["waiting"]["frames"], i)
                    - sum(med(v, i) for v in pair) / 2
                )

            deltas.append(
                [
                    label,
                    round(delta(2), 1),
                    round(delta(3)),
                    round(delta(9), 2),
                    main[-2][-2],
                    main[-2][-1],
                ]
            )
    rates = []
    for row in sim["rates"]:
        settle = row["points"][8]
        rates.append(
            [
                str(row["fps"]) + (" + 长帧" if row["stall"] else ""),
                row["steps"],
                *[f"{row[k] * 1000:.4f}" for k in ["segment", "avg", "drift"]],
                f"{settle['angle']:.2f}",
                f"{settle['immersion'] * 1000:.2f}",
                f"{row['stable']:.3f}",
                f"{row['cpu50']:.3f} / {row['cpu95']:.3f}",
            ]
        )
    perf = table("设备,调用增量,面数增量,GPU 差 ms,物理 ms,动作总计 ms", deltas)
    soakRow = table(
        "秒,提交数,几何,纹理,程序,堆 MiB,鱼数,短音源",
        [
            [
                round(r["seconds"]),
                r["frames"],
                r["geometries"],
                r["textures"],
                r["programs"],
                round(r["heap"] / 1048576, 2),
                r["ids"],
                r.get("voices"),
            ]
            for r in soak[::20]
        ],
    )
    joints = table(
        "动作与手,屈伸峰值,侧偏峰值,扭转峰值,肘内角范围",
        [
            [
                k,
                *[round(v[x], 1) for x in ["flex", "deviation", "twist"]],
                f"{v['min']:.1f}–{v['max']:.1f}",
            ]
            for k, v in cycle["limits"].items()
        ],
    )
    mesh = table(
        "动作,掌,拇,食,中,无名,小",
        [[m["phase"], *[round(x, 3) for x in m["face"]]] for m in cycle["mesh"]],
    )
    rateTable = table(
        "FPS,子步,段最大 mm,段平均 mm,总长最差 mm,倾角 °,浸没 mm,稳定 s,CPU 中位 / P95 ms",
        rates,
    )
    remount = get("remount")
    mounts = remount["dispose"]
    report = f"""# 05.A　物理与性能实测

[技术说明](05-A.md) · [实机观察簿](../artifacts/05-A/index.html) · [逐帧原值](../artifacts/05-A/perf/) · [启动原值](../artifacts/05-A/initial/)

## 同坐姿持竿开销

Windows，i7-1165G7，Playwright Chromium，WebGL2，ANGLE D3D11，1280 × 720，DPR 1。核对实际渲染设备，固定上午 10 点晴天、种子 731。低画质保留原项目的 960 像素宽度限制。在同一生产页面切换空手、自由悬挂、线组入水、再次空手，取逐帧中位数。差值以水中状态减前后两次空手中位数的均值。动作总计含物理、双臂更新和动态几何，不能再叠加物理一栏。

{perf}

{table("设备,状态,帧数,提交间隔 P50 / P95 / P99 ms,GPU 中位 ms,调用,面数,物理 ms,动作总计 ms", main)}

计时器使用 EXT_disjoint_timer_query_webgl2，取可读的完整场景 GPU 帧，提交间隔取连续 fenceSync 之间的墙钟差。帧数和鱼群可见数会变，负差值属于观测波动，短测没有隔离出纯着色器成本。窄带、竿、线组和岸凳的独立缓冲共 {data["geometry"]:,} 字节，新增 DataTexture 含 mip 约 {data["textures"]:,.0f} 字节，合计约 {(data["geometry"] + data["textures"]) / 1048576:.2f} MiB。此估算按数据去重，未扣去旧竿、未计驱动和着色器，复用已有手部、木纹与水下目标。新增场景几何资产共约 {int(data["tri"]):,} 面，实际提交见表。

{table("设备,状态,核心频率,温度,利用率 %", gpu)}

频率取每段结束后的 nvidia-smi 瞬时值。MX330 低画质组从 139 MHz 跳到 847 MHz，这组负差值不能用于判断开销。Xe 通过 WebGL 核对设备名，没有同口径的频率和温度读数。

## 首屏和旧机位

{table("设备,基线可见 ms,新版可见 ms,基线 GPU 首帧 ms,新版 GPU 首帧 ms", cold)}

{table("设备,机位,调用前后,面数前后,GPU 中位前后 ms", startup)}

每格一次新上下文导航，可见时刻为首个 GPU 栅栏之后两次动画回调。基线在改动前独立构建，采样与新版不同时，包含缓存、温度和调度差异。首帧完成后才请求装备模块。场景没有为钓具降档，未拿取时不计算手臂和动态线组。

## 十分钟真实持竿

[逐六秒记录](../artifacts/05-A/soak.json) · [完整帧序列](../artifacts/05-A/soak-frames.json) · [终帧](../artifacts/05-A/soak.jpg)

生产小屋，坐姿线组入水后连续 {soak[-1]["seconds"]:.2f} 秒，{len(frames)} 帧，提交间隔 P50 / P95 / P99 为 {spread(intervals(frames))} ms。设备为 {soak[0]["card"]}。此轮在加入整线校正及末轮手势、实验室优化之前启动；物理和帧时对照另用校正后的版本。双卡对照之后补了展竿位置的有效水域校验和实验室观察视角，不改变持竿物理。长测期间另有核显实拍、逻辑测试与构建，适合作稳定性检查。MX330 在首个采样点为 797 MHz，后续长时间为 139 MHz、72°C，长时间流畅度仍受限制。每两分钟主动回收 JS 堆。资源计数和堆大小不能等同于精确显存占用。

{soakRow}

## 固定时间步与受力

[模拟原值与回弹轨迹](../artifacts/05-A/sim.json)以 Node 直接执行同一物理类、池底和相同的动作输入。每行覆盖悬挂、入水、等待和提起。长帧注入 4 s，最多消费 0.1 s。默认两个子步，末两行是实验参数。第十秒采稳定倾角与浸没，漂脚接触后最后一次超出 5° 或 150～270 mm 浸没区间的时间差作为稳定时间。采样点取每个渲染帧末尾，峰值会随采样密度变化。

{rateTable}

默认两子步，10～120 FPS 及长帧样本的总长误差均在 0.435 mm 以内，倾角收敛至 1.35°。实验室改成单子步时，最差总长误差达 19.34 mm。

默认竿体弧长 3.600 m，最大偏差 {max(r["error"] for r in sim["rates"]):.3g} m，梢绳与首个线节点重合。100 轮外力测试每轮加载一秒、卸载三秒，方向随轮次变化，最大位移 {sim["load"]["peak"]:.3f} m，卸载后最迟约 {sim["load"]["worst"]:.3f} 秒回到距本轮起点 17 mm 内。运动校正后总长误差仅统计自由线组，线板固定和受控收放期间的有效长度不同。

## 蒙皮和状态机

[加速循环](../artifacts/05-A/cycles.json)由真实浏览器执行，首轮按 60 Hz 记录骨骼，其余轮按 0.1 秒驱动动作，内部物理仍分步。共 {cycle["cycles"]} 轮拿放、展开收起和垂放提线，{cycle["seats"]} 次完整落座，另有落座和起身反向、{len(cycle["interrupt"])} 个动作中断点。握柄漂移最大 {cycle["drift"]:.3g} m，归架矩阵元素最大差 {cycle["reset"]}，眼高误差 {cycle["seatError"]} m。钩眼最低世界 Y 为 {cycle["hook"]:.4f} m，距池底与障碍最小 {1000 * cycle["clearance"]:.1f} mm，漂脚与线节点差 {cycle["buoy"]} m，梢绳与主线差 {cycle["connection"]} m。240 个墙边、柜边、门边和近树转向样本中，竿体中心线与所检平面障碍最小距离 {min(r[3] for r in cycle["obstacles"]):.3f} m。该简化扫描不含所有枝叶、细小突出物或完整手臂表面。

右手蒙皮三角面与标称圆柱的最近净空，单位 mm。正值为分离距离。左手接触、袖口和双指间距以外部镜头另行检查。

{mesh}

关节角度均为度数，包含移入移出画面的过渡。左腕在撤离阶段接近限位，未做临床人体测量。

{joints}

## 兼容性和复现

[真实路线，共 {len(route["film"])} 帧](../artifacts/05-A/walk/route.json)　[生活与鱼类](../artifacts/05-A/actions/regression.json)　[重挂与中断](../artifacts/05-A/remount.json)　[输入](../artifacts/05-A/input/log.json)　[历史机位](../artifacts/05-A/regression/metrics.json)　[生产冒烟](../artifacts/05-A/smoke/production.json)

重挂记录共 {len(mounts)} 条，包含编译、加载、失败重试和资源未就绪时取消。注入 503 与普通页面错误分开。池塘实验室验证了鱼类接管、暂停与单步，另做鱼类实验室的口尾锚点检查。生产入口未记录页面错误。ANGLE 在编译时报告精度警告 X4122 及浮点除零警告 X4008，历史机位测试中也曾出现 X4008，未在本轮排除。

在项目根目录按需执行以下命令。基线服务 5296 从改动前的独立生产包启动。两个显卡基准串行运行，拍摄与计时分开。旧版验收脚本通过包装器重定向目录。

```powershell
pnpm typecheck
pnpm build
pnpm dev --port 5293 --strictPort
pnpm preview --host 127.0.0.1 --port 5295 --strictPort
node scripts/rod_sim.mjs
python -B scripts/rod_stress.py
python -B scripts/rod_input.py
python -B scripts/rod_walk.py
python -B scripts/rod_film.py
python -B scripts/rod_visual.py 5293 gallery
python -B scripts/rod_extra.py
python -B scripts/rod_soak.py
python -B scripts/rod_bench.py
python -B scripts/check.py --mx --url http://127.0.0.1:5293/ --out artifacts/05-A/regression
python -B scripts/check.py --smoke --url http://127.0.0.1:5295/ --out artifacts/05-A/smoke
python -B scripts/rod_regression.py actions
python -B scripts/rod_regression.py pond
python -B scripts/rod_regression.py mount
python -B scripts/rod_report.py
python -B scripts/rod_gallery.py
```
"""
    Path("docs/05-A-performance.md").write_text(report, encoding="utf8")
    return perf, rateTable, mesh, soakRow


if __name__ == "__main__":
    render()
