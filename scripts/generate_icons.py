import os
import subprocess
from PIL import Image

ICON_DIR = os.path.abspath("public/icons")
SVG_ANY_PATH = os.path.join(ICON_DIR, "icon.svg")
SVG_MASKABLE_TEMP = os.path.abspath("icon_maskable_temp.svg")
HTML_TEMP = os.path.abspath("generate_icons_temp.html")
SCREENSHOT_TEMP = os.path.abspath("icon_temp.png")

MASKABLE_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="lifelink-maskable-bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#E11D48" />
      <stop offset="45%" stop-color="#B91C1C" />
      <stop offset="100%" stop-color="#7F1D1D" />
    </linearGradient>
  </defs>
  <rect width="512" height="512" x="0" y="0" fill="url(#lifelink-maskable-bg)" />
  <g transform="translate(124, 124) scale(11)" stroke="white" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5" fill="none" />
    <path d="M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27" />
  </g>
</svg>
"""


def find_browser() -> str:
    candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    ]
    for path in candidates:
        if os.path.exists(path):
            return path
    raise FileNotFoundError("No Chromium browser (Edge/Chrome) found to rasterize SVG icons.")


def render_svg_to_png(browser: str, svg_path: str, transparent: bool) -> Image.Image:
    bg = "transparent" if transparent else "#B91C1C"
    html_content = f"""<!DOCTYPE html>
<html>
<head>
<style>
  html, body {{ margin: 0; padding: 0; background: {bg}; overflow: hidden; }}
  img {{ width: 512px; height: 512px; display: block; }}
</style>
</head>
<body>
  <img src="file:///{svg_path.replace(chr(92), '/')}" />
</body>
</html>"""

    with open(HTML_TEMP, "w", encoding="utf-8") as f:
        f.write(html_content)

    cmd = [
        browser,
        "--headless=new",
        "--disable-gpu",
        f"--default-background-color={'00000000' if transparent else 'FFB91C1C'}",
        "--window-size=512,512",
        f"--screenshot={SCREENSHOT_TEMP}",
        f"file:///{HTML_TEMP.replace(chr(92), '/')}",
    ]
    subprocess.run(cmd, check=True)
    mode = "RGBA" if transparent else "RGB"
    with Image.open(SCREENSHOT_TEMP) as img:
        return img.convert(mode)


def main() -> None:
    browser = find_browser()
    try:
        # 1. Standard ("any") transparent-corner squircle icons
        base_any = render_svg_to_png(browser, SVG_ANY_PATH, transparent=True)
        base_any.save(os.path.join(ICON_DIR, "icon-512.png"))
        base_any.resize((192, 192), Image.Resampling.LANCZOS).save(os.path.join(ICON_DIR, "icon-192.png"))

        img_32 = base_any.resize((32, 32), Image.Resampling.LANCZOS)
        img_32.save(os.path.join(ICON_DIR, "favicon-32x32.png"))
        base_any.resize((16, 16), Image.Resampling.LANCZOS).save(os.path.join(ICON_DIR, "favicon-16x16.png"))
        img_32.save("public/favicon.ico", format="ICO", sizes=[(16, 16), (32, 32), (48, 48)])

        # 2. Full-bleed opaque maskable & iOS icons (no white/transparent margins on circle crops)
        with open(SVG_MASKABLE_TEMP, "w", encoding="utf-8") as f:
            f.write(MASKABLE_SVG)
        base_maskable = render_svg_to_png(browser, SVG_MASKABLE_TEMP, transparent=False)
        base_maskable.save(os.path.join(ICON_DIR, "icon-maskable-512.png"))
        base_maskable.resize((192, 192), Image.Resampling.LANCZOS).save(
            os.path.join(ICON_DIR, "icon-maskable-192.png")
        )
        base_maskable.resize((180, 180), Image.Resampling.LANCZOS).save(
            os.path.join(ICON_DIR, "apple-touch-icon.png")
        )

        print("Successfully generated standard ('any') and full-bleed ('maskable') PWA icons!")
    finally:
        for temp in (HTML_TEMP, SCREENSHOT_TEMP, SVG_MASKABLE_TEMP):
            if os.path.exists(temp):
                os.remove(temp)


if __name__ == "__main__":
    main()
