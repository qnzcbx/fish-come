"""仅下载 GNM Prediction 的两个 Google 公开检查点。本地核对 SHA-256 后使用。"""

from prepare import *
import shutil, urllib.request

ARTIFACTS = {
    "glr": ("e7139c988ea7c1c6f0fc481fc0a5d7198f0f217a", "glr_head_small"),
    "gmr": ("d035e2875e132e7b82924862c5e05974b041364c", "gmr_head"),
}


def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def download():
    manifest = json.loads((HERE / "cache-manifest.json").read_text("utf8"))
    for task, (rev, label) in ARTIFACTS.items():
        for name in ("metadata.json", "model.tflite"):
            key = f"pred/{task}/{name}"
            path = ROOT / ".cache/gnm" / key
            path.parent.mkdir(exist_ok=True, parents=True)
            expected = manifest[key]["sha256"]
            if not path.exists():
                tmp = path.with_suffix(path.suffix + ".download")
                url = (
                    f"https://huggingface.co/google/{task}-v4/resolve/{rev}/v4_0/tflite/{label}/{name}"
                )
                with urllib.request.urlopen(url, timeout=180) as src, tmp.open("wb") as dst:
                    shutil.copyfileobj(src, dst, length=2**20)
                if sha(tmp) != expected:
                    raise ValueError(f"文件校验失败 {tmp}")
                tmp.rename(path)
            if sha(path) != expected:
                raise ValueError(f"缓存校验失败 {path}")
            print(f"{key}  {expected}")


if __name__ == "__main__":
    download()
