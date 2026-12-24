/* Rating question: node rate.test.cjs <extension dir> [screenshot dir]. Real extension, fake Gemini-like ChatGPT page and fake Fylo. */
const { chromium } = require('playwright'), path = require('path'), assert = require('assert'), fs = require('fs'), out = process.argv[3];
// Headless Chrome crashes when a page opens a Web Store tab, so the test runs a copy that points at store.test
const ext = fs.mkdtempSync('/tmp/rate'); fs.cpSync(path.resolve(process.argv[2]), ext, { recursive: true });
const swf = ext + '/src/bg/service-worker.js'; fs.writeFileSync(swf, fs.readFileSync(swf, 'utf8').replace("REVIEWS = 'https://chromewebstore.google.com/", "REVIEWS = 'https://store.test/"));
(async () => {
  const c = await chromium.launchPersistentContext('/tmp/prof' + Date.now(), { executablePath: '/usr/bin/google-chrome', headless: false, acceptDownloads: true, args: ['--headless=new', '--no-sandbox', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--disable-features=DisableLoadExtensionCommandLineSwitch'], ignoreDefaultArgs: ['--disable-extensions'] });
  let bad = 0; setTimeout(() => { console.log('rate FAIL timeout'); process.exit(1); }, 110000);
  try {
    const sw = c.serviceWorkers()[0] || await c.waitForEvent('serviceworker', { timeout: 15000 });
    await sw.evaluate(() => { self.fetch = async () => new Response(JSON.stringify(self.busy ? { error: 'Too many uploads' } : { url: 'https://my-page.fylo.live', projectId: 's1', expiresAt: new Date(Date.now() + 18e5).toISOString() }), { status: self.busy ? 429 : 200 }); });
    const rate = () => sw.evaluate(async () => (await chrome.storage.local.get('rate')).rate), set = (r) => sw.evaluate((r) => chrome.storage.local.set({ rate: r }), r);
    await c.route('https://store.test/**', (r) => r.fulfill({ contentType: 'text/html', body: 'store' }));
    await c.route('https://chatgpt.com/**', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><title>Chat</title><body style="background:#000;color:#eee;height:900px"><style>button{all:unset}</style><main style="padding-top:480px"><section data-turn="assistant"><div data-message-author-role="assistant" data-message-id="1"><div class="markdown"><p>Hello</p><div data-markdown-copy="code-block"><div data-markdown-copy="exclude"><div class="flex items-center gap-px" style="display:flex"><button aria-label="Copy code">c</button></div></div><pre><code>&lt;!DOCTYPE html&gt;&lt;title&gt;My Page&lt;/title&gt;&lt;h1&gt;Hi&lt;/h1&gt;</code></pre></div></div></div><div class="turn-action-controls" style="display:flex"><button data-testid="copy-turn-action-button">c</button></div></section></main>` }));
    const p = await c.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.goto('https://chatgpt.com/c/t');
    const ask = p.locator('.cx-toast.cx-ask'), link = p.locator('.cx-toast.cx-stay'), btn = p.locator('.cx-btn[data-cx-scope]').first();
    const save = async () => { await btn.click(); await Promise.all([p.waitForEvent('download'), p.locator('.cx-item[data-id="md"]').click()]); await p.waitForTimeout(400); };
    for (let i = 0; i < 6; i++) await save();
    await p.waitForTimeout(1800); assert.equal(await ask.count(), 0, 'not on the first day'); assert.equal((await rate()).n, 6);
    await set({ ...await rate(), since: Date.now() - 3 * 864e5 - 1 });
    await save(); await ask.waitFor({ timeout: 5000 }); assert.match(await ask.textContent(), /7 times/); await p.waitForTimeout(300);
    if (out) await p.screenshot({ path: out + '/rate-ask.png' });
    await p.waitForTimeout(6000); assert.equal(await ask.count(), 1, 'waits for an answer');
    await ask.locator('button.cx-act').last().click(); await p.waitForTimeout(600); assert.equal(await ask.count(), 0, 'Not now closes it');
    await save(); await p.waitForTimeout(1800); assert.equal(await ask.count(), 0, 'quiet after');
    // 20 saves later, on a publish: the link stays, and Rate opens the store
    await set({ ...await rate(), n: 26 }); await sw.evaluate(() => { self.busy = true; });
    await p.locator('.cx-pub').click(); await p.locator('.cx-error').waitFor({ timeout: 5000 }); await p.waitForTimeout(300); assert.equal((await rate()).n, 26, 'a failed publish does not count');
    await sw.evaluate(() => { self.busy = false; });
    await p.locator('.cx-pub').click(); await ask.waitFor({ timeout: 8000 }); assert.equal(await link.count(), 1, 'the published link stays'); await p.waitForTimeout(300);
    if (out) await p.screenshot({ path: out + '/rate-publish.png' });
    const [tab] = await Promise.all([c.waitForEvent('page'), ask.locator('button.cx-act').first().click()]);
    await tab.waitForURL(/store/); assert.match(tab.url(), /store\.test\/detail\/lgoepfbmaagccnbdbkgfgccienacnhma\/reviews$/); await tab.close();
    await p.waitForTimeout(500); assert.equal((await rate()).asked, 2); assert.equal(await ask.count(), 0); assert.equal(await link.count(), 1);
    await set({ ...await rate(), n: 500 }); await save(); await p.waitForTimeout(1800); assert.equal(await ask.count(), 0, 'never again');
    // popup
    await set({ n: 1, at: 5, asked: 0, since: 0 });
    const q = await c.newPage(); await q.setViewportSize({ width: 340, height: 600 }); await q.goto(`chrome-extension://${sw.url().split('/')[2]}/src/popup/popup.html`); await q.waitForTimeout(400);
    if (out) await q.screenshot({ path: out + '/rate-popup.png' });
    const v = await q.evaluate(() => chrome.runtime.getManifest().version);
    assert.equal(await q.locator('#report').getAttribute('href'), `https://chatsave.app/report-a-problem?version=${v}`); assert.equal(await q.locator('#rate').getAttribute('href'), 'https://chromewebstore.google.com/detail/lgoepfbmaagccnbdbkgfgccienacnhma/reviews');
    await q.locator('#rate').evaluate((a) => { a.href = 'https://store.test/'; a.click(); }); await q.waitForTimeout(500); assert.equal((await rate()).asked, 2);
    console.log('rate ok');
  } catch (e) { bad = 1; console.log('rate FAIL', e.message.split('\n').slice(0, 6).join(' / ')); }
  await c.close(); process.exit(bad);
})();
