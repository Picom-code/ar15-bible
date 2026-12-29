"""Make site/img/preview.png, the picture shown when the link is shared. uv run --no-project --with playwright python preview.py"""
from pathlib import Path
from playwright.sync_api import sync_playwright
SITE = Path(__file__).resolve().parent.parent / 'site'
html = f"""<base href="{SITE.as_uri()}/"><link rel="stylesheet" href="style.css"><style>
html,body{{margin:0;background:#000;width:1200px;height:630px;overflow:hidden}} .c{{position:relative;width:1200px;height:630px;background:#000}}
h1{{position:absolute;left:56px;top:44px;margin:0;font:600 76px/1 Geist;letter-spacing:-.04em;color:#fff}} p{{position:absolute;left:60px;top:136px;margin:0;font:400 29px/1.3 Geist;color:#a9b1b4}}
img{{position:absolute;left:50px;top:228px;width:1100px;filter:sepia(.35) hue-rotate(150deg) saturate(.8) brightness(1.08)}} i{{position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.3) 0 1px,transparent 1px 3px)}}</style>
<div class="c"><h1>Pico’s AR15 Bible</h1><p>Eight builds, $1,000 to $3,000 and up. Parts, prices and how they shoot.</p><img src="img/b3000-r-raster.webp"><i></i></div>"""
tmp = SITE / '_preview.html'; tmp.write_text(html, encoding='utf8')
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='C:/Program Files/Google/Chrome/Application/chrome.exe'); t = b.new_page(viewport={'width': 1200, 'height': 630})
        t.goto(tmp.as_uri()); t.evaluate("Promise.all([document.fonts.ready, document.querySelector('img').decode()])"); t.screenshot(path=str(SITE / 'img' / 'preview.png')); b.close()
finally: tmp.unlink()
print('preview.png', (SITE / 'img' / 'preview.png').stat().st_size, 'bytes')
