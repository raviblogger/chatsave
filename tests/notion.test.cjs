/* Notion page choice in the popup: node notion.test.cjs <extension dir> [screenshot]. Real extension, fake Notion API. */
const { chromium } = require('playwright'), path = require('path'), assert = require('assert'); const ext = path.resolve(process.argv[2]);
const pg = (id, title, public_url = null) => ({ id, url: 'https://notion.so/' + id, public_url, properties: { title: { type: 'title', title: [{ plain_text: title }] } } });
(async () => {
  const c = await chromium.launchPersistentContext('/tmp/prof' + Date.now(), { executablePath: '/usr/bin/google-chrome', headless: false, args: ['--headless=new', '--no-sandbox', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--disable-features=DisableLoadExtensionCommandLineSwitch'], ignoreDefaultArgs: ['--disable-extensions'] });
  let bad = 0; const sw = c.serviceWorkers()[0] || await c.waitForEvent('serviceworker', { timeout: 15000 }), id = new URL(sw.url()).host;
  const step = async (name, pages, want, pick) => { try {
    await sw.evaluate(async (pages) => { await chrome.storage.local.clear(); self.fetch = async (u, o) => { u = String(u); const j = (x) => new Response(JSON.stringify(x)); if (u.endsWith('/users/me')) return j({ name: 'chatsave' }); if (u.endsWith('/search')) return j({ results: pages }); if (u.endsWith('/pages')) { self.under = JSON.parse(o.body).parent.page_id; return j({ id: 'n', url: 'https://notion.so/n' }); } return j({}); }; self.under = null; }, pages);
    const p = await c.newPage(); await p.setViewportSize({ width: 340, height: 560 }); await p.goto(`chrome-extension://${id}/src/popup/popup.html`); await p.click('[data-tab="connect"]');
    if (process.argv[3] && pick) await p.screenshot({ path: process.argv[3] });
    await p.fill('#notionToken', 'ntn_test'); await p.click('#notionConnect'); await p.locator('#notionOn').waitFor(); await p.waitForTimeout(400);
    if (pick) { assert.equal(await p.locator('#notionParent').inputValue(), '', 'nothing chosen yet'); await p.selectOption('#notionParent', pick); await p.waitForTimeout(200); }
    assert.equal(await p.locator('#notionParent').inputValue(), want);
    await p.reload(); await p.click('[data-tab="connect"]'); await p.waitForTimeout(400); assert.equal(await p.locator('#notionParent').inputValue(), want, 'kept');
    const r = await p.evaluate(() => chrome.runtime.sendMessage({ type: 'notion.export', conv: { title: 'T', source: 'claude', sourceName: 'Claude', exportedAt: Date.now(), messages: [{ role: 'assistant', blocks: [{ type: 'paragraph', inlines: [{ t: 'text', v: 'hi' }] }] }] } }));
    assert.equal(!!r.ok, !!want, r.error); assert.equal(await sw.evaluate(() => self.under), want || null); await p.close(); console.log(name, 'ok');
  } catch (e) { bad = 1; console.log(name, 'FAIL', e.message.split('\n').slice(0, 3).join(' / ')); } };
  await step('one private page is chosen for you', [pg('a', 'AI chats')], 'a');
  await step('one public page is not', [pg('a', 'ai chat', 'https://x.notion.site/a')], '');
  await step('two pages: you choose', [pg('a', 'A'), pg('b', 'B')], 'b', 'b');
  await c.close(); process.exit(bad);
})();
