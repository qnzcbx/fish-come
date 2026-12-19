"""嵌入逐帧索引，可离线核对同一采样时刻的真实画面。"""

from session import out, json, Path
from PIL import Image

index = {}
for role in ["balanced", "tall", "r3"]:
    base = out / "film" / role
    index[role] = frames = json.loads((base / "frames.json").read_text("utf8"))
    assert len(frames) == 22
    json.dumps(frames, allow_nan=False)
    for key, case in frames.items():
        for row in case["rows"]:
            row.pop("joints", None)
        for view in case["views"]:
            for i in range(len(case["rows"])):
                photo = base / key / view / f"{i}.jpg"
                with Image.open(photo) as frame:
                    frame.draft("RGB", (80, 45))
                    assert max(v[1] for v in frame.getextrema()) > 18, photo
(out / "compare.html").write_text(
    Path("scripts/r7/compare.html")
    .read_text("utf8")
    .replace(
        "__FILM_DATA__", json.dumps(index, ensure_ascii=False, separators=(",", ":"))
    ),
    "utf8",
)
