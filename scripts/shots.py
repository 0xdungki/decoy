# README screenshots from the running local server (node server.mjs).
# Run: PLAYWRIGHT_BROWSERS_PATH=D:/Tools/pw-browsers python scripts/shots.py
import os
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE', 'http://localhost:4317')
OUT = os.path.join(os.path.dirname(__file__), '..', 'docs')
os.makedirs(OUT, exist_ok=True)
W = 'HVCKSGqdg8RopqM6JeYQW2pq7CmnLeaQjJvFHr4DRSoj'

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)
    pg.goto(BASE, wait_until='networkidle'); pg.wait_for_timeout(1200)
    pg.screenshot(path=f'{OUT}/hero.png')
    pg.add_style_tag(content='html{scroll-behavior:auto}.bar{display:none}')
    pg.locator('#finding').screenshot(path=f'{OUT}/slope.png')
    pg.locator('#guide').screenshot(path=f'{OUT}/guide.png')
    pg.locator('#blind').screenshot(path=f'{OUT}/blind.png')
    pg.goto(f'{BASE}/?w={W}', wait_until='networkidle')
    pg.wait_for_selector('.species', timeout=90000); pg.wait_for_timeout(800)
    pg.add_style_tag(content='html{scroll-behavior:auto}.bar{display:none}')
    pg.locator('#result').screenshot(path=f'{OUT}/plate.png')
    b.close()
print('ok')
