"""同机位正交灰模。用可见解剖点和各自的体表核对 K0、K2 两种拓扑。"""

from compare import *
from scipy.spatial.transform import Rotation

data = HERE.parent / "data"
k0 = HERE.parent / "k0"
out = HERE / "anatomy"
out.mkdir(exist_ok=True)


def load(name):
    q = np.load(k0 / "base.npz" if name == "K0" else data / (name + ".npz"))
    v, f = q["v"], q["f"]
    if name == "K0":
        f = np.vstack([f, np.load(k0 / "eye.npz")["f"] + len(v)])
        v = np.vstack([v, q["eye"]])
    return dict(v=v, f=f[np.all(v[:, 1][f] > 1.575, axis=1)])


def photos():
    cam["origin_xyz_mm"] = [0.0, 1730.0, 35.0]
    for name in ["K0", "K2"]:
        model = load(name)
        for idx, a in enumerate((0, -90)):
            cam["views"]["anatomy"] = dict(
                rotation_matrix_yxz=Rotation.from_euler("y", a, degrees=True).as_matrix().tolist(),
                pixel_per_mm=3.0,
                origin_xy_px=[414.0, 414.0],
            )
            im = render(model, "anatomy")
            im.save(out / f"{name}_{idx}.png")
            im.resize((828, 828), Image.Resampling.LANCZOS).save(out / f"{name}_{idx}.jpg", quality=95)


if __name__ == "__main__":
    photos()
