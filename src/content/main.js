/* ChatSave — content script entry (any supported chat site). */
(function (g) {
  const CX = (g.CX = g.CX || {});
  const S = CX.selectors, SEL = S.current();
  if (!SEL) return;

  const settings = { includePrompts: true, theme: 'light', filenamePattern: '{title} - {date}', author: '', hiddenItems: [] };
  chrome.storage.sync.get(settings).then((v) => Object.assign(settings, v));
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'sync') for (const k in ch) if (k in settings) settings[k] = ch[k].newValue; });

  /* ---------- injection ---------- */
  function injectMessageButtons() {
    for (const copyBtn of S.qa(SEL.actionCopyButton)) {
      if (copyBtn.dataset.cxDone || copyBtn.closest('pre, .cx-btn, [class*="code-block" i], [class*="codeblock" i]')) continue; // code-block Copy, not the reply's
      copyBtn.dataset.cxDone = '1';
      /* Some sites wrap the Copy button in single-child wrappers (Gemini's
         <copy-button>); insert beside the outermost one so we land in the row. */
      let sib = copyBtn;
      while (sib.parentElement && sib.parentElement.childElementCount === 1 && sib.parentElement !== document.body) sib = sib.parentElement;
      const row = sib.parentElement;
      if (!row || row.querySelector(':scope > .cx-btn')) continue;
      const btn = CX.ui.iconButton('Export this reply', 'message');
      btn.addEventListener('click', (e) => { e.stopPropagation(); openFor(btn, 'message'); });
      row.insertBefore(btn, sib);
    }
  }
  /* Indigo "Publish" pill (code blocks and artifact panels). getCode() returns the HTML to publish. */
  const isPage = (t) => /<!doctype html|<html[\s>]|<body[\s>]|<head[\s>]/i.test(t || '');
  function pubPill(getCode) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'cx-btn cx-pub'; btn.title = 'Publish this code as a live site on Fylo.Host';
    btn.innerHTML = `${CX.ui.ICON.publish}<span>Publish</span>`;
    btn.addEventListener('click', async (e) => {
      e.preventDefault(); e.stopPropagation();
      if (btn.disabled) return;
      btn.disabled = true; btn.lastChild.textContent = 'Publishing…';
      try {
        const code = await getCode();
        if (!isPage(code)) return CX.ui.toast('This code isn\'t an HTML web page, so there\'s nothing to publish.', 'error');
        const title = (code.match(/<title[^>]*>([^<]*)/i) || [])[1]?.trim() || document.title;
        await publish({ url: location.href, title }, { kind: 'code', files: [{ path: 'index.html', content: code }] });
      } catch (err) { CX.ui.toast(err.message || 'Publish failed', 'error'); }
      finally { btn.disabled = false; btn.lastChild.textContent = 'Publish'; }
    });
    return btn;
  }

  /* Artifact / canvas panels (Claude artifacts, ChatGPT canvas) keep their code
     outside the reply, behind a header "Copy" button. Like Tiiny Host: add a
     button beside it, click Copy, read the clipboard, publish if it's HTML. */
  function injectPanelButtons() {
    for (const copyBtn of document.querySelectorAll('button')) {
      if (copyBtn.dataset.cxPanel) continue;
      const isCopy = copyBtn.textContent.trim() === 'Copy' || copyBtn.getAttribute('aria-label') === 'Copy';
      if (!isCopy || copyBtn.closest('pre, .cx-btn') || copyBtn.closest(SEL.assistantMessage.join(','))) continue;
      copyBtn.dataset.cxPanel = '1';
      copyBtn.after(pubPill(async () => {
        copyBtn.click(); // the site's own Copy; its "Copied" badge is expected
        await new Promise((r) => setTimeout(r, 400));
        try { return await navigator.clipboard.readText(); } catch (_) { return ''; }
      }));
    }
  }

  /* HTML code blocks in replies: a Publish pill in the block's own toolbar, placed
     the way Fylo Deployer does it. Where Fylo Deployer already shows its own, ours steps aside. */
  const GPT = { block: '[data-markdown-copy="code-block"]', toolbar: '[data-markdown-copy="exclude"] .flex.items-center.gap-px', preview: '[data-code-block-preview-pane="html"]' };
  const gptCode = (block) => block.querySelector('pre code')?.textContent || '';
  /* A ChatGPT HTML block may be showing its Preview tab (no code in the page): flip to Code, read, flip back. */
  async function gptRead(block) {
    if (!block.querySelector(GPT.preview)) return gptCode(block);
    block.querySelector('button[aria-label="Code"]')?.click();
    for (let i = 0; i < 40 && gptCode(block).trim().length < 10; i++) await new Promise((r) => setTimeout(r, 120));
    const text = gptCode(block);
    block.querySelector('button[aria-label="Preview"]')?.click();
    return text;
  }
  /* The row holding a code block's Copy button (Claude, Gemini and others). */
  function codeToolbar(pre) {
    if (location.hostname === 'gemini.google.com') {
      const deco = pre.closest('code-block, .code-block, [class*="code-block"]')?.querySelector('.code-block-decoration');
      const row = deco && (deco.querySelector('.buttons') || deco.querySelector('[class*="toolbar"], [class*="actions"]'));
      return row ? { row, before: null } : null;
    }
    const box = pre.closest('[data-testid="code-block"]') || pre.parentElement;
    const copy = box && [...box.querySelectorAll('button')].find((b) => !pre.contains(b) && !b.closest('.cx-btn, [data-fylo-deployer]') && /copy/i.test(`${b.getAttribute('aria-label') || ''} ${b.textContent || ''}`));
    if (!copy) return null;
    let branch = copy;
    for (let n = copy.parentElement, i = 0; n && n !== box.parentElement && i < 6; n = n.parentElement, i++) {
      const cs = getComputedStyle(n);
      if (cs.display.endsWith('flex') && !cs.flexDirection.startsWith('column')) return { row: n, before: branch };
      branch = n;
    }
    return null;
  }
  function placePill(scope, row, before, getCode) {
    const mine = scope.querySelector(':scope .cx-code');
    if (scope.querySelector('[data-fylo-deployer="code"]')) return mine?.remove();
    if (mine || !row) return;
    const pill = pubPill(getCode); pill.classList.add('cx-code');
    row.insertBefore(pill, before || row.firstChild);
  }
  function injectCodeButtons() {
    for (const block of document.querySelectorAll(GPT.block)) {
      if (block.closest('[data-is-streaming="true"]') || !(block.querySelector(GPT.preview) || isPage(gptCode(block)))) continue;
      placePill(block, block.querySelector(GPT.toolbar), null, () => gptRead(block));
    }
    for (const pre of document.querySelectorAll('pre')) {
      if (pre.closest(`${GPT.block}, [data-is-streaming="true"], .cx-menu`) || !isPage(pre.textContent)) continue;
      const tb = codeToolbar(pre);
      if (tb) placePill(tb.row, tb.row, tb.before, () => (pre.querySelector('code') || pre).textContent);
    }
  }
  let scheduled = false;
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; injectMessageButtons(); injectPanelButtons(); injectCodeButtons(); });
  });
  observer.observe(document.body, { childList: true, subtree: true });
  injectMessageButtons(); injectPanelButtons(); injectCodeButtons();

  /* ---------- menu + actions ---------- */
  function convFor(btn, scope) {
    if (scope === 'chat') return CX.parser.conversation();
    /* The button sits in the action row under the reply; find the reply element above it. */
    let node = btn.parentElement, msg = btn.closest(SEL.assistantMessage.join(','));
    for (let i = 0; i < 8 && node && !msg; i++, node = node.parentElement) {
      msg = S.q(SEL.assistantMessage, node);
      if (msg) break;
    }
    return msg ? CX.parser.single(msg) : CX.parser.conversation();
  }

  async function openFor(btn, scope) {
    const conv = convFor(btn, scope);
    const last = conv.messages[conv.messages.length - 1];
    const hasCode = !!(last && CX.model.firstHtmlCode(last));
    const update = (await chrome.runtime.sendMessage({ type: 'fylo.site', chat: conv.url }).catch(() => null))?.update || null;
    CX.ui.menu(btn, { scope, hasCode, update, hidden: settings.hiddenItems, site: SEL.name, includePrompts: settings.includePrompts }, async (id, o) => {
      let full = conv;
      if (scope === 'chat') { await CX.parser.loadAll(); full = CX.parser.conversation(); }
      run(id, full, { ...settings, ...o });
    });
  }

  async function run(id, conv, o) {
    if (!conv.messages.length) return CX.ui.toast('Nothing to export yet — the chat looks empty.', 'error');
    const name = (ext) => CX.filename(conv, ext, o.filenamePattern);
    try {
      switch (id) {
        case 'md': await CX.download(name('md'), CX.exportMarkdown(conv, o)); return CX.ui.toast('Saved as Markdown', 'success');
        case 'copy-md': await navigator.clipboard.writeText(CX.exportMarkdown(conv, o)); return CX.ui.toast('Markdown copied', 'success');
        case 'txt': await CX.download(name('txt'), CX.exportText(conv, o)); return CX.ui.toast('Saved as text', 'success');
        case 'json': await CX.download(name('json'), CX.exportJson(conv, o)); return CX.ui.toast('Saved as JSON', 'success');
        case 'docx': await CX.download(name('docx'), CX.exportDocx(conv, o)); return CX.ui.toast('Saved as Word', 'success');
        case 'notion': {
          CX.ui.toast('Sending to Notion…');
          const r = await chrome.runtime.sendMessage({ type: 'notion.export', conv, opts: { includePrompts: o.includePrompts } });
          if (!r?.ok) return CX.ui.toast(r?.error || 'Notion sync failed', 'error');
          return CX.ui.toast(`Saved to Notion (${r.blocks} blocks)`, 'success', { href: r.url, label: 'Open' });
        }
        case 'html': await CX.download(name('html'), CX.exportHtml(conv, { ...o, noindex: false })); return CX.ui.toast('Saved as web page', 'success');
        case 'pdf': {
          const html = CX.exportHtml(conv, { ...o, theme: 'light', chrome: false });
          const r = await chrome.runtime.sendMessage({ type: 'print', html, title: conv.title });
          if (!r?.ok) throw new Error(r?.error || 'Could not open print view');
          return CX.ui.toast('Choose "Save as PDF" in the print dialog');
        }
        case 'publish-page': return publish(conv, { kind: 'page', asNew: o.asNew, files: [{ path: 'index.html', content: CX.exportHtml(conv, { ...o, author: o.author, badge: null }) }] });
        case 'publish-code': {
          const last = conv.messages[conv.messages.length - 1];
          const code = CX.model.firstHtmlCode(last);
          return publish(conv, { kind: 'code', asNew: o.asNew, files: [{ path: 'index.html', content: code.code }] });
        }
      }
    } catch (e) {
      CX.ui.toast(e.message || 'Export failed', 'error');
    }
  }

  async function publish(conv, { kind, files, asNew }) {
    const status = await chrome.runtime.sendMessage({ type: 'fylo.status' });
    if (!status?.connected) {
      CX.ui.toast('Connect your Fylo account first (extension icon → Connect Fylo).', 'error');
      const r = await chrome.runtime.sendMessage({ type: 'fylo.connect' });
      if (!r?.ok) return;
      CX.ui.toast(`Connected as ${r.email || 'Fylo user'}`, 'success');
    }
    CX.ui.toast(kind === 'code' ? 'Publishing site…' : 'Publishing page…');
    const r = await chrome.runtime.sendMessage({ type: 'fylo.publish', chat: conv.url, kind, title: conv.title, files, asNew: !!asNew });
    if (!r?.ok) {
      if (r?.code === 'plan_limit') return CX.ui.toast(r.error || 'Your Fylo plan limit was reached.', 'error', { href: 'https://fylo.host/#pricing', label: 'See plans' });
      return CX.ui.toast(r?.error || 'Publish failed', 'error');
    }
    if (r.pending) return CX.ui.toast('Waiting for your approval · AI Safe Mode is on, so this change is not live yet. Approve it in your Fylo dashboard and it goes live at this URL.', 'info',
      [r.previewUrl && { href: r.previewUrl, label: 'Open preview' }, { href: 'https://fylo.host/dashboard/ai-safe-mode', label: 'Approve in Fylo' }].filter(Boolean));
    try { await navigator.clipboard.writeText(r.url); } catch (_) {}
    CX.ui.toast(`${r.updated ? 'Your site is updated · Same URL, new version' : 'Published'} · link copied`, 'success', { href: r.url, label: 'Open' });
  }

  /* Selector report for tuning a platform entry: match counts, and the ancestor
     chain of the first reply Copy button and of the first Markdown-looking block. */
  function diag() {
    const desc = (el) => el.tagName.toLowerCase() + [...el.attributes].filter((a) => /^(id|class|data-|aria-|role)/.test(a.name)).map((a) => ` ${a.name}="${a.value.slice(0, 60)}"`).join('');
    const chain = (el) => { const out = []; for (let n = el, i = 0; n && n !== document.body && i < 10; n = n.parentElement, i++) out.push('  '.repeat(i) + desc(n)); return out.join('\n'); };
    const lines = [`${SEL.name} ${location.pathname}`, ''];
    for (const k of ['userMessage', 'assistantMessage', 'actionCopyButton', 'contentRoot']) for (const sel of SEL[k]) { let n = -1; try { n = document.querySelectorAll(sel).length; } catch (_) {} lines.push(`${k}  ${sel}  → ${n}`); }
    lines.push('', 'generic: article=' + document.querySelectorAll('article').length + ' [data-turn]=' + document.querySelectorAll('[data-turn]').length + ' [data-message-author-role]=' + document.querySelectorAll('[data-message-author-role]').length + ' .markdown=' + document.querySelectorAll('.markdown').length + ' .prose=' + document.querySelectorAll('.prose').length);
    const cp = S.q(SEL.actionCopyButton); if (cp) lines.push('', 'ancestors of Copy button:', chain(cp));
    const md = document.querySelector('main .markdown, main .prose, main [class*="markdown"]'); if (md) lines.push('', 'ancestors of first markdown block:', chain(md));
    return lines.join('\n');
  }

  /* Popup asks the page to export the whole chat. */
  chrome.runtime.onMessage.addListener((msg, _s, reply) => {
    if (msg?.type === 'export') { CX.parser.loadAll().then(() => run(msg.id, CX.parser.conversation(), { ...settings, ...(msg.opts || {}) })).then(() => reply({ ok: true })); return true; }
    if (msg?.type === 'ping') { reply({ ok: true, messages: CX.parser.messageElements().length }); }
    if (msg?.type === 'diag') { reply({ ok: true, text: diag() }); }
  });
})(globalThis);
