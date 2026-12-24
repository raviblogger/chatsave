/* ChatGPT export regression: node chatgpt.test.cjs <extension dir>. Fake page mirrors chatgpt.com's Dec 2026 markup and unloads off-screen turns. */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), assert = require('assert');
const ext = path.resolve(process.argv[2]), out = process.argv[3];
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 700 } });
  await p.route('**/*', (r) => { const u = new URL(r.request().url());
    if (u.pathname.startsWith('/ext/')) return r.fulfill({ path: path.join(ext, u.pathname.slice(5)), contentType: 'text/javascript' });
    return r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Write HTML Heading</title><style>*{border:0;margin:0}input[type=checkbox]{appearance:none;width:0;height:0;display:block}</style><body><main><div id=sc style="height:700px;overflow-y:auto"><div id=in style="position:relative"></div></div></main>' }); });
  await p.goto('https://chatgpt.com/c/test');
  await p.evaluate(() => {
    const store = {}; const ev = { addListener() {} };
    window.chrome = { i18n: { getMessage: (k) => k }, runtime: { getURL: (x) => '/ext/' + x, sendMessage: async () => null, onMessage: ev }, storage: { sync: { get: async (d) => d, set: async (v) => Object.assign(store, v) }, onChanged: ev } };
    const H = 600, N = 5, sc = document.getElementById('sc'), inn = document.getElementById('in'); inn.style.height = H * N + 'px';
    const esc = (s) => s.replace(/</g, '&lt;');
    const code = (c, prev) => `<div data-markdown-copy="code-block" data-language="html" data-c="${esc(c).replace(/"/g, '&quot;')}"><div data-markdown-copy="exclude"><div class="truncate">HTML</div><div class="flex items-center gap-px"><button aria-label="Code">c</button><button aria-label="Preview">p</button><button aria-label="Copy">x</button></div></div><div class="body">${prev ? '<div data-code-block-preview-pane="html"></div>' : `<pre><code>${esc(c)}</code></pre>`}</div></div>`;
    document.addEventListener('click', (e) => { const bt = e.target.closest('[data-language] button'); if (!bt) return; const bl = bt.closest('[data-language]'), l = bt.getAttribute('aria-label');
      if (l === 'Code') setTimeout(() => { bl.querySelector('.body').innerHTML = `<pre><code>${esc(bl.dataset.c)}</code></pre>`; }, 50); if (l === 'Preview') bl.querySelector('.body').innerHTML = '<div data-code-block-preview-pane="html"></div>'; });
    const turn = (i) => `<div data-turn-key="t${i}" style="position:absolute;top:${i * H}px;height:${H}px;width:100%"><div data-content-search-turn-key="t${i}">${i % 2 ? '' : `<div data-markdown-copy="exclude"><time datetime="2026-12-14T11:29:35Z"><span>Mon, Dec 14</span> at 4:59 PM</time></div>`}
      <h4 class="sr-only" data-conversation-role="user"><span>You said:</span></h4><div class="items-end"><div data-content-search-unit-key="t${i}:0:user"><div class="items-end"><div class="bg-user-message" data-user-message-bubble><div class="whitespace-pre-wrap">prompt ${i}</div></div><div data-markdown-copy="exclude"><div class="turn-action-controls"><button aria-label="Copy message">c</button></div></div></div></div></div>
      <div><div data-content-search-unit-key="t${i}:1:assistant"><h4 class="sr-only" data-conversation-role="assistant"><span>ChatGPT said:</span></h4><div data-response-body><div data-markdown-copy="contents"><p>Reply ${i} with <strong>bold</strong></p>${code(`\n<!DOCTYPE html>\n<h1>Hello ${i}</h1>\n`, i === 1)}<ol><li>Open it</li></ol></div></div></div><div data-markdown-copy="exclude"><div class="turn-action-controls"><button aria-label="Copy">c</button><button aria-label="Share">s</button></div></div></div></div></div>`;
    const draw = () => { for (let i = 0; i < N; i++) { const on = (i + 1) * H > sc.scrollTop - 300 && i * H < sc.scrollTop + 1000, el = inn.querySelector(`[data-turn-key=t${i}]`); if (on && !el) { const next = [...inn.children].find((x) => +x.dataset.turnKey.slice(1) > i); const t = document.createElement('template'); t.innerHTML = turn(i); inn.insertBefore(t.content, next || null); } if (!on && el) el.remove(); } };
    sc.addEventListener('scroll', draw); sc.scrollTop = 1e6; draw();
  });
  const mf = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json')));
  await p.addStyleTag({ path: path.join(ext, 'src/content/content.css') });
  for (const s of mf.content_scripts[0].js) await p.addScriptTag({ path: path.join(ext, s) });
  await p.waitForTimeout(300);
  const r = await p.evaluate(async () => {
    const sc = document.getElementById('sc'), before = sc.scrollTop, mounted = document.querySelectorAll('[data-turn-key]').length;
    const c = await CX.parser.full();
    const fr = new FileReader(), blob = await CX.exportPdf(c, {}); await new Promise((k) => { fr.onload = k; fr.readAsDataURL(blob); });
    return { c, mounted, moved: sc.scrollTop - before, pdf: fr.result.split(',')[1], md: CX.exportMarkdown(c, {}), pills: document.querySelectorAll('.turn-action-controls .cx-pub').length };
  });
  if (out) fs.writeFileSync(out, Buffer.from(r.pdf, 'base64'));
  console.log('mounted turns:', r.mounted, '| exported:', r.c.messages.map((m) => m.role[0] + ':' + m.blocks.map((x) => x.type === 'code' ? `code(${x.lang})` : CX_plain(x)).join('|')).join('  '));
  assert.equal(r.c.messages.length, 10); r.c.messages.forEach((m, i) => assert.equal(m.role, i % 2 ? 'assistant' : 'user'));
  for (let i = 0; i < 5; i++) { const [u, a] = r.c.messages.slice(i * 2); assert.deepEqual(u.blocks, [{ type: 'paragraph', inlines: [{ t: 'text', v: `prompt ${i}` }] }]); assert.deepEqual(a.blocks.map((x) => x.type), ['paragraph', 'code', 'list']); assert.deepEqual([a.blocks[1].lang, a.blocks[1].code], ['html', `<!DOCTYPE html>\n<h1>Hello ${i}</h1>`]); }
  assert.equal(r.c.messages[0].time, '2026-12-14T11:29:35Z'); assert(Math.abs(r.moved) < 2); assert.equal(r.pills, 0);
  // single reply, and the menu's checkboxes
  const btn = p.locator('[data-turn-key=t4] .cx-btn[data-cx-scope]').last();
  await btn.click(); await p.waitForSelector('.cx-menu');
  const boxes = await p.$$eval('.cx-menu input[type=checkbox]', (x) => x.map((e) => [e.offsetWidth, getComputedStyle(e).appearance].join()));
  assert.deepEqual(boxes, ['34,none']); // drawn switch: visible despite ChatGPT's reset
  const one = await p.evaluate(() => CX.parser.single(document.querySelector('[data-content-search-unit-key="t4:1:assistant"]')).messages.map((m) => m.role));
  assert.deepEqual(one, ['user', 'assistant']);
  console.log('ok'); await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
function CX_plain(x) { return (x.inlines || x.items?.[0].inlines || []).map((i) => i.v).join(''); }
