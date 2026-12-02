# Renders a 1200x630 share card for every wallet in the study files to web/og/<wallet>.jpg.
# Needs the local server (node server.mjs). Run: python scripts/og/render.py
import json, os, asyncio
from playwright.async_api import async_playwright
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'web', 'og'); os.makedirs(OUT, exist_ok=True)
rows = {}
for f in ['study', 'study-gmgn', 'study-pumpfun', 'study-fomo']:
    for r in json.load(open(os.path.join(ROOT, 'web', 'data', f + '.json'), encoding='utf-8'))['rows']:
        if r.get('followerRoi', {}).get('2') is not None or r.get('followerRoi', {}).get(2) is not None:
            rows.setdefault(r['wallet'], r)
card = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'card.html'), encoding='utf-8').read()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1200, 'height': 630})
        await pg.route('**/og-card', lambda route: route.fulfill(body=card, content_type='text/html'))
        await pg.goto('http://localhost:4317/og-card', wait_until='networkidle'); await pg.evaluate('document.fonts.ready')
        for i, (w, r) in enumerate(rows.items()):
            fr = r['followerRoi']; f2 = fr.get('2', fr.get(2))
            await pg.evaluate('r => paint(r)', {'wallet': w, 'name': r.get('name'), 'trips': r['trips'], 'verdict': r['verdict'], 'leaderRoi': r['leaderRoi'], 'f2': f2})
            await pg.screenshot(path=os.path.join(OUT, w + '.jpg'), type='jpeg', quality=72)
        await b.close()
    meta = {w: {'v': r['verdict'], 'L': r['leaderRoi'], 'F': r['followerRoi'].get('2', r['followerRoi'].get(2)), 'n': r['trips'], 'name': r.get('name')} for w, r in rows.items()}
    json.dump(meta, open(os.path.join(OUT, 'meta.json'), 'w'), separators=(',', ':'))
    print('cards', len(rows))
asyncio.run(main())
