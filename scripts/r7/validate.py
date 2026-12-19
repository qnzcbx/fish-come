from session import *

with sync_playwright() as pw:
    b = browser(pw, "xe")
    for model in sys.argv[1:] or ["balanced", "tall"]:
        p = start(b, model, film=False)
        p.evaluate("F.stage(2.47,-1.95,true)")
        p.wait_for_function("c.pond()?.fish?.ready", timeout=90000)
        p.evaluate("c.view(0)")
        p.evaluate(Path("scripts/r7/stage.js").read_text("utf8"))
        d = p.evaluate(Path("scripts/r7/validate.js").read_text("utf8"))
        print(model, d, p.errors, flush=True)
        assert not p.errors and not d["collar"]
        save(out / "qa" / (model + ".json"), d)
        p.close()
    b.close()
