// Deploys DECOY to Vercel (project "decoy-solana") through the REST API.
//   node scripts/deploy.mjs [--send]
// web/** -> static files at the root, api/analyze.js -> serverless function (bundled to CJS with esbuild).
// Needs VERCEL_TOKEN (optional VERCEL_TEAM_ID, SOLANA_RPC) and COINGECKO_API_KEY in ./.env, or in a file named by SECRETS_FILE.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { build } from 'file:///D:/Claude/six/node_modules/esbuild/lib/main.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '..');
const send = process.argv.includes('--send');
const env = {};
for (const f of [process.env.SECRETS_FILE, path.join(ROOT, '.env')].filter(f => f && fs.existsSync(f))) for (const l of fs.readFileSync(f, 'utf8').split(/\r?\n/)) { const m = /^([A-Z_]+)\s*=\s*(.*)$/.exec(l); if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, ''); }

const files = [];
const add = (file, buf) => files.push({ file, buf, sha: crypto.createHash('sha1').update(buf).digest('hex'), size: buf.length });
const walk = (dir, base = '') => { for (const n of fs.readdirSync(dir)) { const f = path.join(dir, n), rel = base ? `${base}/${n}` : n; if (fs.statSync(f).isDirectory()) walk(f, rel); else add(rel, fs.readFileSync(f)); } };
walk(path.join(ROOT, 'web'));
for (const fn of fs.readdirSync(path.join(ROOT, 'api')).filter(f => f.endsWith('.js'))) {
  const r = await build({ entryPoints: [path.join(ROOT, 'api', fn)], bundle: true, platform: 'node', format: 'cjs', target: 'node20', write: false, logLevel: 'silent' });
  add('api/' + fn, Buffer.from(r.outputFiles[0].contents));
}
add('api/package.json', Buffer.from('{"private":true,"type":"commonjs"}\n'));
add('package.json', Buffer.from('{"name":"decoy-solana","private":true}\n'));
add('vercel.json', Buffer.from(JSON.stringify({ functions: { 'api/*.js': { maxDuration: 60 } },
  rewrites: [{ source: '/w/:wallet', destination: '/api/w?wallet=:wallet' }],
  headers: [{ source: '/og/(.*).jpg', headers: [{ key: 'cache-control', value: 'public, max-age=86400' }] }, { source: '/img/(.*)', headers: [{ key: 'cache-control', value: 'public, max-age=31536000, immutable' }] },
    { source: '/actions.json', headers: [{ key: 'access-control-allow-origin', value: '*' }] }] })));
console.log(JSON.stringify({ files: files.length, bytes: files.reduce((a, f) => a + f.size, 0) }));
if (!send) process.exit(0);

const alt = process.argv.includes('--alt');
const token = alt ? env.VERCEL_TOKEN_HNUMEY : env.VERCEL_TOKEN;
let team = alt ? null : (env.VERCEL_TEAM_ID || 'team_9PtyNWIpstqWnHHHCllUtF6t');
if (alt) { const t = await (await fetch('https://api.vercel.com/v2/teams', { headers: { authorization: 'Bearer ' + token } })).json(); team = t.teams?.[0]?.id || null; }
const H = { authorization: 'Bearer ' + token };
const api = async (route, opts = {}, ok = []) => {
  const u = new URL('https://api.vercel.com' + route); if (team) u.searchParams.set('teamId', team);
  const res = await fetch(u, { ...opts, headers: { ...H, ...(opts.headers || {}) } }); const j = await res.json().catch(() => ({}));
  if (!res.ok && !ok.includes(res.status)) throw new Error(`${opts.method || 'GET'} ${route} ${res.status} ${JSON.stringify(j).slice(0, 200)}`);
  return { status: res.status, data: j };
};
const name = 'decoy-solana';
let proj = await api(`/v9/projects/${name}`, {}, [404]);
if (proj.status === 404) proj = await api('/v10/projects', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, framework: null }) });
const pid = proj.data.id;
if (proj.data.ssoProtection || proj.data.passwordProtection) await api(`/v9/projects/${pid}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ssoProtection: null, passwordProtection: null }) });
await api(`/v10/projects/${pid}/env?upsert=true`, { method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify([{ key: 'COINGECKO_API_KEY', value: env.COINGECKO_API_KEY, type: 'encrypted', target: ['production', 'preview'] },
    ...((env.SOLANA_RPC || env.HELIUS_RPC) ? [{ key: 'SOLANA_RPC', value: env.SOLANA_RPC || env.HELIUS_RPC, type: 'encrypted', target: ['production', 'preview'] }] : [])]) });
for (const f of files) await api('/v2/files', { method: 'POST', headers: { 'content-type': 'application/octet-stream', 'x-vercel-digest': f.sha }, body: f.buf });
const created = await api('/v13/deployments?skipAutoDetectionConfirmation=1', { method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ name, project: pid, target: 'production', files: files.map(({ file, sha, size }) => ({ file, sha, size })),
    projectSettings: { framework: null, buildCommand: null, installCommand: null, outputDirectory: null } }) });
let d = created.data;
for (let i = 0; i < 60 && !['READY', 'ERROR', 'CANCELED'].includes(d.readyState); i++) { await new Promise(r => setTimeout(r, 3000)); d = (await api(`/v13/deployments/${d.id}`)).data; }
if (d.readyState !== 'READY') throw new Error('deployment ' + d.readyState);
const alias = 'decoy-solana.vercel.app';
const al = await api(`/v2/deployments/${d.id}/aliases`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ alias }) }, [400, 409]);
console.log(JSON.stringify({ deploymentId: d.id, url: al.status === 200 ? 'https://' + alias : 'https://' + d.url, aliasStatus: al.status }));
