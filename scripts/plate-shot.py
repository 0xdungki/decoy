# Screenshot of the wallet plate and a mobile hero, from the running local server.
import os
from playwright.sync_api import sync_playwright
out = os.environ['OUT']
ARGS = ['--window-position=-3000,0', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-features=CalculateNativeWinOcclusion']
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS, headless=False)
    pg = b.new_page(viewport={'width': 1440, 'height': 900})
    pg.goto('http://localhost:4317/?w=HVCKSGqdg8RopqM6JeYQW2pq7CmnLeaQjJvFHr4DRSoj', wait_until='networkidle')
    pg.wait_for_selector('.species', timeout=90000); pg.wait_for_timeout(1500)
    pg.locator('#result').screenshot(path=out + '-plate.jpg', quality=82)
    m = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    m.goto('http://localhost:4317/', wait_until='networkidle'); m.wait_for_timeout(3500)
    m.screenshot(path=out + '-mobile.jpg', quality=82)
    b.close()
print('ok')
