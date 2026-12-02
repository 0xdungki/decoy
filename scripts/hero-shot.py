# Full-res screenshots of the running local site (hero with WebGL). Usage: python scripts/hero-shot.py [w h] [path]
import os, sys
from playwright.sync_api import sync_playwright
w, h = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (1440, 900)
path = sys.argv[3] if len(sys.argv) > 3 else '/'
out = os.environ.get('OUT', 'D:/Temp/shot')
with sync_playwright() as p:
    b = p.chromium.launch(args=['--window-position=-3000,0', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-features=CalculateNativeWinOcclusion', f'--window-size={w},{h+140}'], headless=False)
    pg = b.new_page(viewport={'width': w, 'height': h})
    pg.goto('http://localhost:4317' + path, wait_until='networkidle'); pg.wait_for_timeout(3500)
    pg.screenshot(path=out + '-hero.jpg', quality=88)
    if os.environ.get('FULL'):
        pg.mouse.wheel(0, h); pg.wait_for_timeout(500)
        pg.evaluate("document.querySelectorAll('.rv').forEach(n=>n.classList.add('in'))"); pg.wait_for_timeout(1200)
        pg.screenshot(path=out + '-full.jpg', full_page=True, quality=80)
    print(pg.evaluate("document.documentElement.className"))
    b.close()
