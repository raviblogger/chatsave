// Minimal stand-in for fylo.host (same shape as Fylo Deployer's tests/mock-fylo.js):
// OAuth 2.1 (auto-approve), /api/v1/me, POST/PUT /api/v1/sites. Records every request.
const http = require('http');
const log = [];
const sites = {};
let n = 0;

function readBody(req) { return new Promise((r) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => r(Buffer.concat(c))); }); }
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
const slug = (s) => String(s || 'site').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  const body = await readBody(req);
  const entry = { method: req.method, path: u.pathname, headers: req.headers, body: body.toString('utf8') };
  log.push(entry);
  if (u.pathname === '/.well-known/oauth-authorization-server') return json(res, 200, { issuer: BASE, authorization_endpoint: BASE + '/oauth/authorize', token_endpoint: BASE + '/oauth/token', registration_endpoint: BASE + '/oauth/register', revocation_endpoint: BASE + '/oauth/revoke' });
  if (u.pathname === '/oauth/register') return json(res, 201, { client_id: 'fc_test', redirect_uris: JSON.parse(body).redirect_uris });
  if (u.pathname === '/oauth/authorize') {
    const to = new URL(u.searchParams.get('redirect_uri'));
    to.searchParams.set('code', 'code123'); to.searchParams.set('state', u.searchParams.get('state'));
    res.writeHead(302, { Location: to.toString() }); return res.end();
  }
  if (u.pathname === '/oauth/token') return json(res, 200, { access_token: 'fylo_at_test', refresh_token: 'rt', expires_in: 3600, token_type: 'Bearer' });
  if (u.pathname === '/oauth/revoke') return json(res, 200, {});
  if (u.pathname.startsWith('/api/v1/')) {
    if (req.headers.authorization !== 'Bearer fylo_at_test') return json(res, 401, { error: { code: 'unauthorized', message: 'bad token' } });
    if (u.pathname === '/api/v1/me') return json(res, 200, { id: 'u1', email: 'ravi@example.com', plan: 'starter' });
    if (u.pathname === '/api/v1/sites' && req.method === 'POST') {
      const b = entry.json = JSON.parse(body);
      const id = 'site' + (++n), sub = slug(b.name) + '-' + n;
      sites[id] = { id, subdomain: sub, url: `https://${sub}.fylo.dev`, files: b.files };
      return json(res, 201, sites[id]);
    }
    const m = u.pathname.match(/^\/api\/v1\/sites\/([\w-]+)$/);
    if (m && req.method === 'PUT') {
      const s = sites[m[1]]; if (!s) return json(res, 404, { error: { code: 'not_found', message: 'No such site' } });
      entry.json = JSON.parse(body);
      if (module.exports.safeMode) return json(res, 202, { ...s, pending: true, ai_safe_mode: true, preview_url: `https://fylo.host/preview/${s.id}` }); // staged, not live
      s.files = entry.json.files;
      return json(res, 200, s);
    }
  }
  json(res, 404, { error: 'not found' });
});
let BASE = '';
module.exports = {
  log, sites, safeMode: false,
  start: () => new Promise((r) => server.listen(0, '127.0.0.1', () => { BASE = `http://127.0.0.1:${server.address().port}`; r(BASE); })),
  stop: () => server.close()
};
