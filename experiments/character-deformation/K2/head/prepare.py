"""从已目视检查的三张六视图原图分别取景。坐标半开区间，所有标注均为裁切后像素。"""

from pathlib import Path
import json, hashlib
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
CROPS = HERE / "crops"
CROPS.mkdir(exist_ok=True)


def dump(path, data):
    (HERE / path).write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf8")


def main():
    manifest = {}
    for which in ("41a", "41h", "41k"):
        file = next((ROOT / "tasks/assets/character").glob(which + "-*.jpeg"))
        sha = hashlib.sha256(file.read_bytes()).hexdigest()
        with Image.open(file) as img:
            assert img.size == (2496, 1664)
            for i, (x, y) in enumerate(
                ((0, 0), (834, 0), (1668, 0), (0, 836), (834, 836), (1668, 836))
            ):
                key = f"{which}_{i}"
                box = (x, y, x + 828, y + 828)
                img.crop(box).save(CROPS / (key + ".png"))
                role = "check" if which == "41k" or i == 5 else ("holdout" if i == 3 else "fit")
                manifest[key] = dict(
                    source=file.relative_to(ROOT).as_posix(),
                    sha256=sha,
                    rect_xyxy=box,
                    scale=1,
                    mirrored=False,
                    yaw_prior_deg=[0, -32, -90, 32, 90, 180][i],
                    role=role,
                    occlusion=(
                        (
                            "整张脸不可见"
                            if i == 5
                            else "远侧眼与远侧耳"
                            if i in [2, 4]
                            else "远耳及部分远侧轮廓"
                            if i in [1, 3]
                            else "无明显自遮挡"
                        )
                        + ("、头发遮挡眉额和耳上缘" if which == "41a" else "")
                    ),
                    weight=(
                        [1, 0.82, 0.92, 0.8, 0.92, 0][i] * (0.68 if which == "41a" else 1.0)
                        if which != "41k"
                        else 0
                    ),
                )
    dump("crops.json", manifest)


if __name__ == "__main__":
    main()
