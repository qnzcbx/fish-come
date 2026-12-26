"""仅在内存重绘 K2 最大超采样帧。Windows PDH 按本进程 PID 跟踪显存，无外部进程。"""

import ctypes as ct, os, sys, threading, time, json, hashlib
from pathlib import Path

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent))
os.environ["OPENBLAS_NUM_THREADS"] = "1"
from shoot import Studio, package, props, cams
import psutil

pid = os.getpid()
pdh = ct.WinDLL("pdh.dll")
u32 = ct.c_uint32


class Value(ct.Structure):
    _fields_ = [("status", u32), ("value", ct.c_int64)]


class Entry(ct.Structure):
    _fields_ = [("instance", ct.c_wchar_p), ("counter", Value)]


def call(name, *args, extra=()):
    rc = getattr(pdh, name)(*args) & 0xFFFFFFFF
    if rc != 0 and rc not in extra:
        raise OSError(f"{name} 0x{rc:08x}")
    return rc


class Query:
    def __init__(self):
        self.q = ct.c_void_p()
        call("PdhOpenQueryW", None, 0, ct.byref(self.q))
        self.handles = {}
        for k in ("Dedicated Usage", "Shared Usage", "Total Committed"):
            h = ct.c_void_p()
            call(
                "PdhAddEnglishCounterW",
                self.q,
                ct.c_wchar_p("\\GPU Process Memory(*)\\" + k),
                0,
                ct.byref(h),
            )
            self.handles[k] = h

    def sample(self):
        call("PdhCollectQueryData", self.q)
        rows = {}
        for name, h in self.handles.items():
            sz = u32()
            cnt = u32()
            call(
                "PdhGetFormattedCounterArrayW",
                h,
                0x8400,
                ct.byref(sz),
                ct.byref(cnt),
                None,
                extra=(0x800007D2,),
            )
            if not sz.value:
                continue
            buf = ct.create_string_buffer(sz.value)
            call("PdhGetFormattedCounterArrayW", h, 0x8400, ct.byref(sz), ct.byref(cnt), buf)
            for row in ct.cast(buf, ct.POINTER(Entry * cnt.value)).contents:
                if row.instance.startswith(f"pid_{pid}_") and row.counter.status in (0, 1):
                    rows.setdefault(row.instance, {})[name] = row.counter.value
        return rows

    def close(self):
        call("PdhCloseQuery", self.q)


def run():
    counter = Query()
    start = time.perf_counter()
    state = "init"
    data = []
    errors = []
    stop = threading.Event()

    def sample():
        try:
            rows = counter.sample()
            if rows:
                data.append(dict(t_s=round(time.perf_counter() - start, 4), state=state, bytes=rows))
        except OSError as exc:
            errors.append(str(exc))

    def poll():
        while not stop.is_set():
            sample()
            stop.wait(0.04)

    thread = threading.Thread(target=poll, daemon=True)
    thread.start()

    def pixels(cam):
        fr = cam["frame"]
        w, h = [round(n * fr["ss"]) for n in fr["size"]]
        return w * h

    code = "hero07"
    assert pixels(cams[code]) == max(map(pixels, cams.values()))
    camera = cams[code]
    act = camera["pose"]
    st = Studio()
    state = "context"
    time.sleep(0.35)
    state = "geometry"
    _, scene, p, base = next(package("K2", [act]))
    props(scene, act, p, base)
    st.bind(scene, camera["mode"])
    st.ctx.finish()
    state = "bound"
    time.sleep(0.4)
    state = "draw"
    t = time.perf_counter()
    im = st.frame(**camera["frame"])
    st.ctx.finish()
    frame_s = time.perf_counter() - t
    state = "resident"
    time.sleep(1.7)
    stop.set()
    thread.join()
    sample()
    counter.close()
    peaks = {}
    for tag in ("context", "geometry", "bound", "draw", "resident", "all"):
        part = [j for j in data if j["state"] == tag or tag == "all"]
        if not part:
            continue
        peaks[tag] = {
            k: round(max(sum(d.get(k, 0) for d in j["bytes"].values()) for j in part) / 1048576, 3)
            for k in counter.handles
        }
    summary = dict(
        pid=pid,
        version="K2",
        camera=code,
        mode=camera["mode"],
        size=im.size,
        internal_size=st.size,
        device=st.ctx.info["GL_RENDERER"],
        rgb_sha256=hashlib.sha256(im.tobytes()).hexdigest(),
        draw_seconds=round(frame_s, 4),
        working_set_peak_MiB=round(psutil.Process().memory_info().peak_wset / 1048576, 2),
        source="PDH GPU Process Memory, pid filter, nominal 40 ms plus collection overhead",
        peak_MiB=peaks,
        errors=errors,
        sample_count=len(data),
    )
    print(summary, flush=True)
    (here / "gpu.json").write_text(json.dumps(dict(**summary, samples=data), indent=2), encoding="utf8")
    if not data:
        raise RuntimeError("未获得本进程的 GPU 内存实例")


if __name__ == "__main__":
    run()
