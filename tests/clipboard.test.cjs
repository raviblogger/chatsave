/* Slow publish, and the link message staying until closed: [xvfb-run -a] node clipboard.test.cjs <extension dir>. Needs a display: headless Chrome never asks. Real Chrome and extension on a fake ChatGPT page; Fylo answers after 7 s, when the click no longer counts and Chrome would ask for the clipboard. */
const { chromium } = require('playwright'), path = require('path'), assert = require('assert'); const ext = path.resolve(process.argv[2]);
const wait = +(process.argv[3] || 7000);
(async () => {
  const c = await chromium.launchPersistentContext('/tmp/prof' + Date.now(), { executablePath: '/usr/bin/google-chrome', headless: false, args: ['--no-sandbox', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--disable-features=DisableLoadExtensionCommandLineSwitch'], ignoreDefaultArgs: ['--disable-extensions'] });
  let bad = 0; setTimeout(() => process.exit(1), 80000);
  try {
    const sw = c.serviceWorkers()[0] || await c.waitForEvent('serviceworker', { timeout: 15000 });
    await sw.evaluate(async (ms) => {
      await chrome.storage.local.set({ 'fylo.tokens': { access: 'x', refresh: null, exp: Date.now() + 1e9 }, 'fylo.me': { email: 'a@b.c' } });
      self.fetch = async () => { await new Promise((r) => setTimeout(r, ms)); const site = { id: 's1', url: 'https://live.test/', live_url: 'https://live.test/' }; return new Response(JSON.stringify({ ...site, site, data: site }), { headers: { 'content-type': 'application/json' } }); };
    }, wait);
    const p = await c.newPage();
    await p.route('https://chatgpt.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Chat</title><main><div data-markdown-copy="code-block"><div data-markdown-copy="exclude"><div class="flex items-center gap-px" style="display:flex"><button aria-label="Copy code">c</button></div></div><pre><code>&lt;!DOCTYPE html&gt;&lt;title&gt;T&lt;/title&gt;&lt;h1&gt;Hi&lt;/h1&gt;</code></pre></div></main>' }));
    await p.goto('https://chatgpt.com/c/t'); await p.bringToFront();
    await p.locator('.cx-pub').click();
    await new Promise((r) => setTimeout(r, wait + 1500)); // no page calls here: Playwright's count as clicks
    const toast = p.locator('.cx-toast.cx-success').last();
    await toast.waitFor({ timeout: 1000 }).catch(() => { throw new Error('link not shown: held back by the clipboard question'); });
    const text = await toast.locator('span').textContent(); assert.equal(await toast.locator('a').getAttribute('href'), 'https://live.test/');
    await c.grantPermissions(['clipboard-read'], { origin: 'https://chatgpt.com' });
    const clip = await p.evaluate(() => navigator.clipboard.readText()).catch((e) => e.message);
    console.log(JSON.stringify({ text, clip }));
    assert.equal(/copied/.test(text), clip === 'https://live.test/', 'the message says "copied" only when it is');
    console.log('clipboard ok');
    await p.waitForTimeout(10000); assert.equal(await p.locator('.cx-toast').count(), 1, 'the link stays until closed');
    if (process.argv[4]) await p.screenshot({ path: process.argv[4] });
    await p.locator('.cx-pub').click(); await p.locator('.cx-menu [data-id="update"]').click(); // same chat again: update
    await p.locator('.cx-success', { hasText: 'updated' }).waitFor({ timeout: wait + 3000 });
    assert.equal(await p.locator('.cx-stay').count(), 1, 'the update replaces the old link');
    await p.waitForTimeout(10000); assert.equal(await p.locator('.cx-toast').count(), 1, 'the update stays too');
    await p.locator('.cx-toast .cx-close').click(); await p.waitForTimeout(500); assert.equal(await p.locator('.cx-toast').count(), 0, 'closes on click');
    console.log('stays ok');
  } catch (e) { bad = 1; console.log('clipboard FAIL', e.message.split('\n')[0]); }
  await c.close(); process.exit(bad);
})();
