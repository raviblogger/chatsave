/* Publishing without an account: node guest.test.cjs <extension dir> [screenshot dir]. Real extension, fake ChatGPT page and fake Fylo: publish → 30-minute link → Keep it (sign in) → same link claimed → next publish updates it. */
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), assert = require('assert'); const ext = path.resolve(process.argv[2]), out = process.argv[3];
(async () => {
  const c = await chromium.launchPersistentContext('/tmp/prof' + Date.now(), { executablePath: '/usr/bin/google-chrome', headless: false, args: ['--headless=new', '--no-sandbox', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--disable-features=DisableLoadExtensionCommandLineSwitch'], ignoreDefaultArgs: ['--disable-extensions'] });
  let bad = 0; setTimeout(() => process.exit(1), 80000);
  try {
    const sw = c.serviceWorkers()[0] || await c.waitForEvent('serviceworker', { timeout: 15000 });
    await sw.evaluate(() => {
      self.calls = []; self.claimStatus = 200;
      const J = (o, status = 200) => new Response(JSON.stringify(o), { status });
      self.fetch = async (u, o = {}) => {
        const p = new URL(u).pathname, m = o.method || 'GET', call = { p, m, auth: o.headers?.Authorization || null };
        if (o.body instanceof FormData) { const f = o.body.get('file'); call.name = f.name; call.b64 = btoa(String.fromCharCode(...new Uint8Array(await f.arrayBuffer()))); } else if (typeof o.body === 'string') call.body = o.body;
        self.calls.push(call);
        if (p === '/api/upload') return self.busy ? J({ error: 'Too many uploads' }, 429) : J({ url: 'https://my-page.fylo.live', projectId: 'secret1', expiresAt: new Date(Date.now() + 18e5).toISOString() });
        if (p === '/api/v1/sites/claim') return self.claimStatus === 200 ? J({ id: 's9', url: 'https://my-page.fylo.live' }) : J({ error: { code: 'plan_limit', message: 'Plan full' } }, self.claimStatus);
        if (p.endsWith('/register')) return J({ client_id: 'c' }); if (p.endsWith('/token')) return J({ access_token: 'tok', expires_in: 3600 });
        if (p === '/api/v1/me') return J({ email: 'a@b.c' });
        return J({ id: 's9', url: 'https://my-page.fylo.live' });
      };
      chrome.identity.launchWebAuthFlow = async ({ url }) => { const q = new URL(url).searchParams; return `${q.get('redirect_uri')}?code=x&state=${q.get('state')}`; };
    });
    const calls = (p) => sw.evaluate((p) => self.calls.filter((x) => x.p.startsWith(p)), p);
    const code = '&lt;!DOCTYPE html&gt;&lt;title&gt;My Page&lt;/title&gt;&lt;h1&gt;Hi&lt;/h1&gt;';
    await c.route('https://chatgpt.com/**', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><title>Chat</title><body style="background:#000;color:#eee;height:900px"><style>input[type=checkbox]{appearance:none;width:0;height:0}button{all:unset}</style><main style="padding-top:480px"><section data-turn="assistant"><div data-message-author-role="assistant" data-message-id="1"><div class="markdown"><div data-markdown-copy="code-block"><div data-markdown-copy="exclude"><div class="flex items-center gap-px" style="display:flex"><button aria-label="Copy code">c</button></div></div><pre><code>${code}</code></pre></div></div></div><div class="turn-action-controls" style="display:flex"><button data-testid="copy-turn-action-button">c</button></div></section></main>` }));
    const p = await c.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.goto('https://chatgpt.com/c/t');
    const ok = p.locator('.cx-toast.cx-stay');
    await p.locator('.cx-pub').click(); await ok.waitFor({ timeout: 5000 });
    assert.match(await ok.locator('span').textContent(), /^Live until \d+:\d\d/); assert.equal(await ok.locator('a').getAttribute('href'), 'https://my-page.fylo.live');
    if (out) await p.screenshot({ path: out + '/guest-toast.png' });
    const up = (await calls('/api/upload'))[0]; assert.equal(up.name, 'my-page.html'); assert.equal(up.auth, null); assert.match(Buffer.from(up.b64, 'base64').toString(), /<h1>Hi/); assert.equal((await calls('/api/v1')).length, 0);
    // logged out again: a new link, no "update" question
    await p.locator('.cx-pub').click(); await p.waitForTimeout(1500); assert.equal(await p.locator('.cx-menu').count(), 0); assert.equal((await calls('/api/upload')).length, 2); assert.equal(await ok.count(), 1);
    // a full plan keeps the link and says why
    await sw.evaluate(() => { self.claimStatus = 402; }); await ok.locator('button.cx-act').click(); await p.locator('.cx-error', { hasText: 'Plan full' }).waitFor({ timeout: 5000 }); assert.equal(await ok.count(), 1);
    await sw.evaluate(() => { self.claimStatus = 200; }); await ok.locator('button.cx-act').click(); await p.locator('.cx-stay', { hasText: 'Saved to your account' }).waitFor({ timeout: 5000 });
    const cl = (await calls('/api/v1/sites/claim')).at(-1); assert.equal(cl.body, '{"project_id":"secret1"}'); assert.equal(cl.auth, 'Bearer tok');
    await p.locator('.cx-pub').click(); await p.locator('.cx-pick [data-id="update"]').click(); await p.locator('.cx-stay', { hasText: 'updated' }).waitFor({ timeout: 5000 });
    assert.equal((await calls('/api/v1/sites/s9')).at(-1).m, 'PUT');
    // several files go up as a ZIP; signing in first and publishing also claims; errors are shown
    const q = await c.newPage(); await q.goto(`chrome-extension://${sw.url().split('/')[2]}/src/popup/popup.html`);
    const send = (m) => q.evaluate((m) => chrome.runtime.sendMessage(m), m), site = (chat, files) => ({ type: 'fylo.publish', kind: 'code', title: 'Test', chat, files });
    await send({ type: 'fylo.disconnect' });
    assert.deepEqual((await send({ type: 'fylo.site', chat: 'https://chatgpt.com/c/t' })).update, { 'publish-page': null, 'publish-code': null }, 'signed out: nothing to update');
    await send(site('https://a.test/1', [{ path: 'index.html', content: '<p>é' }, { path: 'img/a.bin', content: 'AAH/', encoding: 'base64' }]));
    const z = (await calls('/api/upload')).at(-1); assert.equal(z.name, 'my-ai-site.zip'); fs.writeFileSync('/tmp/g.zip', Buffer.from(z.b64, 'base64'));
    const un = (f) => require('child_process').execFileSync('unzip', ['-p', '/tmp/g.zip', f]); assert.equal(un('index.html').toString(), '<p>é'); assert.deepEqual([...un('img/a.bin')], [0, 1, 255]);
    await send({ type: 'fylo.connect' }); const r = await send(site('https://a.test/1', [{ path: 'index.html', content: 'x' }])); assert.equal(r.updated, true, 'claimed, then updated');
    await send({ type: 'fylo.disconnect' }); await sw.evaluate(() => { self.busy = true; }); assert.equal((await send(site('https://a.test/2', [{ path: 'index.html', content: 'x' }]))).error, 'Too many uploads');
    if (out) { await q.reload(); await q.setViewportSize({ width: 340, height: 560 }); await q.locator('[data-tab="connect"]').click(); await q.waitForTimeout(400); await q.screenshot({ path: out + '/guest-popup.png' }); }
    console.log('guest ok');
    // the menu: Reply / Whole chat is remembered, and Code publishes this reply's code
    await p.bringToFront(); const btn = p.locator('.cx-btn[data-cx-scope]').first();
    await btn.click(); await p.locator('[data-whole="1"]').click(); if (out) await p.screenshot({ path: out + '/menu.png' });
    assert.equal(await p.locator('.cx-menu .cx-pub').count(), 0, 'no Publish pill beside the menu\'s own Copy');
    await p.keyboard.press('Escape'); await btn.click(); assert.equal(await p.locator('[data-whole="1"]').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await p.locator('.cx-menu .cx-item').evaluateAll((x) => x.map((e) => e.dataset.id)), ['pdf', 'docx', 'md', 'html', 'txt', 'json', 'copy-md', 'notion', 'preview', 'publish-page', 'publish-code']);
    await sw.evaluate(() => { self.busy = false; }); await p.locator('.cx-item[data-id="publish-code"]').click(); await p.locator('.cx-stay', { hasText: 'Live until' }).waitFor({ timeout: 5000 });
    assert.match(Buffer.from((await calls('/api/upload')).at(-1).b64, 'base64').toString(), /<h1>Hi/);
    console.log('menu ok');
  } catch (e) { bad = 1; console.log('guest FAIL', e.message.split('\n').slice(0, 6).join(' / ')); }
  await c.close(); process.exit(bad);
})();
