/* Full preview page logs no errors and fits its content when images load late: node preview.test.cjs <extension dir> */
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), assert = require('assert');
const ext = path.resolve(process.argv[2]);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], ignoreDefaultArgs: ['--hide-scrollbars'] /* the scrollbar narrowing the frame is what set it off */ }), p = await b.newPage();
  await p.addInitScript(() => {
    window.errs = []; addEventListener('error', (e) => errs.push(e.message));
    const ps = (t) => ({ type: 'paragraph', inlines: [{ t: 'text', v: t }] });
    const conv = { title: 'T', source: 'grok', sourceName: 'Grok', url: 'https://x.test/', exportedAt: new Date().toISOString(), messages: [{ id: 'm1', role: 'user', blocks: [{ type: 'image', src: 'https://x.test/late.png', alt: '' }, ps('q')] }, { id: 'm2', role: 'assistant', blocks: Array.from({ length: 3 }, () => ps('reply')) }] };
    window.chrome = { i18n: { getMessage: (k) => k, getUILanguage: () => 'en' }, runtime: { getURL: (x) => '/' + x }, storage: { session: { get: async (k) => ({ [k]: { conv, opts: {} } }), remove() {} } } };
  });
  await p.route('**/*', async (r) => { const u = new URL(r.request().url());
    if (u.pathname === '/late.png') return r.fulfill({ path: path.join(ext, 'icons/icon128.png') });
    const f = path.join(ext, u.pathname); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404 }); });
  await p.goto('https://x.test/src/print/print.html?id=a'); await p.waitForTimeout(800);
  const grow = () => p.evaluate(() => { const d = document.querySelector('#f').contentDocument, x = d.createElement('div'); x.style.height = '900px'; d.body.append(x); });
  await grow(); await p.waitForTimeout(400);
  const r = await p.evaluate(() => { const f = document.querySelector('#f'); return { errs, frame: f.offsetHeight, content: f.contentDocument.documentElement.scrollHeight }; });
  console.log(r); assert.equal(r.errs.length, 0); assert.equal(r.frame, r.content);
  console.log('ok'); await b.close();
})().catch((e) => { console.error('FAIL', e.message.split('\n')[0]); process.exit(1); });
