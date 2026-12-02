# Records the DECOY demo from the running local site (node server.mjs) with designed on-page text.
# Frames come from the Chrome screencast (GPU, headful, off-screen); audio cues are logged for the mix.
# Run: PLAYWRIGHT_BROWSERS_PATH=D:/Tools/pw-browsers python scripts/demo/record.py OUTDIR
import asyncio, base64, json, os, sys, time, urllib.request
from playwright.async_api import async_playwright

OUT = sys.argv[1]
os.makedirs(f'{OUT}/frames', exist_ok=True)
BASE = 'http://localhost:4317'
MOLT = 'bwamJzztZsepfkteWRChggmXuiiCQvpLqPietdNfSXa'   # the plate wallet: a top Warren trader (DECOY)
HERE = os.path.dirname(os.path.abspath(__file__))
frames, cues = [], []
TAPE = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tape.json')))

async def main():
    FARMED = '7XUAo3ugnHFtUgUamYB2rxhXPDCgz8zSbTausvriAs3p'   # a fomo app user, for the "was it farmed?" scene
    for u in [f'{BASE}/api/analyze?wallet={FARMED}', f'{BASE}/api/farmed?wallet={FARMED}']:
        urllib.request.urlopen(u, timeout=180).read()
    for _ in range(4):                                                                  # warm the server memo until it answers
        if b'verdict' in urllib.request.urlopen(f'{BASE}/api/analyze?wallet={MOLT}', timeout=180).read(): break
    # the Blink's transaction, simulated on mainnet: the logs shown in the stamp scene are real
    req = urllib.request.Request(f'{BASE}/api/actions?w={MOLT}', data=json.dumps({'account': MOLT}).encode(), headers={'content-type': 'application/json'})
    txb = json.loads(urllib.request.urlopen(req, timeout=120).read())['transaction']
    sim = json.loads(urllib.request.urlopen(urllib.request.Request('https://api.mainnet-beta.solana.com', data=json.dumps({'jsonrpc': '2.0', 'id': 1,
        'method': 'simulateTransaction', 'params': [txb, {'encoding': 'base64', 'sigVerify': False, 'replaceRecentBlockhash': True}]}).encode(),
        headers={'content-type': 'application/json'}), timeout=60).read())
    LOGS = [l.replace('Program log: ', '') for l in sim['result']['value']['logs']]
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
          window.yOf=s=>document.querySelector(s).getBoundingClientRect().top+scrollY; if (window.__lenis) window.__lenis.destroy(); window.ScrollTrigger && window.ScrollTrigger.getAll().forEach(t => t.kill(true)); const tp = document.querySelector('#tape'); if (tp) tp.style.display = 'none'; }""")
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
          window.yOf=s=>document.querySelector(s).getBoundingClientRect().top+scrollY; if (window.__lenis) window.__lenis.destroy(); window.ScrollTrigger && window.ScrollTrigger.getAll().forEach(t => t.kill(true)); const tp = document.querySelector('#tape'); if (tp) tp.style.display = 'none'; }""")
        await cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': 92, 'maxWidth': 1920, 'maxHeight': 1080, 'everyNthFrame': 1})
        T0 = time.time()
        cue = lambda name: cues.append((time.time(), name))
        J = pg.evaluate
        w = lambda s: asyncio.sleep(s)
        async def click_at(x, y):
            await J(f'dir.move({x},{y})'); await w(.6); await J('dir.press()'); await pg.mouse.click(x, y)
        await J("() => { window.__ticks = []; window.__tick = i => window.__ticks.push([Date.now() / 1000, i]); }")
        await J("dir.cursors(false)")

        # ---- 1. the tape: one real copy, slot by slot
        await J("d => dir.tape(d, 9000)", TAPE); cue('tape')
        await w(1.2); await J("dir.tapeCap('Every dot is a real trade in one Solana memecoin pool.')")
        await w(2.6); await J("dir.tapeCap('A wallet buys. Anyone copying it is now racing.')")
        await w(2.2); await J("dir.tapeCap('Aim two seconds behind: the next buy lands at +3 s, 16 slots later, <em>16% higher</em>.')")
        await w(3.0); await J("dir.tapeCap('Then the wallets that bought before it <em>start selling</em>.')")
        await w(3.4); await J("dir.tapeOff()"); await w(.4)
        await J("dir.slab(['Leaderboards show what the wallet made.','<em>DECOY shows what the copy made.</em>'],{fs:92})"); cue('title')
        await w(3.8); await J("dir.clear()"); await w(.8); await J("dir.cursors(true)")

        # ---- 2. one wallet: them, then you, two seconds later
        await J("dir.hold('.duel .you .num, .duel .you .note')")
        x, y = await J("dir.moveTo('#wallet',.2,.5)"); await w(.7)
        await pg.mouse.click(x, y); await pg.keyboard.type(MOLT, delay=18); await w(.4)
        x, y = await J("dir.moveTo('.call')"); await w(.6); await J('dir.press()'); await pg.mouse.click(x, y); cue('shell')
        await pg.wait_for_selector('.species', timeout=90000); await w(.3)
        await J("glide(yOf('#result')-10,1300)"); await w(1.5)
        await J("dir.ring('.duel>div:first-child .num',{pad:22})")
        await J("dir.note('.duel>div:first-child .num','Them: '+document.querySelector('.duel>div:first-child .num').textContent,'A top Warren trader, '+document.querySelector('.duel>div:first-child .note').textContent+'. This is the number leaderboards rank.',{at:[.56,.13],bone:true,w:400})")
        await w(2.0)
        await J("dir.release('.duel .you .num, .duel .you .note')"); cue('late')
        await w(.6)
        await J("dir.ring('.duel .you .num',{pad:22})")
        await J("dir.note('.duel .you .num','You, 2 s late: '+document.querySelector('.duel .you .num').textContent,'Same trips, same token amounts. '+document.querySelector('.duel .you .note').textContent.split(' · ')[0]+'.',{at:[.735,.50],w:400})")
        await w(3.4)
        await J("dir.stamp(document.querySelector('.species').textContent, {DECOY:'wins on paper · its copiers lose',LEAKY:'the edge leaks out in two seconds',COPYABLE:'what you see is what you get',LOSING:'no edge to copy'}[document.querySelector('.species').textContent]||'',{x:'60vw',y:'14vh'})"); cue('stamp')
        await w(2.6); await J("dir.clear()")

        # ---- 3. the evidence: every fill, and Solana's own answer
        await J("glide(yOf('.trips')-60,1300)"); await w(1.5)
        x, y = await J("dir.moveTo('.trip .open')"); await w(.6); await J('dir.press()'); await pg.mouse.click(x, y); await w(.9)
        await J("dir.ring('.fill:first-child .arrow',{pad:12})")
        await J("dir.note('.fill:first-child .arrow', document.querySelector('.fill:first-child .arrow').textContent.replace(/[→]/g,'').trim(),'The wallet’s trade, then the first same-side trade anyone could copy. Each one is a real transaction.',{at:[.64,.80],bone:true,w:420})")
        await w(3.2); await J("dir.clear()")
        x, y = await J("dir.moveTo('.fill:first-child .verify')"); await w(.6); await J('dir.press()'); await pg.mouse.click(x, y)
        await pg.wait_for_function("document.querySelector('.fill .verify').textContent.includes('Checked')", timeout=30000); await w(.4)
        await J("dir.ring('.fill:first-child .vout b',{pad:14})")
        await J("dir.note('.fill:first-child .vout','Don’t trust us. Ask Solana.','The check reads both transactions over RPC: slots, signers, success.',{at:[.64,.80],w:420})")
        await w(3.8); await J("dir.clear()")

        # ---- 4. the study
        await J("glide(yOf('#finding')+30,1600)"); await w(1.4)
        await J("dir.slab(['Then we copied the 191','top memecoin wallets on Solana.','~Every one of their trades, two seconds late.'],{fs:96})")
        await w(3.6); await J("dir.clear()"); await w(.5)
        await J("glide(yOf('#bigfacts')-160,1100)"); await w(1.3)
        await J("dir.ring('#bigfacts div:nth-child(2) .v',{pad:26})"); await w(2.4)
        await J("dir.ring('#bigfacts div:nth-child(3) .v',{pad:26})"); await w(2.8); await J("dir.clear()")
        await J("glide(yOf('#more2')-120,1400)"); await w(1.6)
        await J("dir.ring('#curve circle.cp',{pad:16})")
        await J("dir.note('#curve circle.cp','Gone by the first copy','The same winners, copied +1, +2, +3, +5, +10 s late: the drop happens before any copy can land.',{at:[.10,.78],bone:true,w:440})")
        await w(3.6); await J("dir.clear()")
        await J("dir.ring('#venues .vrow:first-child',{pad:10})")
        await J("dir.note('#venues .vrow:first-child','pump.fun curves: 55%','of the wallets’ winning trips there became losing copies at +2 s, across 55 wallets.',{at:[.52,.80],w:420})")
        await w(3.6); await J("dir.clear()")

        # ---- 5. field guide: four species, four calls
        await J("glide(yOf('#plates')-160,1700)"); await w(2.0)
        for i, k in enumerate(['DECOY', 'LEAKY', 'COPYABLE', 'LOSING']):
            x, y = await J(f"dir.moveTo('.plate:nth-child({i+1}) .call-duck img',.5,.5)"); await w(.5)
            await J('dir.press()'); await pg.mouse.click(x, y); cue('tier-' + k)
            await w(1.5 if k != 'LOSING' else 2.2)

        # ---- 6. the lists traders copy from
        await J("glide(yOf('#tabs')-150,1700)"); await w(1.9)
        for src in ['gmgn', 'fomo']:
            x, y = await J(f"dir.moveTo('#tabs button[data-src=\"{src}\"] b',.4,.5)"); await w(.5)
            await J('dir.press()'); await pg.mouse.click(x, y); await w(1.1)
            await J("dir.ring('#tabSum',{pad:16})"); await w(2.4); await J("dir.clear()"); await w(.2)
        await J("dir.note('#board tbody tr:nth-child(2) td:nth-child(2)','By handle','KOLs, smart money, the fomo leaderboard. Click any row for its plate.',{at:[.42,.66],bone:true,w:380})")
        await w(2.8); await J("dir.clear()")

        # ---- 6b. your own wallet: was it farmed?
        await J("glide(0,1600)"); await w(1.6)
        await J("dir.slab(['On fomo yourself?','<em>Check your own wallet.</em>'],{fs:110})"); await w(2.6); await J("dir.clear()")
        await J("(w => { const a = document.createElement('a'); a.dataset.w = w; a.href = '#'; document.body.appendChild(a); a.click(); a.remove(); })('7XUAo3ugnHFtUgUamYB2rxhXPDCgz8zSbTausvriAs3p')")
        await pg.wait_for_selector('.species', timeout=120000); await w(.4)
        await J("glide(yOf('.actions')-200,1400)"); await w(1.5)
        x, y = await J("dir.moveTo('#farmBtn')"); await w(.6); await J('dir.press()'); await pg.mouse.click(x, y)
        await pg.wait_for_selector('#farmed h3', timeout=120000); await w(.3)
        await J("glide(yOf('#farmed')-120,1200)"); await w(1.4)
        await J("dir.ring('#farmed .fhead',{pad:14})")
        await J("dir.note('#farmed .fhead','Was it farmed?','Who bought the same token just before each of your buys, how much more you paid, and whether they sold into you.',{at:[.60,.62],bone:true,w:430})")
        await w(4.2); await J("dir.clear()")

        # ---- 7. on-chain: the verdict as a Blink
        await J("glide(yOf('#method'),1600)"); await w(1.6)
        await J("dir.veil(true); document.querySelector('#dir .veil').style.background='rgba(8,13,16,.95)'")
        await J("d => dir.panel('Stamp it on Solana', 'Every plate is a Solana Action. Share it as a Blink; one click signs a memo with the verdict, so it lives on-chain. Simulated on mainnet:', d)", LOGS[:4])
        await J("dir.slab(['Every plate','<em>is a Blink.</em>'],{fs:110,veilOn:false,left:'6vw',top:'40%'})"); cue('blink')
        await w(5.6); await J("dir.panelOff()"); await J("dir.clear({keepVeil:true})"); await w(.7)
        await J("dir.slab(['Built on the','<em>CoinGecko</em> on-chain API.'],{fs:100,top:'30%',veilOn:false})"); await w(1.2)
        await J("""dir.chips(['<i>/wallets/{w}/trades</i><span>every swap the wallet made</span>','<i>/pools/{pool}/trades/range</i><span>the tape after each trade: the copy’s fill</span>',
          '<i>/tokens/{mint}/top_traders</i><span>the wallets leaderboards surface</span>','<i>/pools/megafilter</i><span>the busiest Solana launchpad pools</span>','<i>/wallets/{w}/pnl</i><span>the headline PnL</span>'])""")
        await w(5.0); await J("dir.clear()"); await w(.6)

        # ---- end: the word and its copy
        await J("dir.cursors(false)")
        await J("glide(document.documentElement.scrollHeight-innerHeight,2000)"); await w(2.4)
        await J("dir.slab(['The wallet you copy','<em>isn’t the wallet you get.</em>','~DECOY · paste any Solana wallet · Data by CoinGecko'],{fs:92,top:'30%'})")
        await w(5.0)
        ticks = await J("window.__ticks")
        await cdp.send('Page.stopScreencast'); await w(.3)
        json.dump({'frames': frames, 'cues': cues + [(t, 'tick') for t, i in ticks], 't0': T0}, open(f'{OUT}/timeline.json', 'w'))
        await b.close()

asyncio.run(main())
print('frames', len(frames), 'cues', len(cues))
