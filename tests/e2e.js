// End-to-end: real Chrome + the unpacked extension (pointed at a mock Fylo),
// a fake claude.ai chat served through routing. Run: node tests/e2e.js
// (needs playwright; set CHROME_PATH to use a local Chrome).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const assert = require('assert');
const mock = require('./mock-fylo');

const SRC = path.resolve(__dirname, '..');
let step = 0;
const ok = (m) => console.log(`  ✓ ${++step}. ${m}`);

const PAGE_HTML = '<!DOCTYPE html><html><head><title>Coffee page</title></head><body><h1>Coffee &amp; Co</h1></body></html>';
const CHAT = `<!DOCTYPE html><html><head><title>Coffee page - Claude</title></head><body><main>
<div data-test-render-count="1"><div data-testid="user-message"><p>Make me a landing page for my café, one HTML file.</p></div></div>
<div data-test-render-count="2"><div class="font-claude-response">
  <div class="standard-markdown"><p>Here is your landing page for the café.</p><pre><code class="language-html">${PAGE_HTML.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</code></pre></div>
  <div class="actions"><button aria-label="Copy">Copy</button><button aria-label="Retry">Retry</button></div>
</div></div>
</main>
<aside id="artifact"><div class="head">Coffee page <button id="artCopy">Copy</button></div></aside>
<script>document.getElementById('artCopy').onclick = () => navigator.clipboard.writeText(${JSON.stringify(PAGE_HTML)});</script>
</body></html>`;

function buildTestCopy(base) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-ext-'));
  for (const f of ['manifest.json', 'icons', 'src']) fs.cpSync(path.join(SRC, f), path.join(dir, f), { recursive: true });
  const sw = path.join(dir, 'src/bg/service-worker.js');
  const code = fs.readFileSync(sw, 'utf8');
  assert(code.includes("const FYLO = 'https://fylo.host';"));
  fs.writeFileSync(sw, code.replace("const FYLO = 'https://fylo.host';", `const FYLO = '${base}';`));
  const mf = path.join(dir, 'manifest.json');
  const m = JSON.parse(fs.readFileSync(mf, 'utf8'));
  m.host_permissions.push('http://127.0.0.1/*');
  fs.writeFileSync(mf, JSON.stringify(m, null, 2));
  return dir;
}

const sitePuts = () => mock.log.filter((l) => l.method === 'PUT' && l.path.startsWith('/api/v1/sites/'));
const sitePosts = () => mock.log.filter((l) => l.method === 'POST' && l.path === '/api/v1/sites');

/* Open the reply's Export menu; returns the publish items' labels. */
async function openMenu(page) {
  await page.click('.cx-btn[data-cx-scope="message"]');
  await page.waitForSelector('.cx-menu');
  return page.$$eval('.cx-item', (els) => Object.fromEntries(els.map((e) => [e.dataset.id, e.querySelector('span').textContent])));
}
/* Wait for a toast containing `text`; returns its text and links. */
async function toast(page, text) {
  const h = await page.waitForFunction((t) => [...document.querySelectorAll('.cx-toast')].find((e) => e.textContent.includes(t)), text, { timeout: 15000 });
  const r = await h.evaluate((e) => ({ text: e.querySelector('span').textContent, links: [...e.querySelectorAll('a')].map((a) => ({ label: a.textContent, href: a.getAttribute('href') })) }));
  await page.evaluate(() => document.querySelectorAll('.cx-toast').forEach((e) => e.remove()));
  return r;
}

