"""官方 FirstOrderFitter 的独立支路，顺序读取轻量 GLR、上个进程实跑 GMR 的缓存。"""

import os, sys

os.environ.update(
    XLA_FLAGS="--xla_cpu_multi_thread_eigen=false",
    XLA_PYTHON_CLIENT_PREALLOCATE="false",
    JAX_PLATFORMS="cpu",
    OPENBLAS_NUM_THREADS="1",
    OMP_NUM_THREADS="1",
)
from prepare import *
import time

start = time.perf_counter()
cache = ROOT / ".cache/gnm"
sys.path[:0] = [str(cache / "src"), str(cache / "pred/deps")]
import numpy as np, psutil, dataclasses
import jax, jax.numpy as jnp
from gnm.shape import gnm_numpy, gnm_jax
from gnm.prediction.predictors import landmarks
from gnm.prediction.predictors.detectors import iterative_detector
from gnm.prediction.fitter import first_order_fitter, forward, collection, parameters
from gnm.prediction.fitter.losses import face_losses
from gnm.prediction.fitter.processors import (
    box,
    image_io,
    intrinsics,
    landmark_weights,
    pnp_initializer,
    pipeline,
)
from gnm.prediction.fitter.processors import landmarks as proc
from gnm.prediction.fitter.scenarios import collection_builder, presets, scenario


def main(letter, steps):
    src = dict(A=["41h"], B=["41a"], C=["41h", "41a"])[letter]
    keys = [f"{s}_{i}" for s in src for i in [0, 1, 2, 4]]
    images = [str(CROPS / (k + ".png")) for k in keys]
    observations = json.loads((HERE / "gmr.json").read_text())
    glr = json.loads((HERE / "glr.json").read_text())
    head = gnm_numpy.GNM.from_custom_file(str(cache / "gnm_head.npz"))
    jm = gnm_jax.GNM.from_gnm(head)
    model = landmarks.LandmarkModel.from_custom_dir(str(cache / "pred/glr"))
    detector = iterative_detector.IterativeDetector(model=model)
    sc = scenario.Scenario.SINGLE_PERSON_IMAGES
    builder = collection_builder.CollectionBuilder.from_scenario(
        sc, gnm_np=head, image_processor=image_io.ImageProcessor.from_images(images)
    )
    pipe = pipeline.ProcessorPipeline(
        processors=(
            builder.processors[0],
            box.IndependentImageBoxProcessor(detector=detector),
            proc.DenseLandmarksProcessor(model=model, batch_size=1, refinement_steps=0),
            *builder.processors[1:],
            landmark_weights.OutOfFrameWeightsProcessor(),
            intrinsics.IntrinsicsFromImageSizeProcessor(focal_scale=4.0),
        )
    )
    print("load", time.perf_counter() - start, jax.devices(), flush=True)
    c, p = pipe.process(collection.Collection(), parameters.FittingParameters())
    print("GLR", time.perf_counter() - start, c.landmarks.weights.shape, flush=True)
    # 使用已缓存的 GMR 逐图预测。共享身份取均值；逐视图表情、眼球、下颌保留；根骨位姿交给 PnP。
    seed = {}
    for name in ("identity", "expression", "rotations", "translation"):
        val = np.stack([observations[k][name] for k in keys]).astype(np.float32)
        if name == "identity":
            val = val.mean(axis=0)
        attr = getattr(p.gnm, name)
        seed[name] = attr.replace(value=jnp.asarray(val.reshape(attr.value.shape)))
    p = p.replace(gnm=p.gnm.replace(**seed))
    # 降低刘海、耳上缘、远侧及不可见口内权重。
    lm = c.landmarks
    w = np.array(lm.weights)
    for j, key in enumerate(keys):
        ii = np.array(glr[key]["indices"])
        x, y, z = (head.template_vertex_positions[ii] * 1000.0).T
        g = np.full(len(ii), 0.7 if "41a" in key else 1.0)
        g[head.vertex_group("skin_exterior")[ii] < 0.5] *= 0.05
        g[y < 176] *= 0.2
        if "41a" in key:
            g[(y > 315) | (np.abs(x) > 59)] *= 0.08
        if key[-1] in "24":
            g[x * (1 if key[-1] == "2" else -1) < -2] *= 0.1
        w[0, j, 0] *= g
    c = c.replace(landmarks=lm.replace(weights=jnp.asarray(w)))
    c, p = pnp_initializer.GNMPnPInitializer(gnm_np=head, batch_size=1).process(c, p)
    print(
        "PnP",
        time.perf_counter() - start,
        p.gnm.identity.value.shape,
        p.gnm.translation.value,
        flush=True,
    )
    stages = presets.same_person_preset()
    if steps != stages[0].num_steps:
        stages = (
            dataclasses.replace(
                stages[0], num_steps=steps, learning_rate=presets.warmup_cosine_schedule(steps)
            ),
        )
    fitter = first_order_fitter.FirstOrderFitter(
        stages=stages,
        forward_fn=lambda parameters, collection: forward.landmark_fitting_forward(
            gnm_jnp=jm, parameters=parameters, collection=collection
        ),
        losses=face_losses.build_face_loss(gnm_np=head, include_anatomical_terms=False),
        verbose=True,
    )
    out = fitter.fit(collection=c, parameters=p)
    q = out.parameters
    args = {k: np.asarray(getattr(q.gnm, k).value) for k in seed}
    args["identity"] = args["identity"].reshape(-1)
    ext, intr = q.camera.get_opencv_matrices()
    v = head(identity=args["identity"])
    assert np.isfinite(v).all()
    path = HERE / "official"
    path.mkdir(exist_ok=True)
    np.savez(
        path / f"{letter}.npz",
        v=v,
        f=head.triangles,
        **args,
        camera_extrinsic=np.asarray(ext),
        camera_intrinsic=np.asarray(intr),
        views=keys,
    )
    record = dict(
        elapsed=time.perf_counter() - start,
        peak_working_set=psutil.Process().memory_info().peak_wset,
        model="GLR edge_xxs + GMR vit_large + GNMPnPInitializer + FirstOrderFitter",
        scenario=sc.name,
        views=keys,
        steps=out.num_steps_executed,
        losses={k: float(v) for k, v in out.final_losses.items()},
        camera_intrinsic=np.asarray(intr).tolist(),
    )
    dump(f"official/{letter}.json", record)
    print(record, flush=True)


if __name__ == "__main__":
    main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 2000)
