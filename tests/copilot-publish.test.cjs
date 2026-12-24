/* Publish on Copilot and GitHub Copilot: node copilot-publish.test.cjs <extension dir> */
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), assert = require('assert');
const ext = path.resolve(process.argv[2]);
const F = { 'index.html': '<!DOCTYPE html><html><head><title>My Site</title><link rel="stylesheet" href="styles.css"><link href="https://fonts.test/a.css"></head><body><a href="./about.html">a</a><script src="js/script.js"></script></body></html>', 'styles.css': 'body{color:red}', 'script.js': 'let a=1', 'about.html': '<!DOCTYPE html><title>About</title><link href="styles.css"><a href="index.html">home</a>' };
const want = [['index.html', F['index.html']], ['styles.css', F['styles.css']], ['about.html', F['about.html']], ['js/script.js', F['script.js']]];
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); let bad = 0;
  const open = async (url, body) => {
    const p = await b.newPage();
    await p.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><style>${fs.readFileSync(path.join(ext, 'src/content/content.css'))}</style><title>Chat</title><main>${body}</main>` })); await p.goto(url);
    await p.evaluate(() => { const ev = { addListener() {} }; let clip = 'OLD CLIPBOARD'; Object.defineProperty(navigator, 'clipboard', { value: { readText: async () => clip, writeText: async (t) => { clip = t; } } });
      window.chrome = { i18n: { getMessage: (k) => k }, runtime: { getURL: (x) => x, onMessage: ev, sendMessage: async (m) => { if (m.type === 'fylo.site') return window.site; if (m.type === 'fylo.publish') { window.sent = m; return { ok: true, url: 'https://x.fylo.dev' }; } return { connected: true }; } }, storage: { sync: { get: async (d) => d }, onChanged: ev } }; });
    return p;
  };
  const load = async (p) => { for (const s of JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'))).content_scripts[0].js) await p.addScriptTag({ path: path.join(ext, s) }); await p.waitForTimeout(200); };
  const sent = async (p) => { await p.waitForFunction(() => window.sent, null, { timeout: 15000 }); return p.evaluate(() => { const s = window.sent; window.sent = null; return s; }); };
  const test = async (name, fn) => { try { await fn(); console.log(name, 'ok'); } catch (e) { bad = 1; console.log(name, 'FAIL', e.message.split('\n')[0]); } };

  await test('copilot', async () => {
    const p = await open('https://copilot.com/chat/conversation/t', '<div data-message-index="0"><div data-testid="chatQuestion"><div data-testid="chatOutput">make it</div></div><div id="chatMessageResponse-1"><div data-testid="markdown-reply"></div></div></div>');
    await p.evaluate((F) => { const r = document.querySelector('[data-testid="markdown-reply"]'); for (const n in F) { const q = document.createElement('p'), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([F[n]])); a.download = a.textContent = 'Download ' + n; q.append(a); r.append(q); } r.insertAdjacentHTML('beforeend', '<pre><code>&lt;!DOCTYPE html&gt;&lt;p&gt;one&lt;/p&gt;</code></pre><pre><code>&lt;!DOCTYPE html&gt;&lt;p&gt;two&lt;/p&gt;</code></pre>'); }, F);
    await load(p);
    assert.equal(await p.locator('a + .cx-pub').count(), 2, 'pills on the two HTML files only');
    await p.locator('.cx-pub').first().click(); const m = await sent(p);
    assert.deepEqual(m.files.map((f) => [f.path, f.content]), want); assert.equal(m.title, 'My Site');
    assert.equal(await p.locator('.cx-code').count(), 2); await p.locator('.cx-code').last().click();
    const first = await sent(p); assert.equal(first.files[0].content, '<!DOCTYPE html><p>two</p>'); assert.equal(first.asNew, false);
    // once the chat has a site: ask, and do nothing when dismissed
    await p.evaluate(() => { window.site = { ok: true, update: { 'publish-code': 'https://old.fylo.live' } }; });
    const pill = p.locator('.cx-code').last();
    await pill.click(); assert.equal(await p.locator('.cx-menu-head').textContent(), 'old.fylo.live');
    if (process.argv[3]) await p.screenshot({ path: process.argv[3] });
    await p.keyboard.press('Escape'); await p.waitForTimeout(200); assert.equal(await p.locator('.cx-menu').count(), 0); assert.equal(await p.evaluate(() => window.sent), null); assert(await pill.isEnabled());
    await pill.click(); await p.locator('.cx-item[data-id=new]').click(); assert.equal((await sent(p)).asNew, true);
    await pill.click(); await p.locator('.cx-item[data-id=update]').click(); assert.equal((await sent(p)).asNew, false);
    const c = await p.evaluate(() => CX.exportMarkdown(CX.parser.conversation(), {})); assert(!/blob:|b_publish/.test(c), 'no dead links or button text in exports');
  });

  await test('github', async () => {
    const p = await open('https://github.com/copilot/tasks/t', '<button aria-expanded="false" id="art">Artifacts<span>4</span></button><ul id="list"></ul><div data-testid="content-preview"><div role="tablist"></div><div class="toolbarActions__1v"><button id="copy"></button><span aria-label="Copy code">Copy code</span></div></div>');
    await p.evaluate((F) => { let cur; const tabs = document.querySelector('[role=tablist]'), opened = [];
      const show = (n) => { cur = n; if (!opened.includes(n)) opened.push(n); tabs.innerHTML = opened.map((x) => `<button role="tab" ${x === n ? 'aria-selected="true"' : ''}>root/${x}</button>`).join(''); };
      window.show = show; window.drop = (n) => { delete F[n]; };
      document.getElementById('art').onclick = (e) => { e.currentTarget.setAttribute('aria-expanded', 'true'); document.getElementById('list').innerHTML = Object.keys(F).map((n) => `<li><button>${n}</button></li>`).join(''); };
      document.getElementById('list').onclick = (e) => setTimeout(() => show(e.target.textContent), 80);
      document.getElementById('copy').onclick = () => navigator.clipboard.writeText(F[cur]); show('styles.css'); }, F);
    await load(p); assert.equal(await p.locator('.cx-pub').count(), 0, 'no pill on a CSS file');
    await p.evaluate(() => show('index.html')); await p.waitForTimeout(100); assert.equal(await p.locator('.cx-pub').count(), 1);
    await p.locator('.cx-pub').click(); const m = await sent(p);
    assert.deepEqual(m.files.map((f) => [f.path, f.content]), want);
    assert.equal(await p.locator('[aria-selected=true]').textContent(), 'root/index.html', 'back on the page that was open');
    await p.waitForTimeout(200); await p.evaluate(() => show('script.js')); await p.waitForTimeout(100); assert.equal(await p.locator('.cx-pub').count(), 0);
    // a stylesheet that can't be read stops the publish
    await p.evaluate(() => { drop('styles.css'); document.getElementById('list').innerHTML = ''; document.getElementById('art').onclick({ currentTarget: document.getElementById('art') }); show('index.html'); });
    await p.waitForTimeout(100); await p.locator('.cx-pub').click(); await p.getByText('t_pubfail: styles.css').waitFor({ timeout: 8000 }); assert.equal(await p.evaluate(() => window.sent), null);
  });
  await test('github files tab', async () => { // Dec 2026: a file link in the reply opens this instead
    const p = await open('https://github.com/copilot/tasks/t', '<button aria-expanded="false" id="art">Artifacts<span>4</span></button><ul id="list"></ul><div data-testid="content-preview"><div role="tablist"><button role="tab" aria-selected="true" id="tab">Files</button></div><div class="toolbarActions__1v" hidden><button id="oldcopy"></button><span aria-label="Copy code">Copy code</span></div><section aria-label="Workspace files"><ul id="tree"></ul><section aria-label="File preview"><h3></h3><div class="fileActions__x"><button id="copy" data-telemetry-action="copilot.workbench.copy_file"></button><span>Copy file contents</span></div></section></section></div>');
    await p.evaluate((F) => { let cur; const $ = (i) => document.getElementById(i), h = document.querySelector('h3'), inFolder = 'script.js';
      const show = (n) => { h.textContent = '/root/' + n; $('copy').setAttribute('aria-disabled', 'true'); setTimeout(() => { cur = n; $('copy').setAttribute('aria-disabled', 'false'); }, 600); }; window.show = show;
      $('tree').innerHTML = '<li><button title="file:///root/js">js</button></li><li><button title="file:///other/styles.css">styles.css</button></li>' + Object.keys(F).filter((n) => n !== inFolder).map((n) => `<li><button title="file:///root/${n}">${n}</button></li>`).join('');
      $('tree').onclick = (e) => show(e.target.textContent);
      $('copy').onclick = () => { if ($('copy').ariaDisabled !== 'true') navigator.clipboard.writeText(F[cur]); };
      $('art').onclick = (e) => { e.currentTarget.setAttribute('aria-expanded', 'true'); $('list').innerHTML = Object.keys(F).map((n) => `<li><button>${n}</button></li>`).join(''); };
      let old; $('list').onclick = (e) => { old = e.target.textContent; document.querySelector('section').hidden = true; document.querySelector('.toolbarActions__1v').hidden = false; $('tab').textContent = 'root/' + old; };
      $('oldcopy').onclick = () => navigator.clipboard.writeText(F[old]); show('styles.css'); }, F);
    await load(p); assert.equal(await p.locator('.cx-pub').count(), 0, 'no pill on a CSS file');
    await p.evaluate(() => show('index.html')); await p.waitForTimeout(100); assert.equal(await p.locator('.fileActions__x > .cx-pub').count(), 1);
    await p.locator('.cx-pub').click(); assert.deepEqual((await sent(p)).files.map((f) => [f.path, f.content]), want);
  });
  await b.close(); process.exit(bad);
})();