(async () => {
  const base = await mock.start();
  const ext = buildTestCopy(base);
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'cs-prof-')), {
    executablePath: process.env.CHROME_PATH, headless: true,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--no-sandbox'],
    viewport: { width: 1280, height: 900 }
  });
  const errors = [];
  try {
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://claude.ai' });
    await ctx.route('https://claude.ai/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: CHAT }));

    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 15000 });
    ok(`extension loaded (${new URL(sw.url()).host})`);

    /* ---------- guide page on install ---------- */
    const guide = ctx.pages().find((p) => p.url().endsWith('/src/welcome/welcome.html')) || await ctx.waitForEvent('page', { predicate: (p) => p.url().endsWith('/src/welcome/welcome.html'), timeout: 10000 });
    await guide.waitForLoadState();
    assert((await guide.textContent('h1')).includes('Thanks for installing ChatSave'));
    await guide.close();
    ok('Guide page opens on install');

    /* ---------- v1.0.4 data: a raw-URL key for this chat's page ---------- */
    mock.sites.site0 = { id: 'site0', subdomain: 'old-chat', url: 'https://old-chat.fylo.dev' };
    await sw.evaluate(() => chrome.storage.local.set({ 'fylo.sites': { 'https://claude.ai/chat/abc?model=x#page': { id: 'site0', url: 'https://old-chat.fylo.dev', title: 'Coffee page', at: 1 } } }));

    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('https://claude.ai/chat/abc');
    await page.waitForSelector('.cx-btn[data-cx-scope="message"]', { timeout: 10000 });

    let labels = await openMenu(page);
    assert.equal(labels['publish-page'], 'Update web page');
    assert.equal(labels['publish-code'], 'Publish code as a live site');
    assert(await page.isVisible('.cx-menu [data-opt="asNew"]'));
    const stored = await sw.evaluate(() => chrome.storage.local.get('fylo.sites'));
    const keys = Object.keys(stored['fylo.sites']);
    assert.equal(keys.length, 1);
    assert(/^[0-9a-f]{64}$/.test(keys[0]), keys[0]);
    assert(!JSON.stringify(stored).includes('claude.ai'), 'no chat URL in storage');
    ok('Old raw-URL entry moved to a SHA-256 key (no chat URL stored); menu says "Update web page" + shows "Publish as a new site"');

    /* ---------- fix 1: republish updates ---------- */
    await page.click('.cx-item[data-id="publish-page"]'); // not connected yet → OAuth against the mock, then publish
    let t = await toast(page, 'Your site is updated');
    assert.equal(t.text, 'Your site is updated · Same URL, new version · link copied');
    assert.equal(t.links[0].href, 'https://old-chat.fylo.dev');
    assert.equal(sitePuts().at(-1).path, '/api/v1/sites/site0');
    assert.equal(sitePosts().length, 0);
    assert.equal(sitePuts().at(-1).headers['x-fylo-source'], 'extension:chatsave');
    ok('Update web page (after OAuth) PUTs the v1.0.4 site, no new site');

    await openMenu(page);
    await page.click('.cx-item[data-id="publish-code"]');
    t = await toast(page, 'Published');
    assert.equal(sitePosts().length, 1);
    const codeSite = sitePosts().at(-1);
    assert(JSON.parse(codeSite.body).files[0].content.includes('Coffee &amp; Co'));
    const codeUrl = t.links[0].href;
    labels = await openMenu(page);
    assert.equal(labels['publish-code'], 'Update live site');
    await page.click('.cx-item[data-id="publish-code"]');
    t = await toast(page, 'Your site is updated');
    assert.equal(t.links[0].href, codeUrl);
    assert.equal(sitePosts().length, 1);
    ok('Publish code: first time POSTs, then "Update live site" PUTs the same site');

    /* Same chat with a ?query, published from the artifact panel button: still the same code site. */
    await page.goto('https://claude.ai/chat/abc?ref=sidebar#top');
    await page.waitForSelector('#artifact .cx-pub', { timeout: 10000 });
    const putsBefore = sitePuts().length;
    await page.click('#artifact .cx-pub');
    t = await toast(page, 'Your site is updated');
    assert.equal(t.links[0].href, codeUrl);
    assert.equal(sitePuts().length, putsBefore + 1);
    assert.equal(sitePosts().length, 1);
    ok('Artifact-panel Publish on the same chat with ?query/#hash updates the same code site');

    /* Publish as a new site */
    labels = await openMenu(page);
    await page.check('.cx-menu [data-opt="asNew"]');
    assert.equal(await page.textContent('.cx-item[data-id="publish-page"] span'), 'Publish as web page');
    await page.click('.cx-item[data-id="publish-page"]');
    t = await toast(page, 'Published');
    assert.equal(sitePosts().length, 2);
    const newPageUrl = t.links[0].href;
    assert.notEqual(newPageUrl, 'https://old-chat.fylo.dev');
    ok('"Publish as a new site" flips the label back and POSTs a new site');

    /* ---------- fix 4: AI Safe Mode ---------- */
    mock.safeMode = true;
    await openMenu(page);
    await page.click('.cx-item[data-id="publish-page"]');
    t = await toast(page, 'Waiting for your approval');
    mock.safeMode = false;
    assert(t.text.includes('AI Safe Mode is on, so this change is not live yet. Approve it in your Fylo dashboard and it goes live at this URL.'));
    const newId = sitePuts().at(-1).path.split('/').pop();
    assert.deepEqual(t.links, [{ label: 'Open preview', href: `https://fylo.host/preview/${newId}` }, { label: 'Approve in Fylo', href: 'https://fylo.host/dashboard/ai-safe-mode' }]);
    assert(!t.text.includes('updated') && !t.text.includes('copied'));
    const saved = Object.values((await sw.evaluate(() => chrome.storage.local.get('fylo.sites')))['fylo.sites']).map((s) => s.url);
    assert(saved.includes(newPageUrl) && !saved.some((u) => u.includes('/preview/')), 'saved URL is the live one');
    ok('AI Safe Mode (202 pending): "Waiting for your approval" with Open preview + Approve in Fylo; saved URL unchanged');

    assert.deepEqual(errors, []);
    ok('no page errors');
    console.log('\nAll passed.');
  } catch (e) {
    console.error(e); process.exitCode = 1;
  } finally {
    await ctx.close(); mock.stop();
  }
})();
