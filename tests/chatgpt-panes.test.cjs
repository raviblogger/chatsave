/* ChatGPT with an older chat still in the page (hidden), an HTML file card and an uploaded image: node chatgpt-panes.test.cjs <extension dir> [screenshot]. Real extension, fake ChatGPT and Fylo. */
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), assert = require('assert'); const ext = path.resolve(process.argv[2]);
const page = () => {
  const card = (n) => `<div class="mt-3 w-full"><div><div><span class="group/resource-card" style="position:relative;display:block"><button aria-label="Open preview of ${n}" class="peer/resource-card" style="position:absolute;inset:0;opacity:0"></button><span style="display:flex;position:relative;pointer-events:none;padding:16px;border:1px solid #444;border-radius:20px"><span>i</span><span style="flex:1"><span class="truncate">${n}</span></span><span><button aria-label="Download file">d</button></span></span></span></div></div></div>`;
  const chat = (id, prompt, reply, extra = '') => `<main><div data-turn-key="${id}"><div data-content-search-turn-key="${id}"><div data-chatgpt-search-unit-key="${id}:0:user"><div>${extra}</div><div data-content-search-unit-key="${id}:0:user"><div class="whitespace-pre-wrap">${prompt}</div></div></div><div data-content-search-unit-key="${id}:1:assistant"><h4 class="sr-only"><span>ChatGPT said:</span></h4><div data-response-body="${id}">${reply}</div></div><div class="turn-action-controls" style="display:flex"><button aria-label="Copy">c</button><button aria-label="Share">s</button></div></div></div></main>`;
  const cv = document.createElement('canvas'); cv.width = 40; cv.height = 20; cv.getContext('2d').fillRect(0, 0, 40, 20);
  cv.toBlob((b) => {
    document.body.innerHTML = `<div style="display:none"><div style="display:contents">${chat('old', 'SECRET old prompt', '<p>SECRET old reply</p>')}</div></div><div style="display:contents">${chat('new', 'write code', `<p>Here is the site.</p>${card('landing.html')}${card('style.css')}`, `<button aria-label="shot.webp"><img src="${URL.createObjectURL(b)}"></button>`)}</div><div style="display:none">${chat('old2', 'SECRET two', '<p>SECRET reply two</p>')}</div>`;
    document.addEventListener('click', async (e) => {
      const n = e.target.closest('[aria-label^="Open preview of "]')?.getAttribute('aria-label').slice(16);
      if (e.target.closest('[aria-label="Close viewer"]')) return document.getElementById('viewer').remove();
      if (!n || document.getElementById('viewer')) return;
      const v = document.createElement('div'); v.id = 'viewer'; v.innerHTML = '<button aria-label="Close viewer">x</button>'; document.body.append(v);
      fetch('/backend-api/estuary/content?id=other'); // an unrelated file at the same time
      const j = await (await fetch('/backend-api/conversation/c/interpreter/download?message_id=new&sandbox_path=/mnt/data/' + n)).json(); await (await fetch(j.url)).text();
    });
  });
};
(async () => {
  const c = await chromium.launchPersistentContext('/tmp/prof' + Date.now(), { executablePath: '/usr/bin/google-chrome', headless: false, args: ['--headless=new', '--no-sandbox', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--disable-features=DisableLoadExtensionCommandLineSwitch'], ignoreDefaultArgs: ['--disable-extensions'] });
  let bad = 0; setTimeout(() => process.exit(1), 80000);
  const step = async (name, fn) => { try { await fn(); console.log(name, 'ok'); } catch (e) { bad = 1; console.log(name, 'FAIL', e.message.split('\n').slice(0, 4).join(' / ')); } };
  const sw = c.serviceWorkers()[0] || await c.waitForEvent('serviceworker', { timeout: 15000 });
  await sw.evaluate(() => { self.fetch = async (u, o) => { const f = o.body.get('file'); self.up = { name: f.name, b64: btoa(String.fromCharCode(...new Uint8Array(await f.arrayBuffer()))) }; return new Response(JSON.stringify({ url: 'https://x.fylo.live', projectId: 'p' })); }; });
  const files = { 'landing.html': '<!DOCTYPE html><title>Land</title><link rel="stylesheet" href="style.css"><h1>Landing</h1>', 'style.css': 'h1{color:red}' };
  await c.route('https://chatgpt.com/**', (r) => { const u = new URL(r.request().url());
    if (u.pathname.endsWith('/download')) return r.fulfill({ json: { url: '/backend-api/estuary/content?id=' + u.searchParams.get('sandbox_path').split('/').pop() } });
    if (u.pathname.endsWith('/content')) return r.fulfill({ contentType: 'text/plain', body: files[u.searchParams.get('id')] || 'other file' });
    return r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Website Code</title><body style="background:#000;color:#eee">' }); });
  const p = await c.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.goto('https://chatgpt.com/c/t'); await p.evaluate(page); await p.waitForTimeout(800);
  const save = async (whole) => { await p.locator('.turn-action-controls:visible .cx-btn').click(); await p.locator(`[data-whole="${whole}"]`).click(); const [d] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.locator('.cx-item[data-id="md"]').click()]); return fs.readFileSync(await d.path(), 'utf8'); };
  for (const w of ['', '1']) await step(w ? 'whole chat' : 'reply', async () => { const t = await save(w); assert(!/SECRET/.test(t), 'text from a hidden chat'); assert.match(t, /write code/); assert.match(t, /Here is the site/); assert.match(t, /image: shot\.webp/); assert(!/blob:|Publish/.test(t)); if (!w) console.log(t.replace(/\n+/g, ' | ').slice(0, 330)); });
  await step('file card', async () => {
    const pill = p.locator('.cx-card'); assert.equal(await pill.count(), 1, 'one Publish, on the HTML card'); if (process.argv[3]) await p.screenshot({ path: process.argv[3] });
    await pill.click(); await p.locator('.cx-stay').waitFor({ timeout: 15000 }); const up = await sw.evaluate(() => self.up); assert.equal(up.name, 'land.zip'); fs.writeFileSync('/tmp/gp.zip', Buffer.from(up.b64, 'base64'));
    const un = (f) => require('child_process').execFileSync('unzip', ['-p', '/tmp/gp.zip', f]).toString(); assert.equal(un('index.html'), files['landing.html']); assert.equal(un('style.css'), files['style.css']); assert.equal(await p.locator('#viewer').count(), 0, 'viewer closed again');
  });
  await c.close(); process.exit(bad);
})();
