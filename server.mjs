// Local dev server: serves web/ and the /api functions the same way Vercel does.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

// .env is optional: without a CoinGecko key the API serves the bundled sample wallet (web/data/samples)
try {
  for (const l of fs.readFileSync(new URL('./.env', import.meta.url), 'utf8').split(/\r?\n/)) {
    const m = /^([A-Z_]+)=(.*)$/.exec(l.trim()); if (m && m[2]) process.env[m[1]] ??= m[2];
  }
} catch { console.log('no .env: demo mode, the study and the sample wallet only (see README)'); }
const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/w/')) { req.url = '/api/w?wallet=' + u.pathname.slice(3); return handle(req, res, new URL(req.url, 'http://x')); }
  return handle(req, res, u);
}).listen(process.env.PORT || 4317, () => console.log('decoy on http://localhost:' + (process.env.PORT || 4317)));

async function handle(req, res, u) {
  if (u.pathname.startsWith('/api/')) {
    const name = u.pathname.slice(5).replace(/[^a-z0-9-]/gi, '');
    const mod = await import(`./api/${name}.js`).catch(() => null);   // cached: keeps each API's warm memo between requests
    if (!mod) { res.writeHead(404); return res.end(); }
    res.status = c => { res.statusCode = c; return res; };
    res.json = o => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
    return mod.default(req, res);
  }
  let f = path.join(ROOT, 'web', decodeURIComponent(u.pathname));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) f = path.join(ROOT, 'web', 'index.html');
  const cors = u.pathname === '/actions.json' ? { 'access-control-allow-origin': '*' } : {};
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', ...cors });
  fs.createReadStream(f).pipe(res);
}
