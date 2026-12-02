// GET /w/<wallet> (rewritten here): the page itself, with a title, description and share image for that wallet,
// so a link posted on X unfurls with its verdict. Wallets from the study have a pre-rendered card (web/og/).
export const config = { maxDuration: 10 };
const pct = x => x == null ? '—' : (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x * 100).toFixed(Math.abs(x) < .1 ? 1 : 0) + '%';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let metaCache = null;
export default async function handler(req, res) {
  const u = new URL(req.url, 'http://x');
  const w = (u.searchParams.get('wallet') || u.pathname.split('/').pop() || '').replace(/[^1-9A-HJ-NP-Za-km-z]/g, '').slice(0, 44);
  const origin = `${req.headers['x-forwarded-proto'] || (/^(localhost|127.)/.test(req.headers.host) ? 'http' : 'https')}://${req.headers['x-forwarded-host'] || req.headers.host}`;
  try {
    const [html, meta] = await Promise.all([
      fetch(origin + '/index.html').then(r => r.text()),
      metaCache ?? fetch(origin + '/og/meta.json').then(r => r.ok ? r.json() : {}).catch(() => ({})),
    ]);
    metaCache = meta;
    const m = meta[w];
    const title = m ? `${m.v}: ${m.name || w.slice(0, 4) + '…' + w.slice(-4)} made ${pct(m.L)}; copying it 2 s late made ${pct(m.F)}` : `DECOY: what copying ${w.slice(0, 4)}…${w.slice(-4)} really pays`;
    const desc = m ? `On ${m.n} closed round trips. Every trade is a Solana swap from CoinGecko's on-chain tape. Open the plate.` : 'Its return vs a copy-trader two seconds behind, trade by trade, every number linked to its Solana transaction.';
    const img = m ? `${origin}/og/${w}.jpg` : `${origin}/img/og.jpg`;
    const out = html
      .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
      .replace(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(title)}">`)
      .replace(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(desc)}">`)
      .replace(/<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${img}"><meta name="twitter:image" content="${img}">`);
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.setHeader('cache-control', 'public, s-maxage=3600');
    res.status(200).end(out);
  } catch (e) { res.status(302); res.setHeader('location', '/?w=' + w); res.end(); }
}
