"""同机位重渲染四份三维网格，不读取任何照片或旧渲染图。"""

import json
import sys

from PIL import Image, ImageDraw, ImageFont

sys.dont_write_bytecode = True
from measure import ABC, HERE, OLD, evaluate

# 复用原 07 的着色器、固定相机和弱透视投影，禁用旧目录的字节码缓存。
sys.path.insert(0, str(OLD / "head"))
import compare


def font(size, bold=False):
    return ImageFont.truetype("C:/Windows/Fonts/" + ("msyhbd.ttc" if bold else "msyh.ttc"), size)


DARK = "#131d1f"
WHITE = "#f2f4ef"
MUTED = "#b8c9c6"
MINT = "#a9e8cc"
AMBER = "#f3c491"
LINE = "#465a59"


def render(output):
    meshes, f, report = evaluate()
    assert "K2-C" in meshes
    labels = [
        ("07   C 原头", "独立网格，零表情"),
        ("旧 K2   ·   零表情", "拟合与雕刻后的几何"),
        ("旧 K2   ·   静息", "上轮实际展示的闭唇状态"),
        ("新 K2-C", "原头平移接入，零表情"),
    ]
    w = 660
    gutter = 14
    pad = 44
    xs = [pad + i * (w + gutter) for i in range(len(meshes))]
    width = xs[-1] + w + pad
    height = 2480
    canvas = Image.new("RGB", (width, height), DARK)
    draw = ImageDraw.Draw(canvas)

    def txt(x, y, s, size=30, color=WHITE, bold=False, anchor="lt"):
        draw.text((x, y), s, font=font(size, bold), fill=color, anchor=anchor)

    def line(y):
        draw.line((pad, y, width - pad, y), fill=LINE, width=2)

    txt(pad, 37, "05    /    C 原头接入 K2 后，哪里变了？", 53, WHITE, True)
    txt(width - pad, 55, "同一机位    /    同一光照    /    原头尺度", 29, MINT, True, "rt")
    line(126)
    for i, (tag, v) in enumerate(meshes.items()):
        x = xs[i]
        color = (MINT, AMBER, AMBER, MINT)[i]
        title, sub = labels[i]
        txt(x + 2, 160, title, 39, color, True)
        txt(x + 2, 222, sub, 28, MUTED)
        frame = {"v": v * 0.001, "f": f}
        front = compare.render(frame, "41h_0")
        side = compare.render(frame, "41h_1")

        def place(src, y, h, box, x=x):
            crop = src.crop(tuple(2 * u for u in box))
            assert abs(crop.width / crop.height - w / h) < 0.005
            canvas.paste(crop.resize((w, h), Image.Resampling.LANCZOS), (x, y))

        place(front, 282, 786, (191, 80, 639, 614))
        place(side, 1082, 660, (193, 182, 619, 608))
        place(front, 1756, 235, (284, 303, 548, 397))
        place(front, 2004, 238, (294, 451, 538, 539))
        # 每列标同一组在三维顶点上复测的数值，排版与相机彼此独立。
        feat = report["stages"][tag]["features"]
        txt(x + 2, 2280, "单眼宽", 28, MUTED)
        txt(x + 110, 2279, f"{feat['eye_width']:.2f} mm", 31, color, True)
        txt(x + 351, 2280, "外眦角", 28, MUTED)
        txt(x + 462, 2279, f"{feat['canthus_angle_deg']:+.2f}°", 31, color, True)
        txt(x + 2, 2339, "下颌宽", 28, MUTED)
        txt(x + 110, 2338, f"{feat['jaw_width']:.2f} mm", 31, color, True)
        txt(x + 351, 2339, "唇总高", 28, MUTED)
        lip = feat["lip_height"]
        txt(x + 462, 2338, f"{lip:.2f} mm", 31, color, True)
    line(2409)
    txt(
        pad,
        2431,
        "沿用 07 正面与斜前相机。扣除整体平移和旧版 1.015 倍缩放，按面部中心对齐。",
        27,
        MUTED,
    )
    old = report["stages"]["K2_rest"]["centered"]["hockey_mask"]["rms"]
    new = report["stages"]["K2-C"]["centered"]["hockey_mask"]["rms"]
    assert new < 0.001
    txt(
        width - pad,
        2431,
        f"相对原头的面部均方根偏差    旧 {old:.2f} mm    /    新 < 0.001 mm",
        27,
        MINT,
        True,
        "rt",
    )
    canvas.save(output, quality=96, subsampling=0, optimize=True)
    (HERE / "metrics.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf8"
    )
    print(output, compare.ctx.info["GL_RENDERER"])


if __name__ == "__main__":
    render(ABC / "boards/05-Why.jpg")

