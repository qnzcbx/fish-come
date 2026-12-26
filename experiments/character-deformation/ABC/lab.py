"""陈彦然 · GNM 本地实验。坐标一律米，Y 上 Z 前。"""

import os, sys, time, json, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent
os.chdir(ROOT)
CACHE = Path(os.environ.get("FISH_GNM_CACHE", ROOT.parents[2] / ".cache" / "gnm"))
sys.path.insert(0, str(CACHE / "src"))
import numpy as np
import psutil
from gnm.shape import gnm_numpy, gnm_utils
from scipy.spatial.transform import Rotation as R

for d in ("data", "webdata", "renders", "boards", "checks"):
    Path(d).mkdir(exist_ok=True)


def save(path, raw):
    Path(path).write_text(
        json.dumps(
            raw,
            ensure_ascii=False,
            indent=2,
            default=lambda x: x.tolist() if hasattr(x, "tolist") else str(x),
        ),
        encoding="utf8",
    )


def model(part="body"):
    return gnm_numpy.GNM.from_custom_file(str(CACHE / f"gnm_{part}.npz"))


def regions(g):
    return {
        k: np.asarray(v)
        for k, v in gnm_utils.region_to_component_indices_map(gnm_utils.BasisType.IDENTITY, g).items()
    }


def mem():
    return psutil.Process().memory_info().peak_wset / 2**20


def load(path):
    with np.load(path) as z:
        return dict(z)
