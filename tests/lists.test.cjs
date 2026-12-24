/* Mixed nested lists keep their numbers and bullets in every format: node lists.test.cjs <extension dir> [out dir] */
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), assert = require('assert'), { execFileSync: run } = require('child_process');
const ext = path.resolve(process.argv[2]), out = process.argv[3] || '/tmp';
const LIST = '<ol><li>one<ul><li>dot a</li><li>dot b<ol><li>deep one</li><li>deep two</li></ol></li></ul></li><li>two<ul><li>dot c</li></ul></li><li>three<ol><li>sub one</li></ol></li></ol><ul><li>plain<ol start="9"><li>nine</li><li>ten</li></ol></li></ul>';
const WANT = ['1. one', '• dot a', '• dot b', '1. deep one', '2. deep two', '2. two', '• dot c', '3. three', '1. sub one', '• plain', '9. nine', '10. ten'];
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), p = await b.newPage();
  await p.route('**/*', (r) => { const u = new URL(r.request().url()); return u.pathname.startsWith('/ext/') ? r.fulfill({ path: path.join(ext, u.pathname.slice(5)), contentType: 'text/javascript' })
    : r.fulfill({ contentType: 'text/html', body: `<!doctype html><title>Lists</title><main><div class="qwen-chat-message-user"><div class="chat-user-message"><p>q</p></div></div><div class="qwen-chat-message-assistant"><div class="response-message-content phase-answer">${LIST}</div></div></main>` }); });
  await p.goto('https://chat.qwen.ai/c/t');
  await p.evaluate(() => { const ev = { addListener() {} }; window.chrome = { i18n: { getMessage: (k) => k, getUILanguage: () => 'en' }, runtime: { getURL: (x) => '/ext/' + x, onMessage: ev, sendMessage: async () => null }, storage: { sync: { get: async (d) => d }, onChanged: ev } }; });
  for (const s of JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'))).content_scripts[0].js) await p.addScriptTag({ path: path.join(ext, s) });
  const r = await p.evaluate(async () => { const c = CX.parser.conversation(), b64 = (bl) => new Promise((k) => { const f = new FileReader(); f.onload = () => k(f.result.split(',')[1]); f.readAsDataURL(new Blob([bl])); });
    return { c, md: CX.exportMarkdown(c, {}), txt: CX.exportText(c, {}), html: CX.exportHtml(c, {}), pdf: await b64(await CX.exportPdf(c, {})), docx: await b64(await CX.exportDocx(c, {})) }; });
  const pick = (s) => s.split('\n').map((l) => l.replace(/^[\s>]*/, '').replace(/^[-▪◦o·ο?]\s+/, '• ').replace(/\s+/g, ' ').trim()).filter((l) => WANT.some((w) => w.replace(/^\S+ /, '') === l.replace(/^\S+ /, '')));
  let bad = 0; const check = (name, got) => { try { assert.deepEqual(got, WANT); console.log(name, 'ok'); } catch { bad = 1; console.log(name, 'FAIL', JSON.stringify(got)); } };
  fs.writeFileSync(`${out}/lists.pdf`, Buffer.from(r.pdf, 'base64')); fs.writeFileSync(`${out}/lists.docx`, Buffer.from(r.docx, 'base64')); fs.writeFileSync(`${out}/lists.html`, r.html);
  check('text', pick(r.txt)); check('pdf', pick(run('pdftotext', ['-layout', `${out}/lists.pdf`, '-']).toString()));
  run('soffice', ['--headless', '--convert-to', 'txt:Text', '--outdir', out, `${out}/lists.docx`], { stdio: 'ignore' }); check('word', pick(fs.readFileSync(`${out}/lists.txt`, 'utf8').replace(/^\uFEFF/, '')));
  // Markdown and HTML: read back by a real parser / the browser, so nesting and numbers are what a reader sees
  await p.addScriptTag({ path: path.join(ext, 'lib/marked.umd.js') });
  const read = (html) => p.evaluate((h) => { const d = document.createElement('div'); d.innerHTML = h; document.body.append(d); const o = []; for (const li of d.querySelectorAll('li')) { const own = li.cloneNode(true); own.querySelectorAll('ul,ol').forEach((x) => x.remove()); const l = li.parentElement, bullet = li.style.listStyleType ? li.style.listStyleType === 'disc' : l.tagName === 'UL', n = li.getAttribute('value') || (l.start || 1) + [...l.children].indexOf(li); o.push(`${bullet ? '•' : n + '.'} ${own.textContent.trim()}`); } d.remove(); return o; }, html);
  check('markdown', await read(await p.evaluate((m) => marked.parse(m), r.md))); check('html', pick((await read(r.html.replace(/^[\s\S]*<body[^>]*>/, ''))).join('\n')));
  // Notion: numbers restart unless bullets are children of the numbered item
  let sent; const src = fs.readFileSync(path.join(ext, 'src/bg/notion.js'), 'utf8').replace(/^export /gm, ''); const blk = new Function(`${src}; return block;`)();
  const list = r.c.messages[1].blocks[0]; const o = []; let n = 0; const walk = (bs, top) => { let k = 0; for (const x of bs) { const num = x.type.startsWith('n'); k = num ? k + 1 : 0; if (top) o.push(`${num ? k + '.' : '•'} ${x[x.type].rich_text[0].text.content}`); if (x[x.type].children) walk(x[x.type].children); } }; walk(blk(list), true);
  try { assert.deepEqual(o, ['1. one', '2. two', '3. three']); console.log('notion ok'); } catch { bad = 1; console.log('notion FAIL', o); }
  await b.close(); process.exit(bad);
})().catch((e) => { console.log('ERR FAIL', e.message.split('\n')[0]); process.exit(1); });
