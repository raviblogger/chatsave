/* Grok Build publish: node grok-publish.test.cjs <extension dir> <project.zip>. Clicks the pill on a fake Grok page, then hosts the published files and uses the app. */
const { chromium } = require('playwright'), http = require('http'), path = require('path'), fs = require('fs'), assert = require('assert');
const ext = path.resolve(process.argv[2]), zip = fs.readFileSync(process.argv[3]);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), p = await b.newPage();
  await p.route('**/*', (r) => { const u = new URL(r.request().url());
    if (u.pathname.endsWith('/download-workspace')) return r.fulfill({ json: { downloadUrl: 'https://assets.grok.com/w.zip' } });
    if (u.host === 'assets.grok.com') return r.fulfill({ body: zip, headers: { 'access-control-allow-origin': 'https://grok.com', 'access-control-allow-credentials': 'true' } });
    return r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>My App - Grok</title><header><div style="display:flex"><div>search</div><div><div><div role="toolbar" aria-label="Publish"><div><button aria-label="Publish">Publish</button></div></div></div></div><div>icons</div></div></header>' }); });
  await p.goto('https://grok.com/c/50c89b36-1219-4df7-9399-6a2e00659937');
  await p.evaluate(() => { const ev = { addListener() {} }; window.chrome = { i18n: { getMessage: (k) => k }, runtime: { getURL: (x) => x, onMessage: ev, sendMessage: async (m) => { if (m.type === 'fylo.publish') { window.sent = m; return { ok: true, url: 'https://x.fylo.dev' }; } return { connected: true }; } }, storage: { sync: { get: async (d) => d }, onChanged: ev } }; });
  for (const s of JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'))).content_scripts[0].js) await p.addScriptTag({ path: path.join(ext, s) });
  await p.evaluate(() => document.body.append('x')); await p.waitForTimeout(200);
  assert.equal(await p.locator('.cx-pub').count(), 1);
  assert(await p.evaluate(() => !!document.querySelector('.cx-pub').nextElementSibling.querySelector('[aria-label="Publish"]')), 'sits left of Grok Publish');
  await p.locator('.cx-pub').click(); await p.waitForFunction(() => window.sent);
  const m = await p.evaluate(() => window.sent); assert.equal(m.title, 'My App');
  console.log(m.files.map((f) => f.path).join(' '));
  assert(!m.files.some((f) => /functions|package\.json|src\//.test(f.path)), 'no server code or source published');
  const site = new Map(m.files.map((f) => ['/' + f.path, Buffer.from(f.content, f.encoding || 'utf8')]));
  const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
  const srv = http.createServer((q, s) => { let k = q.url.split('?')[0]; if (!site.has(k)) k = k.replace(/\/?$/, '/index.html'); s.writeHead(site.has(k) ? 200 : 404, { 'content-type': mime[k.split('.').pop()] || 'application/octet-stream' }); if (!q.url.includes('fylo') || !k.endsWith('.html')) return s.end(site.get(k));
    // Fylo's JS optimizer turns inline scripts into deferred ones; the slow tail lets an async bundle run before them.
    const h = site.get(k).toString().replace(/<script>([\s\S]*?)<\/script>/, (_, c) => `<script defer src="data:text/javascript,${encodeURIComponent(c)}"></script>`), i = h.indexOf('</body>');
    s.write(h.slice(0, i) + ' '.repeat(2048)); setTimeout(() => s.end(h.slice(i)), 1000); }).listen(0);
  const o = `http://127.0.0.1:${srv.address().port}`, w = await b.newPage(), errs = [], missing = [];
  w.on('pageerror', (e) => errs.push(e.message)); w.on('response', (r) => r.status() >= 400 && missing.push(r.url()));
  await w.goto(o + '/'); await w.getByRole('button').click({ timeout: 8000 });
  assert.equal(await w.getByRole('button').textContent(), 'count 1');
  assert.equal(await w.title(), 'Real Title'); assert.equal(await w.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(1, 2, 3)');
  await w.getByText('dash').click(); await w.getByText('Dashboard').waitFor({ timeout: 5000 });
  await w.goto(o + '/dashboard'); await w.getByText('Dashboard').waitFor({ timeout: 5000 });
  await w.goto(o + '/?fylo'); await w.getByRole('button').click({ timeout: 5000 }); // blank page here = the bundle ran before the start-up script
  console.log('page errors:', errs, 'missing:', missing); assert.equal(missing.length, 0);
  console.log('ok'); await b.close(); srv.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
