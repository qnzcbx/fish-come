"""锁定研究用的 CC0 数据。只下载模型数据，不安装或执行第三方插件。"""

from pathlib import Path
import hashlib
from urllib.request import urlopen

base = "https://raw.githubusercontent.com/makehumancommunity/makehuman/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/"
files = {
    "hands/mh-base.obj": (
        base + "3dobjs/base.obj",
        "8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c",
    ),
    "hands/mh-default.mhskel": (
        base + "rigs/default.mhskel",
        "99f179bce0aa850b45d4191a1d0d234c5851f881c057439470ded3bddf729a24",
    ),
    "hands/mh-default_weights.mhw": (
        base + "rigs/default_weights.mhw",
        "0f3641d651ae3d00ad6b4ccee43142edb109d3bd909d27d9e4139ef1beed8625",
    ),
    "asian-male-young.gz": (
        "https://raw.githubusercontent.com/makehumancommunity/mpfb2/232321450cb8f1090efb30dd70465c6749dc94d6/src/mpfb/data/targets/macrodetails/asian-male-young.target.gz",
        "0928ed8b9f08f60afb9884cf9e9f33a939ed3a85d7f136de9ccc88a76981d6d7",
    ),
    "q.glb": (
        "https://raw.githubusercontent.com/programasweights/avatar/main/public/assets/character.glb",
        "d6f3b64cab629f6ddca9ba063811aeffd3663a8a4e49ade47cd9505dc2bbd70f",
    ),
}


def check():
    for name, (url, digest) in files.items():
        file = Path(".cache") / name
        file.parent.mkdir(parents=True, exist_ok=True)
        data = file.read_bytes() if file.exists() else urlopen(url, timeout=60).read()
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError(name)
        if not file.exists():
            file.write_bytes(data)


if __name__ == "__main__":
    check()
