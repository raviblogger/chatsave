// End-to-end: real Chrome + the unpacked extension (pointed at a mock Fylo),
// a fake claude.ai chat served through routing. Run: node tests/e2e.js
// (needs playwright; set CHROME_PATH to use a local Chrome).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const assert = require('assert');
const { execFileSync } = require('child_process');
const mock = require('./mock-fylo');

const SRC = path.resolve(__dirname, '..');
const SHOTS = path.join(__dirname, 'shots');
let step = 0;
const ok = (m) => console.log(`  ✓ ${++step}. ${m}`);

const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const SHOT = 'iVBORw0KGgoAAAANSUhEUgAAASwAAADICAIAAADdvUsCAAACZUlEQVR4Xu3VsQ2DQBQFQQ6Ruwoil3WRK6IyqiByB5YLIPUGnmngnU5a/bHPawE6azcNfIkQYiKEmAghJkKIiRBiIoSYCCEmQoiJEGIihJgIISZCiIkQYiKEmAghJkKIiRBiIoSYCCEmQoiJEGIihJgIISZCiIkQYiKEmAghJkKIiRBiIoSYCCEmQoiJEGIihJgIISZCiIkQYiKE2Fbtn8ejmoY7z9f795/jEkJMhBATIcRECDERQkyEEBMhxEQIMRFCTIQQEyHERAgxEUJMhBATIcRECDERQkyEEBMhxEQIMRFCTIQQEyHERAgxEUJMhBATIcRECDERQkyEEBMhxEQIMRFCTIQQEyHERAgxEUJMhBATIcRECDERQkyEEBMhxEQIMRFCTIQQEyHERAgxEUJMhBATIcRECDERQkyEEBMhxEQIMRFCTIQQEyHERAgxEUJMhBATIcRECDERQkyEEBMhxEQIMRFCTIQQEyHERAgxEUJMhBATIcRECDERQkyEEBMhxEQIMRFCTIQQEyHERAgxEUJMhBATIcRECDERQkyEEBMhxEQIMRFCTIQQEyHERAgxEUJMhBATIcRECDERQkyEEBMhxEQIMRFCTIQQEyHERAgxEUJMhBATIcRECDERQkyEEBMhxEQIMRFCTIQQEyHERAixsc8rfgL8N5cQYiKEmAghJkKIiRBiIoSYCCEmQoiJEGIihJgIISZCiIkQYiKEmAghJkKIiRBiIoSYCCEmQoiJEGIihJgIISZCiIkQYiKEmAghJkKIiRBiIoSYCCEmQoiJEGIihJgIISZCiIkQYiKE2AdZZwd3Yuoy5wAAAABJRU5ErkJggg=='; // 300×200 screenshot stand-in
const FAVICON = 'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAs0lEQVR4Xu2X3Q2AIBCD0WUcyVGcwVEcyWk0PkAE7qD8HJJIn6U9vpIgSv1dUw6Ac1svbt2yH0me8Meh0JJhZoRATvgjZF2QAGKAiquGJVAzPESDHKB2uBblC50BSXkDSO2eo2ANIB1ODdFfBa1lCLTC79YwKhgEBgFDIPVPplQ6b1RgEWhVwzvHq0B6CNe/zzMgRYHyZQnUHoLzgx4mJVd1bCPQGYiZlLyMIAKuar4NP9cNVwpENsCk8M4AAAAASUVORK5CYII='; // 32px orange dot
const PAGE_HTML = '<!DOCTYPE html><html><head><title>Coffee page</title></head><body><h1>Coffee &amp; Co</h1></body></html>';
const CHAT = `<!DOCTYPE html><html><head><title>Coffee page - Claude</title><link rel="icon" href="/images/icon-32.png" sizes="32x32"></head><body><main>
<div data-test-render-count="0"><div data-testid="user-message"><p>Hi, I run a café.</p></div></div>
<div data-test-render-count="0"><div class="font-claude-response"><div class="standard-markdown"><p>Nice! How can I help with the café?</p></div></div></div>
<div data-test-render-count="1"><button type="button" data-testid="file-thumbnail" aria-label="shot.png, PNG"><img alt="" src="/api/files/shot/thumbnail"></button><div data-testid="user-message"><p>Make me a landing page for my café, one HTML file.</p></div></div>
<div data-test-render-count="2"><div class="font-claude-response">
  <div class="standard-markdown"><p>Here is your landing page for the café.</p><p>The<span data-hang-space="dq"> </span><span data-hang-quote="dq"><span>“menu” section is written once.</span></span></p>
    <div data-testid="code-block"><div id="codeHead" style="display:flex;gap:4px"><span>html</span><button aria-label="Copy code">Copy code</button></div><pre><code class="language-html">${esc(PAGE_HTML)}</code></pre></div></div>
  <div class="actions"><button aria-label="Copy">Copy</button><button aria-label="Retry">Retry</button></div>
</div></div>
</main>
<aside id="artifact"><div class="head">Coffee page <button id="artCopy">Copy</button></div></aside>
<script>document.getElementById('artCopy').onclick = () => navigator.clipboard.writeText(${JSON.stringify(PAGE_HTML)});</script>
</body></html>`;

