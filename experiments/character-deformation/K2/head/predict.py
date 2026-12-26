"""官方 GLR/GMR 分进程运行，缓存所有逐视图估计，不把图片传出本机。"""

from prepare import *
import sys, os, time

cache = ROOT / ".cache/gnm"
sys.path[:0] = [str(cache / "src"), str(cache / "pred/deps")]
os.environ.update(
    OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1", JAX_PLATFORMS="cpu", TF_CPP_MIN_LOG_LEVEL="2"
)
import numpy as np, psutil
from PIL import ImageDraw
from gnm.prediction.predictors import landmarks, gmr
from gnm.prediction.predictors.detectors import iterative_detector
from gnm.prediction.predictors.core import rectangle
from gnm.prediction.predictors.backends import tflite
from ai_edge_litert import compiled_model as cm


class DiskBackend(tflite.TFLiteBackend):
    """通过 LiteRT 文件 API 加载，避免构造含近 2 GB 权重的 Python bytes 副本。"""

    @classmethod
    def from_path(cls, path, *, options=None):
        path = Path(str(path))
        if path.is_dir():
            path = path / "model.tflite"
        cpu = cm.HardwareAccelerator.CPU
        opt = cm.Options(hardware_accelerators=cpu, cpu_options=cm.CpuOptions(num_threads=2))
        return cls(cm.CompiledModel.from_file(str(path), options=opt), accelerator=cpu)


def main(task):
    start = time.perf_counter()
    data = {}
    timings = {}
    if task == "glr":
        model = landmarks.LandmarkModel.from_custom_dir(str(cache / "pred/glr"))
        detector = iterative_detector.IterativeDetector(model=model)
        meta = json.loads((cache / "pred/glr/metadata.json").read_text())
        ids = meta["signatures"][0]["tasks"][0]["landmarks"]["landmark_indices"]
    else:
        assert task == "gmr"
        model = gmr.GMRModel.from_custom_dir(
            str(cache / "pred/gmr"), signature="inference", backend_cls=DiskBackend
        )
        detected = json.loads((HERE / "glr.json").read_text())
    target = HERE / task
    target.mkdir(exist_ok=True)
    for source in ("41h", "41a"):
        for i in [0, 1, 2, 4, 3]:
            key = f"{source}_{i}"
            before = time.perf_counter()
            im = Image.open(CROPS / (key + ".png")).convert("RGB")
            img = np.asarray(im)
            if task == "glr":
                boxes = detector.predict_from_image(img)
                if not boxes:
                    raise ValueError(key + " 找不到人脸")
                box = boxes[0]
                roi = model.roi_from_box(box)
                out = model.predict_from_image(img, roi=roi)
                pts = out.image_coordinates[0]
                sig = out.image_sigmas[0]
                data[key] = dict(
                    xy=pts.round(3).tolist(),
                    sigma=sig.round(3).tolist(),
                    indices=ids,
                    box=np.asarray(box.xyxy).tolist(),
                    transform=out.roi_to_source_transforms[0].tolist(),
                )
                d = ImageDraw.Draw(im)
                for pt, sigma in zip(pts, sig):
                    x, y = pt
                    d.ellipse(
                        (x - 1.3, y - 1.3, x + 1.3, y + 1.3),
                        fill=(
                            "#28dd94"
                            if sigma.mean() < 3
                            else "#ffbb44"
                            if sigma.mean() < 6
                            else "#f15566"
                        ),
                    )
                im.save(target / (key + ".jpg"), quality=95)
                print(key, box, np.percentile(sig, [10, 50, 90]), flush=True)
            else:
                x1, y1, x2, y2 = detected[key]["box"]
                box = rectangle.Rectangle(top_left=(x1, y1), size=(x2 - x1, y2 - y1))
                roi = model.roi_from_box(box)
                out = model.predict_from_rois([img], [roi])
                data[key] = {
                    n: getattr(out, n)[0].tolist()
                    for n in ("identity", "expression", "rotations", "translation")
                }
                print(key, data[key]["identity"][:5], flush=True)
            timings[key] = time.perf_counter() - before
            dump(task + ".json", data)
    print(task, time.perf_counter() - start, psutil.Process().memory_info(), flush=True)
    dump(
        task + "/timings.json",
        dict(
            total=time.perf_counter() - start,
            per_view=timings,
            peak_working_set=psutil.Process().memory_info().peak_wset,
        ),
    )


if __name__ == "__main__":
    main(sys.argv[1])
