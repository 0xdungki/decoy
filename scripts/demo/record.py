# Records the DECOY demo from the running local site (node server.mjs) with designed on-page text.
# Frames come from the Chrome screencast (GPU, headful, off-screen); audio cues are logged for the mix.
# Run: PLAYWRIGHT_BROWSERS_PATH=D:/Tools/pw-browsers python scripts/demo/record.py OUTDIR
import asyncio, base64, json, os, sys, time, urllib.request
from playwright.async_api import async_playwright

OUT = sys.argv[1]
os.makedirs(f'{OUT}/frames', exist_ok=True)
BASE = 'http://localhost:4317'
MOLT = 'HVCKSGqdg8RopqM6JeYQW2pq7CmnLeaQjJvFHr4DRSoj'
HERE = os.path.dirname(os.path.abspath(__file__))
frames, cues = [], []

async def main():
    urllib.request.urlopen(f'{BASE}/api/analyze?wallet={MOLT}', timeout=120).read()   # warm the server memo
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=False, args=['--window-position=-3000,0', '--window-size=1920,1200',
            '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
            '--disable-background-timer-throttling', '--disable-features=CalculateNativeWinOcclusion', '--autoplay-policy=no-user-gesture-required'])
        ctx = await b.new_context(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1)
        pg = await ctx.new_page()
        await pg.goto(BASE + '/', wait_until='networkidle')
        await pg.add_style_tag(content='html::-webkit-scrollbar{display:none} html{scroll-behavior:auto!important}')
        await pg.add_script_tag(path=os.path.join(HERE, 'director.js'))
        await pg.evaluate("""() => { window.glide=(y,ms=1600)=>new Promise(res=>{const y0=scrollY,t0=performance.now();
          const e=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;(function f(n){const k=Math.min(1,(n-t0)/ms);scrollTo(0,y0+(y-y0)*e(k));k<1?requestAnimationFrame(f):res()})(t0)});
          window.yOf=s=>document.querySelector(s).getBoundingClientRect().top+scrollY; }""")
        cdp = await ctx.new_cdp_session(pg)
        def on_frame(ev):
            i = len(frames); fn = f'{OUT}/frames/{i:06d}.jpg'
            with open(fn, 'wb') as f: f.write(base64.b64decode(ev['data']))
            frames.append((ev['metadata']['timestamp'], fn))
            asyncio.ensure_future(cdp.send('Page.screencastFrameAck', {'sessionId': ev['sessionId']}))
        cdp.on('Page.screencastFrame', on_frame)
        await pg.reload(wait_until='networkidle')
        await pg.add_style_tag(content='html::-webkit-scrollbar{display:none} html{scroll-behavior:auto!important}')
        await pg.add_script_tag(path=os.path.join(HERE, 'director.js'))
        await pg.evaluate("""() => { window.glide=(y,ms=1600)=>new Promise(res=>{const y0=scrollY,t0=performance.now();
          const e=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;(function f(n){const k=Math.min(1,(n-t0)/ms);scrollTo(0,y0+(y-y0)*e(k));k<1?requestAnimationFrame(f):res()})(t0)});
          window.yOf=s=>document.querySelector(s).getBoundingClientRect().top+scrollY; }""")
        await cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': 92, 'maxWidth': 1920, 'maxHeight': 1080, 'everyNthFrame': 1})
        T0 = time.time()
        cue = lambda name: cues.append((time.time(), name))
        J = pg.evaluate
        w = lambda s: asyncio.sleep(s)

        async def click_at(x, y):
            await J(f'dir.move({x},{y})'); await w(.6); await J('dir.press()'); await pg.mouse.click(x, y)

        # ---- 01 cold open: the marsh, the word rises; then the problem
        await w(4.2)
        await J("dir.slab(['Copy-trading boards rank','wallets by what <em>they</em> made.'],{fs:104,no:'01'})")
        await w(3.6)
        await J("dir.clear({keepVeil:true})"); await w(.7)
        await J("dir.slab(['Nobody shows what <em>you</em> make','two seconds behind them.'],{fs:104})")
        await w(3.6); await J("dir.clear()"); await w(1.0)

        # ---- the decoy answers
        box = await J("(()=>{const W=innerWidth,H=innerHeight;return [W/2, H*.507 + (H-H*.507)*.2 - 40]})()")
        await click_at(box[0] - 20, box[1]); cue('quack-hero')
        await w(1.4)
        await J("dir.slab(['DECOY replays any Solana wallet','<em>2, 5 and 10 seconds late</em>','~and shows what the copy actually paid. Trade by trade.'],{fs:96})")
        await w(4.2); await J("dir.clear()"); await w(.8)

        # ---- 02 paste a wallet
        x, y = await J("dir.moveTo('#wallet',.2,.5)"); await w(.7)
        await pg.mouse.click(x, y); await pg.keyboard.type(MOLT, delay=22); await w(.5)
        await J("dir.note('#wallet','A top MOLT trader','Pulled from CoinGecko’s top-traders list for the token.',{at:[.66,.70],bone:true,w:380})")
        await w(1.8)
        x, y = await J("dir.moveTo('.call')"); await w(.6); await J('dir.press()'); await pg.mouse.click(x, y); cue('shell')
        await J("dir.clear()")
        await pg.wait_for_selector('.species', timeout=90000); await w(.4)
        await J("glide(yOf('#result')-10,1400)"); await w(1.6)

        # ---- 03 the plate
        await J("dir.ring('.duel>div:first-child .num',{pad:22})"); await w(.3)
        await J("dir.note('.duel>div:first-child .num','Them','What every leaderboard shows: +314% on its last 6 closed trips.',{at:[.56,.13],bone:true,w:400})")
        await w(3.0)
        await J("dir.ring('.duel .you .num',{pad:22})"); await w(.3)
        await J("dir.note('.duel .you .num','You, 2 seconds late','Same trips, same size. The copy lands after the wallet has moved the price.',{at:[.735,.50],w:400})")
        await w(3.4)
        await J("dir.stamp('DECOY','wins on paper · copiers lose',{x:'60vw',y:'14vh'})"); cue('stamp')
        await w(3.0); await J("dir.clear()")
        await J("glide(yOf('.trips')-80,1500)"); await w(1.8)
        await J("dir.ring('.trip:nth-of-type(1) .n.y',{pad:14})")
        await J("dir.note('.trip:nth-of-type(1) .n.y','MOLT · +554% → −11%','The wallet’s own $2.6K sell sank this thin pool. The copy sold into the crater.',{at:[.70,.30],bone:true,w:440})")
        await w(4.4)
        await J("dir.ring('.trip:nth-of-type(1) .links',{pad:10})")
        await J("dir.note('.trip:nth-of-type(1) .links','Every number is a transaction','Entry, exit and the copy’s fill, each linked to Solscan.',{at:[.70,.56],w:400})")
        await w(3.8); await J("dir.clear()"); await w(.5)

        # ---- 04 the study
        await J("glide(yOf('#finding')+40,1800)"); await w(2.2)
        await J("dir.slab(['103 of the most profitable','memecoin wallets on Solana.','<em>Copied two seconds late.</em>'],{fs:96,no:'02'})")
        await w(3.8); await J("dir.clear()"); await w(.6)
        await J("glide(yOf('#bigfacts')-160,1200)"); await w(1.5)
        await J("dir.ring('#bigfacts div:nth-child(2) .v',{pad:26})")
        await w(3.6)
        await J("dir.ring('#bigfacts div:nth-child(3) .v',{pad:26})")
        await w(3.6); await J("dir.clear()")
        await J("glide(yOf('.slope')-60,1400)"); await w(1.6)
        sb = await J("(()=>{const r=document.querySelector('#slope').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()")
        for k in range(9):
            mx, my = sb[0] + sb[2] * (.3 + k * .05), sb[1] + sb[3] * (.25 + .06 * k)
            await J(f'dir.move({mx},{my})'); await pg.mouse.move(mx, my, steps=6); await w(.45)
        await J("dir.note('#slopeHint','Each line is one wallet','Left: its return. Right: yours, two seconds behind. Orange lines lose most of it on the way across.',{at:[.60,.76],bone:true,w:460})")
        await w(3.6); await J("dir.clear()")

        # ---- 05 field guide
        await J("glide(yOf('#guide')+60,1800)"); await w(2.0)
        await J("glide(yOf('#plates')-140,1000)"); await w(1.3)
        for i, (k, line) in enumerate([('DECOY', 'Flawless on the board. Copiers lose.'), ('LEAKY', 'Profitable. The edge leaks before you land.'),
                                       ('COPYABLE', 'What you see is roughly what you get.'), ('LOSING', 'Loses on its own. Nothing to copy.')]):
            x, y = await J(f"dir.moveTo('.plate:nth-child({i+1}) .call-duck img',.5,.5)"); await w(.55)
            await J('dir.press()'); await pg.mouse.click(x, y); cue('tier-' + k)
            await w(2.3 if k != 'LOSING' else 3.0)

        # ---- 06 the blind: four lists traders copy from
        await J("glide(yOf('#blind')+40,1800)"); await w(2.0)
        await J("dir.slab(['Four lists traders','actually copy from.'],{fs:104,no:'03'})"); await w(3.0); await J("dir.clear()"); await w(.6)
        await J("glide(yOf('#tabs')-120,1000)"); await w(1.3)
        for src, head, body in [('gmgn', 'GMGN', 'KOL and smart-money wallets, named. Copiers keep 78%.'),
                                ('pumpfun', 'pump.fun', 'The pump.fun leaderboard. Copiers keep 46%.'),
                                ('fomo', 'FOMO', 'The fomo app leaderboard, by handle.')]:
            x, y = await J(f"dir.moveTo('#tabs button[data-src=\"{src}\"] b',.4,.5)"); await w(.5)
            await J('dir.press()'); await pg.mouse.click(x, y); await w(1.0)
            await J("dir.ring('#tabSum',{pad:16})")
            await w(2.6); await J("dir.clear()"); await w(.3)
        await J("dir.note('#board tbody tr:nth-child(3) td:nth-child(2)','Real handles','Click any row and it opens that trader’s plate.',{at:[.40,.62],bone:true,w:360})")
        await w(2.8); await J("dir.clear()")

        # ---- 07 how: CoinGecko + Solana
        await J("glide(yOf('#method'),1800)"); await w(2.2)
        await J("dir.slab(['Built on the','<em>CoinGecko</em> on-chain API.'],{fs:104,no:'04',top:'34%'})"); await w(1.4)
        await J("""dir.chips(['<i>/wallets/{w}/trades</i><span>every swap the wallet made</span>','<i>/wallets/{w}/pnl</i><span>its headline PnL</span>',
          '<i>/pools/{pool}/trades/range</i><span>the tape after each trade: the copy’s fill</span>','<i>/pools/megafilter</i><span>the busiest Solana launchpad pools</span>',
          '<i>/tokens/{mint}/top_traders</i><span>the wallets leaderboards surface</span>'])""")
        await w(5.6); await J("dir.clear()"); await w(.7)
        await J("dir.slab(['Everything measured is Solana:','<em>every swap, every fill,</em>','~linked to its transaction. Before fees, so real copies do worse.'],{fs:84})")
        await w(4.6); await J("dir.clear()"); await w(.6)

        # ---- end: the word and its copy
        await J("glide(document.documentElement.scrollHeight-innerHeight,2200)"); await w(2.6)
        await J("dir.slab(['The wallet you copy','<em>isn’t the wallet you get.</em>','~DECOY · Data by CoinGecko'],{fs:92,top:'30%'})")
        await w(5.0)
        await cdp.send('Page.stopScreencast'); await w(.3)
        json.dump({'frames': frames, 'cues': cues, 't0': T0}, open(f'{OUT}/timeline.json', 'w'))
        await b.close()

asyncio.run(main())
print('frames', len(frames), 'cues', len(cues))
