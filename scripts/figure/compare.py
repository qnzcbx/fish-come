"""汇总本轮真实浏览器采样。在磁盘上直接打开即可，不需要额外服务。"""

from pathlib import Path
import json

a, b = [Path("artifacts/05-A-R" + n) for n in ("4", "5")]
images = {}


def add(label, file):
    if not file.exists() and file.name.startswith("initial-"):
        return
    if not file.exists() and file.parent.name == "baseline":
        file = a / "baseline-recheck" / file.name
    assert file.exists(), file
    images[label] = (
        "../" + file.parent.relative_to("artifacts").as_posix() + "/" + file.name
    )


for j, title in enumerate(
    ["整体", "放松", "落座", "钓鱼", "低头", "棉麻", "基模", "接触"]
):
    f = next(Path("tasks/assets/character").glob(f"0{j + 1}-*"), None)
    if f is None:
        continue
    images["参考 · " + title] = "../../" + f.as_posix()
for n, name in [
    (0, "正面"),
    (1, "背面"),
    (2, "侧面"),
    (8, "斜前"),
    (5, "主观"),
    (4, "俯视"),
]:
    add("R3 · " + name, a / "baseline" / f"0-{n}.jpg")
for p, name in [(5, "放松坐姿"), (8, "展竿"), (9, "等待"), (4, "屈肘")]:
    add("R3 · " + name, a / "baseline" / f"{p}-8.jpg")
for model, name in [
    ("base", "R4"),
    ("makehuman", "人体候选 A"),
    ("quaternius", "人体候选 B"),
    ("angler", "R5"),
]:
    for i, v, k in [
        (0, 0, "正面"),
        (0, 8, "斜前"),
        (5, 2, "坐姿侧面"),
        (14, 8, "屈肘"),
        (2, 0, "外展"),
    ]:
        add(name + " · " + k, a / "candidates" / f"{model}-{i}-{v}.jpg")
for d, prefix, keys in [
    (
        a / "anatomy",
        "白模",
        "side 侧面 back 背面 shoulder 肩 elbow 肘 knee 膝 sport 训练服 initial-eye 初版俯视 initial-elbow 初版屈肘",
    ),
    (a / "skeleton", "诊断", "weights 上臂权重 proxy 接触代理 rig-1 骨架"),
    (
        b / "clothing",
        "成衣",
        "right 右侧 left 左侧 back 背面 above 俯视 collar 翻领 sleeve 上臂 cuff 卷袖 bend 屈肘 deep 深屈 carry 携竿 extend 展竿",
    ),
    (
        b / "seated",
        "坐姿",
        "5-8 放松 5-2 放松侧面 11-0 标准 11-2 标准侧面 9-8 持竿 9-3 持竿侧面 5-13 膝盖",
    ),
    (
        b / "deformation",
        "修正",
        "initial-4 初版衣摆 initial-7 初版肩部 seat-0 关闭修正 seat-1 启用修正 mode5 线框 mode6 法线 mode7 棋盘格",
    ),
    (b / "materials", "光照", "0 柔光 1 白天 2 黄昏 3 小屋 4 强侧光"),
    (
        b / "first-person",
        "眼点",
        "0-5-1280 站立 9-14-1280 持竿 9-6-1280 左下 9-7-1280 右下 9-14-1440 宽屏 9-14-750 窄屏 8-18-1280 双手 8-18-750 双手窄屏 5-15-1280 垂直 16-18-1280 腕表 18-18-1280 捏线 19-18-1280 茶杯 20-18-1280 翻页 21-18-1280 手机",
    ),
]:
    for k, title in zip(*[iter(keys.split())] * 2):
        add(prefix + " · " + title, d / (k + ".jpg"))
for i, title in [
    (7, "携竿"),
    (8, "夹梢"),
    (9, "握柄"),
    (16, "抬腕"),
    (18, "捏线"),
    (19, "茶杯"),
    (20, "翻页"),
    (21, "手机"),
    (5, "搭膝"),
]:
    for v, k in [(12, "手背"), (16, "掌面"), (17, "侧向")]:
        add(title + " · " + k, a / "hands" / f"{i}-{v}.jpg")
template = Path(__file__).with_name("review.html").read_text(encoding="utf8")
for d in (a, b):
    (d / "compare.html").write_text(
        template.replace("IMAGES_DATA", json.dumps(images, ensure_ascii=False)).replace(
            "INITIAL_SELECTION", "0" if d == a else "1"
        ),
        encoding="utf8",
    )