/* claude.ai keeps only rows near the screen in the page: this chat shows just its last exchange,
   while its API (mocked below) holds all of it, plus an abandoned branch that must not export. */
const API_CHAT_ID = '11111111-2222-3333-4444-555555555555';
const API_CHAT = `<!DOCTYPE html><html><head><title>Long chat - Claude</title></head><body><main>
<div class="shell-turn" style="height:300px"></div>
<div data-test-render-count="3"><div data-testid="user-message"><p>Last question</p></div></div>
<div data-test-render-count="4"><div class="font-claude-response"><div class="standard-markdown"><p>Last answer.</p></div>
  <div class="actions"><button aria-label="Copy">Copy</button></div></div></div></main></body></html>`;
const API_JSON = {
  name: 'API chat title', model: 'claude-opus-5-5', current_leaf_message_uuid: 'a2',
  chat_messages: [
    { uuid: 'u1', parent_message_uuid: '00000000-0000-4000-8000-000000000000', sender: 'human', created_at: '2026-12-18T16:06:00Z', content: [{ type: 'text', text: 'First question\nsecond line' }],
      files: [{ file_kind: 'image', file_name: 'pasted.png', preview_url: '/api/org1/files/f1/preview', thumbnail_url: '/api/org1/files/f1/thumbnail' }] },
    { uuid: 'a1', parent_message_uuid: 'u1', sender: 'assistant', created_at: '2026-12-18T16:08:00Z', content: [
      { type: 'text', text: '## Plan\n\n| Fix | Applies |\n|---|---|\n| 1 | yes |\n\n```js\nconst x = 1;\n```' },
      { type: 'tool_use', name: 'bash', input: { command: 'ls' } }, { type: 'tool_result', content: [{ type: 'text', text: 'TOOL OUTPUT' }] },
      { type: 'text', text: 'Done with **bold** and `code`.' }] },
    { uuid: 'u2x', parent_message_uuid: 'a1', sender: 'human', created_at: '2026-12-18T16:09:00Z', content: [{ type: 'text', text: 'Abandoned branch' }] },
    { uuid: 'u2', parent_message_uuid: 'a1', sender: 'human', created_at: '2026-12-18T16:10:00Z', content: [{ type: 'text', text: 'Last question' }] },
    { uuid: 'a2', parent_message_uuid: 'u2', sender: 'assistant', created_at: '2026-12-18T16:11:00Z', content: [{ type: 'text', text: 'Last answer.' }] }
  ]
};

/* ChatGPT: an HTML code block showing its Preview tab, so its code isn't in the page until "Code" is clicked. */
const GPT_CHAT = `<!DOCTYPE html><html><head><title>Write HTML Heading</title></head><body><main>
<article data-turn="user"><div data-message-author-role="user"><p>Write me an HTML page.</p></div></article>
<article data-turn="assistant"><div data-message-author-role="assistant"><div class="markdown"><p>Here is the complete page for your website.</p>
<div data-markdown-copy="code-block"><div data-markdown-copy="exclude"><div class="flex items-center gap-px" style="display:flex"><button aria-label="Code">Code</button><button aria-label="Preview">Preview</button><button aria-label="Copy">Copy</button></div></div>
<div id="body"><div data-code-block-preview-pane="html">(rendered preview)</div></div></div></div></div></article></main>
<script>
const body = document.getElementById('body');
document.querySelector('[aria-label="Code"]').onclick = () => setTimeout(() => { body.innerHTML = '<pre><code>' + ${JSON.stringify(esc(PAGE_HTML))} + '</code></pre>'; }, 200);
document.querySelector('[aria-label="Preview"]').onclick = () => { body.innerHTML = '<div data-code-block-preview-pane="html">(rendered preview)</div>'; };
</script></body></html>`;

