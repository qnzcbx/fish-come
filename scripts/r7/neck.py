from session import *

with sync_playwright() as pw:
    b = browser(pw, "xe")
    for model in sys.argv[1:] or ["balanced", "tall"]:
        p = start(b, model)
        print(
            p.evaluate(
                '[cam.rotation.toArray(),cam.near,cam.fov,cam.position.toArray(),at("Neck").toArray(),at("Eye").toArray(),a.meshes.filter(m=>m.visible).map(m=>m.name)]'
            )
        )
        dest = out / "collar" / model
        for i, x in enumerate(
            [-0.30, -0.41, -0.47, -0.55, -0.62, -0.74, -0.88, -1.05, -1.26, -1.51]
        ):
            print(
                x,
                p.evaluate(
                    """x=>{cam.rotation.x=x;step();const ray=new T.Raycaster();ray.layers.enable(2);ray.setFromCamera(new T.Vector2(0,-.985),cam);return [cam.position.toArray().map(v=>v.toFixed(3)),ray.intersectObjects(a.meshes.filter(m=>m.visible),false).slice(0,2).map(h=>[h.object.name,h.distance])]}""",
                    x,
                ),
            )
            photo(p, dest / f"{i}.jpg")
        p.close()
    b.close()
