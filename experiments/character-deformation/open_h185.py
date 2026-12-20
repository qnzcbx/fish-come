"""打开配对过的独立 Humanoit 浏览器。对照页本身无需运行此脚本。"""

from pathlib import Path
import os

from playwright.sync_api import sync_playwright


def main():
    home = Path(
        os.environ.get("H185_HOME", Path(os.environ["LOCALAPPDATA"]) / "Humanoit")
    )
    profile = home / "research-profile"
    if not profile.is_dir():
        raise FileNotFoundError("本机找不到已配对的研究配置，请先在官方编辑器中配对。")
    with sync_playwright() as pw:
        ctx = pw.chromium.launch_persistent_context(
            profile, headless=False, args=["--force-low-power-gpu"], no_viewport=True
        )
        tab = ctx.pages[0] if ctx.pages else ctx.new_page()
        tab.goto("http://127.0.0.1:5848/editor", wait_until="domcontentloaded")
        # 只打开既有配置，配对、许可、工程和导出都由使用者在编辑器内操作。
        tab.wait_for_event("close", timeout=0)


if __name__ == "__main__":
    main()
