"""对照页仅索引本轮实拍与本地参考，不依赖运行中的游戏。"""

from pathlib import Path
import json

root = Path("artifacts/05-A-R7-AB-1")
refs = {
    int(p.name[:2]): p.name
    for p in sorted(Path("tasks/assets/character").glob("*.png"))
}
phase = dict(
    Withdraw="撤回",
    ReachPhone="取机",
    LowerPhone="收机",
    TouchPhone="触屏",
    Idle="待机",
    RaiseWatch="抬腕",
    Reach="接近",
    Tip="倾斜",
    Lower="放下",
    Cancel="取消",
    InspectPhone="查看手机",
    Hold="持杯",
    RaisePhone="举机",
    LowerWatch="放下手腕",
    Turn="翻动",
    Sip="饮茶",
    Read="阅读",
    Pour="倒茶",
    Lift="提起",
    InspectWatch="看表",
)
data = {}
for role in ["base", "balanced", "tall"]:
    d = json.loads((root / role / "scene.json").read_text("utf8"))
    assert len(d) == (10 if role == "base" else 17), "先完成所有场景录制"
    data[role] = {}
    for act, rows in d.items():
        for i in range(len(rows)):
            for angle in ["side", "eye"]:
                assert (root / role / act / angle / f"{i}.jpg").stat().st_size > 1024
        data[role][act] = [phase.get(r["phase"], r["phase"]) for r in rows]
(root / "compare.html").write_text(
    Path(__file__)
    .with_suffix(".html")
    .read_text("utf8")
    .replace("__DATA__", json.dumps(dict(refs=refs, frames=data), ensure_ascii=False)),
    "utf8",
)