function buildTestCopy(base) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-ext-'));
  for (const f of ['manifest.json', '_locales', 'icons', 'lib', 'src']) fs.cpSync(path.join(SRC, f), path.join(dir, f), { recursive: true });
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
  const h = await page.waitForFunction((t) => [...document.querySelectorAll('.cx-toast')].find((e) => e.textContent.includes(t)), text, { timeout: 15000 })
    .catch(async (e) => { throw new Error(`no toast "${text}"; showing: ${JSON.stringify(await page.$$eval('.cx-toast', (x) => x.map((y) => y.textContent)))}`); });
  const r = await h.evaluate((e) => ({ text: e.querySelector('span').textContent, links: [...e.querySelectorAll('a')].map((a) => ({ label: a.textContent, href: a.getAttribute('href') })) }));
  await page.evaluate(() => document.querySelectorAll('.cx-toast').forEach((e) => e.remove()));
  return r;
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const base = await mock.start();
  const ext = buildTestCopy(base);
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'cs-prof-')), {
    executablePath: process.env.CHROME_PATH, headless: true,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--no-sandbox'],
    viewport: { width: 1280, height: 900 }, colorScheme: 'dark'
  });
  const errors = [];
  try {
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://claude.ai' });
    await ctx.route('https://claude.ai/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: CHAT }));
    // Later routes win: the mock Claude site serves the icon its <link rel="icon"> names (Playwright can't route /favicon.ico itself).
    await ctx.route('https://claude.ai/api/organizations', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify([{ uuid: 'org1' }]) }));
    await ctx.route(`https://claude.ai/api/organizations/org1/chat_conversations/${API_CHAT_ID}?**`, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(API_JSON) }));
    await ctx.route('https://claude.ai/api/org1/files/f1/preview', (r) => r.fulfill({ contentType: 'image/png', body: Buffer.from(SHOT, 'base64') }));
    await ctx.route(`https://claude.ai/chat/${API_CHAT_ID}`, (r) => r.fulfill({ contentType: 'text/html', body: API_CHAT }));
    await ctx.route('https://claude.ai/api/files/shot/preview', (r) => r.fulfill({ contentType: 'image/png', body: Buffer.from(SHOT, 'base64') }));
    await ctx.route('https://claude.ai/images/icon-32.png', (r) => r.fulfill({ contentType: 'image/png', body: Buffer.from(FAVICON, 'base64') }));
    await ctx.route('https://chatgpt.com/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: GPT_CHAT }));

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
    page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
    await page.goto('https://claude.ai/chat/abc');
    await page.waitForSelector('.cx-btn[data-cx-scope="message"]', { timeout: 10000 });

    let labels = await openMenu(page);
    assert.equal(labels['publish-page'], 'Update web page');
    assert.equal(labels['publish-code'], 'Publish code as a live site');
    assert(await page.isVisible('.cx-menu [data-opt="asNew"]'));
    await page.screenshot({ path: `${SHOTS}/1-menu.png` });
    assert.deepEqual(await page.$$eval('.cx-item .cx-fylo', (es) => es.map((e) => [e.closest('.cx-item').dataset.id, e.title, !!e.querySelector('svg rect[fill="#4F46E5"]'), getComputedStyle(e.querySelector('svg')).opacity])), [['publish-page', 'Fylo.Host', true, '1'], ['publish-code', 'Fylo.Host', true, '1']]);
    const stored = await sw.evaluate(() => chrome.storage.local.get('fylo.sites'));
    const keys = Object.keys(stored['fylo.sites']);
    assert.equal(keys.length, 1);
    assert(/^[0-9a-f]{64}$/.test(keys[0]), keys[0]);
    assert(!JSON.stringify(stored).includes('claude.ai'), 'no chat URL in storage');
    ok('Old raw-URL entry moved to a SHA-256 key (no chat URL stored); menu says "Update web page" + shows "Publish as a new site"; fylo.host favicon on publish items');

    /* ---------- popup setting: which items the Export menu shows ---------- */
    await page.keyboard.press('Escape');
    const extId = new URL(sw.url()).host;
    const pop = await ctx.newPage();
    await pop.goto(`chrome-extension://${extId}/src/popup/popup.html`);
    await pop.waitForSelector('.tabs button[aria-selected="true"][data-tab="export"]');
    assert.equal(await pop.textContent('#state'), 'Open an AI chat');
    await pop.click('.tabs [data-tab="settings"]');
    await pop.waitForSelector('#menuItems input');
    assert.equal(await pop.$$eval('#menuItems input:checked', (x) => x.length), 10);
    for (const id of ['md', 'copy-md', 'docx', 'pdf', 'html', 'txt', 'json']) await pop.uncheck(`#menuItems input[value="${id}"]`);
    await pop.waitForFunction(async () => (await chrome.storage.sync.get('hiddenItems')).hiddenItems?.length === 7);
    await pop.setViewportSize({ width: 340, height: 900 });
    await pop.screenshot({ path: `${SHOTS}/3-popup.png`, fullPage: true });
    await pop.close();
    await page.bringToFront();
    labels = await openMenu(page);
    assert.deepEqual(Object.keys(labels), ['notion', 'publish-page', 'publish-code']);
    assert.equal(await page.$$eval('.cx-menu .cx-sep', (x) => x.length), 0, 'no separator with nothing above it');
    await page.keyboard.press('Escape');
    await sw.evaluate(() => chrome.storage.sync.set({ hiddenItems: [] }));
    await page.waitForTimeout(200);
    ok('Popup "Show in the Export menu": unticked items leave the open chat\'s menu (and the empty separator goes)');

    /* ---------- fix 1: republish updates ---------- */
    await openMenu(page);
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

    /* Code block's own toolbar: Publish pill before its Copy, same code site. */
    await page.waitForSelector('#codeHead .cx-code');
    assert.deepEqual(await page.$$eval('#codeHead > *', (es) => es.map((e) => e.textContent.trim())), ['html', 'Publish', 'Copy code']);
    await page.click('#codeHead .cx-code');
    t = await toast(page, 'Your site is updated');
    assert.equal(t.links[0].href, codeUrl);
    assert.equal(sitePosts().length, 1);
    /* Fylo Deployer installed too: its pill shows, ours steps aside. */
    await page.evaluate(() => { const s = document.createElement('span'); s.setAttribute('data-fylo-deployer', 'code'); document.getElementById('codeHead').prepend(s); });
    await page.waitForFunction(() => !document.querySelector('#codeHead .cx-code'));
    ok('Code block: Publish pill before its Copy updates the same code site; steps aside when Fylo Deployer shows its own');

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

    /* ---------- ChatGPT block in Preview: pill in its toolbar; publishing reads the code and flips back ---------- */
    const gpt = await ctx.newPage();
    gpt.on('pageerror', (e) => errors.push('chatgpt: ' + e.message));
    await gpt.goto('https://chatgpt.com/c/xyz');
    await gpt.waitForSelector('[data-markdown-copy="exclude"] .cx-code', { timeout: 10000 });
    assert.equal(await gpt.$eval('[data-markdown-copy="exclude"] .flex', (r) => r.firstElementChild.textContent.trim()), 'Publish');
    await gpt.screenshot({ path: `${SHOTS}/2-chatgpt-pill.png` });
    const posts = sitePosts().length;
    await gpt.click('.cx-code');
    t = await toast(gpt, 'Published');
    assert.equal(sitePosts().length, posts + 1);
    const gptBody = JSON.parse(sitePosts().at(-1).body);
    assert.equal(gptBody.name, 'Coffee page');
    assert.equal(gptBody.files[0].content, PAGE_HTML);
    assert(await gpt.$('[data-code-block-preview-pane="html"]'), 'flipped back to Preview');
    ok('ChatGPT: Publish pill first in the code block toolbar; from Preview it reads the code, publishes it, flips back');

    /* ---------- full preview page + PDF layout ---------- */
    await gpt.close();
    await page.bringToFront();
    /* Menu "Save as PDF": a real PDF file straight from pdfmake, no print window. */
    await openMenu(page);

    const pdfDl = page.waitForEvent('download', { timeout: 30000 });
    await page.click('.cx-item[data-id="pdf"]');
    const pdfFile = await (await pdfDl).path();
    assert.equal(fs.readFileSync(pdfFile).subarray(0, 5).toString(), '%PDF-');
    const pdfText = execFileSync('pdftotext', ['-layout', pdfFile, '-']).toString();
    assert(/Coffee page/.test(pdfText) && /Make me a landing page/.test(pdfText) && /Exported with ChatSave/.test(pdfText) && /1 ?\/ ?1/.test(pdfText), pdfText);
    assert((await (await pdfDl).suggestedFilename()).endsWith('.pdf'));
    // Icons: the site's favicon (an image) beside Claude's reply; the person icon is vector art, not an image.
    const imgs = execFileSync('pdfimages', ['-list', pdfFile]).toString().trim().split('\n').slice(2).filter((l) => /^\s*\d+\s+\d+\s+image\b/.test(l)); // an smask is the same icon's transparency
    assert.equal(imgs.length, 2, 'favicon + your screenshot: ' + imgs.join(' | '));
    assert(imgs.some((l) => /\b300\s+200\b/.test(l)), 'screenshot embedded at full size (the /preview, not the tile)');
    await toast(page, 'Saved as PDF');
    ok('Menu "Save as PDF" downloads a real PDF (pdfmake): title, messages, "Exported with ChatSave", page numbers, the site\'s own favicon beside the AI, your pasted screenshot');

    /* "Export whole chat" in the reply's menu: the preview then holds every turn, and the choice is remembered. */
    await openMenu(page);
    assert.equal(await page.textContent('.cx-menu-head'), 'Export this reply · Claude');
    await page.check('[data-opt="wholeChat"]');
    assert.equal(await page.textContent('.cx-menu-head'), 'Export whole chat · Claude');
    const wholeP = ctx.waitForEvent('page', { predicate: (p) => p.url().includes('/src/print/print.html'), timeout: 15000 });
    await page.click('.cx-preview');
    const whole = await wholeP;
    await whole.waitForFunction(() => document.getElementById('count')?.textContent === '4 messages', null, { timeout: 15000 });
    await whole.close();
    await openMenu(page);
    assert(await page.isChecked('[data-opt="wholeChat"]'), 'remembered');
    await page.uncheck('[data-opt="wholeChat"]');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.cx-menu'));
    await openMenu(page);
    assert(!(await page.isChecked('[data-opt="wholeChat"]')), 'untick remembered too');
    await page.keyboard.press('Escape');
    ok('Reply menu "Export whole chat": all 4 messages, not just this reply; the tick is remembered');

    /* A long Claude chat whose page holds only the last exchange: whole-chat export reads claude.ai's API. */
    {
      const p2 = await ctx.newPage();
      p2.on('pageerror', (e) => errors.push('api chat: ' + e.message));
      await p2.goto(`https://claude.ai/chat/${API_CHAT_ID}`);
      await p2.waitForSelector('.cx-btn[data-cx-scope="message"]', { timeout: 10000 });
      await openMenu(p2);
      await p2.check('[data-opt="wholeChat"]');
      const apiP = ctx.waitForEvent('page', { predicate: (p) => p.url().includes('/src/print/print.html'), timeout: 15000 });
      await p2.click('.cx-preview');
      const ap = await apiP;
      await ap.waitForFunction(() => document.getElementById('count')?.textContent === '4 messages', null, { timeout: 15000 });
      const af = ap.frames().find((fr) => fr !== ap.mainFrame());
      await af.waitForSelector('.turn');
      assert.equal(await af.textContent('h1.title'), 'API chat title');
      const meta = await af.textContent('.meta');
      assert(meta.includes('claude-opus-5-5'), 'model in the header: ' + meta);
      assert.deepEqual(await af.$$eval('.turn', (x) => x.map((t) => t.className.replace('turn ', ''))), ['user', 'assistant', 'user', 'assistant']);
      assert.match(await af.textContent('.turn.user .role .time'), /18 Dec 2026/);
      const body = await af.textContent('main');
      for (const t of ['First question', 'second line', 'Plan', 'const x = 1;', 'Done with bold and code.', 'Last answer.']) assert(body.includes(t), 'has ' + t);
      for (const t of ['Abandoned branch', 'TOOL OUTPUT']) assert(!body.includes(t), 'leaves out ' + t);
      assert.equal(await af.$$eval('table td', (x) => x.map((c) => c.textContent).join('|')), '1|yes');
      assert.deepEqual(await af.$$eval('.turn.user .content img', (x) => x.map((i) => [i.alt, i.src.slice(0, 23)])), [['pasted.png', 'data:image/jpeg;base64,']]);
      await ap.close();
      await openMenu(p2);
      await p2.uncheck('[data-opt="wholeChat"]');
      await p2.close();
      ok('Long Claude chat (page shows only the last exchange): whole-chat export reads claude.ai\'s API: all 4 messages on the current branch, title, model, times, table, code, your image; tool output and the abandoned branch left out');
    }

    /* Menu "Open full preview": its own button below the items. */
    await openMenu(page);
    assert.deepEqual(await page.$$eval('.cx-menu > *', (els) => els.slice(-3).map((e) => e.className)), ['cx-item', 'cx-preview', 'cx-menu-foot']);
    await page.screenshot({ path: `${SHOTS}/6-menu-preview-btn.png` });
    const pvP = ctx.waitForEvent('page', { predicate: (p) => p.url().includes('/src/print/print.html'), timeout: 15000 });
    await page.click('.cx-preview');
    const pv = await pvP;
    pv.on('pageerror', (e) => errors.push('preview: ' + e.message));
    await pv.waitForFunction(() => document.getElementById('f').contentDocument?.querySelector('.turn'));
    const frame = () => pv.frames().find((fr) => fr !== pv.mainFrame());
    assert.equal(await frame().$eval('h1.title', (e) => e.textContent), 'Coffee page');
    assert.equal(await frame().$$eval('.turn', (x) => x.map((e) => e.className)).then((c) => c.join(',')), 'turn user,turn assistant');
    assert.equal(await pv.textContent('#count'), '2 messages');
    assert.match(await frame().$eval('.turn.assistant .avatar img', (e) => e.src), /^data:image\/png;base64,/);
    assert.equal(await frame().$$eval('.turn.user .avatar svg', (x) => x.length), 1);
    assert.deepEqual(await frame().$$eval('.turn.user .content img', (x) => x.map((i) => [i.alt, i.src.slice(0, 23)])), [['shot.png', 'data:image/jpeg;base64,']]);
    assert.equal((await frame().textContent('.turn.assistant .content')).split('written once').length - 1, 1, 'curly-quote sentence not repeated');
    await pv.setViewportSize({ width: 1280, height: 900 });
    await pv.screenshot({ path: `${SHOTS}/5-preview.png` });
    await pv.uncheck('#inc-user');
    await pv.waitForFunction(() => !document.getElementById('f').contentDocument.querySelector('.turn.user'));
    await pv.click('#inc-ai'); // the last side on can't be switched off
    assert(await pv.isChecked('#inc-ai'), 'one side of the chat always stays on');
    await pv.uncheck('#inc-meta');
    await pv.waitForFunction(() => !document.getElementById('f').contentDocument.querySelector('h1.title'));
    const dl = pv.waitForEvent('download');
    await pv.click('[data-f="md"]');
    const md = fs.readFileSync(await (await dl).path(), 'utf8');
    assert(md.includes('## Claude') && !md.includes('## You') && !md.includes('Exported from'), md.slice(0, 200));
    const pvPdf = pv.waitForEvent('download', { timeout: 30000 });
    await pv.click('[data-f="pdf"]');
    const pvPdfText = execFileSync('pdftotext', [await (await pvPdf).path(), '-']).toString();
    assert(/Claude/.test(pvPdfText) && !/Make me a landing page/.test(pvPdfText), 'preview PDF follows the switches');
    /* Fonts: emoji are dropped and still make a PDF; Japanese has no glyphs in the bundled fonts, so null = print window. */
    const kinds = await pv.evaluate(async () => {
      const mk = (v) => ({ title: 'T', source: 'claude', exportedAt: new Date().toISOString(), messages: [{ id: 'a', role: 'assistant', blocks: [{ type: 'paragraph', inlines: [{ v }] }] }] });
      const a = await CX.exportPdf(mk('Done ✅ 🎉 café – “quotes” → arrows'), {});
      const b = await CX.exportPdf(mk('こんにちは'), {});
      return [a && a.type, b];
    });
    assert.deepEqual(kinds, ['application/pdf', null]);
    ok('Full preview: site favicon on the AI, person icon on you; your pasted screenshot embedded; claude.ai curly-quote text not repeated; menu button opens it, Include switches re-render it, Markdown and PDF downloads follow them; emoji dropped, Japanese goes to the print window');

    /* Real PDF with Chrome's own header/footer turned on: ours replace them; long code starts on page 1. */
    const longConv = { title: 'Write HTML Heading', source: 'chatgpt', sourceName: 'ChatGPT', url: 'https://chatgpt.com/c/abc', exportedAt: new Date().toISOString(), messages: [
      { id: 'u1', role: 'user', blocks: [{ type: 'paragraph', inlines: [{ v: 'write html code for a simple website' }] }] },
      { id: 'a1', role: 'assistant', blocks: [{ type: 'paragraph', inlines: [{ v: 'Here is a simple page.' }] },
        { type: 'code', lang: 'html', code: Array.from({ length: 140 }, (_, i) => `<p>line ${String(i + 1).padStart(3, '0')}</p>`).join('\n') }] }] };
    const pdfHtml = await pv.evaluate((c) => CX.exportHtml(c, { theme: 'light', chrome: false }), longConv);
    const pp = await ctx.newPage();
    await pp.setContent(pdfHtml);
    const pdfPath = path.join(SHOTS, 'sample.pdf');
    await pp.pdf({ path: pdfPath, format: 'A4', displayHeaderFooter: true, preferCSSPageSize: true });
    await pp.close();
    const page1 = execFileSync('pdftotext', ['-f', '1', '-l', '1', '-layout', pdfPath, '-']).toString();
    const all = execFileSync('pdftotext', [pdfPath, '-']).toString();
    assert(page1.includes('line 001'), 'long code starts on page 1');
    assert(/Exported with ChatSave/.test(page1) && /\b1 ?\/ ?\d/.test(page1), page1.slice(-300));
    assert(!/about:blank|chrome-extension:|\d+\/\d+\/\d+, \d+:\d+/.test(all), 'no browser header/footer (URL, date)');
    ok('PDF: our footer and page numbers replace Chrome\'s header/footer; long code starts on page 1');

    assert.deepEqual(errors, []);
    ok('no page errors');

    /* ---------- other languages: Chrome picks _locales/<lang> from the browser language ---------- */
    for (const [lang, tab, h1, dir] of [['ja', 'エクスポート', 'ChatSaveをインストールしていただきありがとうございます', 'ltr'], ['ar', 'تصدير', 'شكرًا لتثبيت ChatSave', 'rtl'], ['de', 'Exportieren', 'Danke, dass du ChatSave installiert hast', 'ltr']]) {
      const lctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'cs-lang-')), {
        executablePath: process.env.CHROME_PATH, headless: true, locale: lang,
        args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--no-sandbox', `--lang=${lang}`]
      });
      try {
      let [lsw] = lctx.serviceWorkers(); if (!lsw) lsw = await lctx.waitForEvent('serviceworker', { timeout: 15000 });
      const id = new URL(lsw.url()).host;
      const lp = await lctx.newPage();
      await lp.goto(`chrome-extension://${id}/src/popup/popup.html`);
      await lp.waitForSelector('.tabs button');
      assert.equal(await lp.textContent('.tabs [data-tab="export"]'), tab, lang);
      assert.equal(await lp.evaluate(() => document.documentElement.dir), dir);
      if (lang === 'ar') await lp.screenshot({ path: `${SHOTS}/4-popup-ar.png` });
      await lp.goto(`chrome-extension://${id}/src/welcome/welcome.html`);
      assert.equal(await lp.textContent('h1'), h1, lang);
      assert(!(await lp.content()).includes('>g_'), 'no untranslated keys');
      } finally { await lctx.close(); }
    }
    ok('Popup and guide page come up in Japanese, Arabic (right-to-left) and German');
    console.log('\nAll passed.');
  } catch (e) {
    console.error(e, errors); process.exitCode = 1;
  } finally {
    await ctx.close(); mock.stop();
  }
})();
