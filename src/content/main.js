/* ChatSave — content script entry (any supported chat site). */
(function (g) {
  const CX = (g.CX = g.CX || {});
  const S = CX.selectors, SEL = S.current();
  if (!SEL) return;

  const settings = { includePrompts: true, theme: 'light', filenamePattern: '{title} - {date}', author: '', hiddenItems: [], wholeChat: false };
  chrome.storage.sync.get(settings).then((v) => Object.assign(settings, v));
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'sync') for (const k in ch) if (k in settings) settings[k] = ch[k].newValue; });

  /* ---------- injection ---------- */
  function injectMessageButtons() {
    for (const copyBtn of S.qa(SEL.actionCopyButton)) {
      if (copyBtn.dataset.cxDone || copyBtn.closest('pre, .cx-btn, [class*="code-block" i]:not([class*="code-block-aligner"]), [class*="codeblock" i]')) continue; // code-block Copy, not the reply's (AI Studio's "aligner" wraps whole messages)
      copyBtn.dataset.cxDone = '1';
      /* Some sites wrap the Copy button in single-child wrappers (Gemini's
         <copy-button>); insert beside the outermost one so we land in the row. */
      let sib = copyBtn;
      while (sib.parentElement && sib.parentElement.childElementCount === 1 && sib.parentElement !== document.body) sib = sib.parentElement;
      const row = sib.parentElement;
      if (!row || row.querySelector(':scope > .cx-btn')) continue;
      const btn = CX.ui.iconButton(CX.t('m_head_reply'), 'message');
      btn.addEventListener('click', (e) => { e.stopPropagation(); openFor(btn, 'message'); });
      row.insertBefore(btn, sib);
    }
  }
  /* Indigo "Publish" pill (code blocks and artifact panels). getCode() returns the HTML to publish, or a list of files. */
  const isPage = (t) => /<!doctype html|<html[\s>]|<body[\s>]|<head[\s>]/i.test(t || '');
  function pubPill(getCode) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'cx-btn cx-pub'; btn.title = CX.t('b_pub_title');
    btn.innerHTML = `${CX.ui.ICON.publish}<span>${CX.t('b_publish')}</span>`;
    btn.addEventListener('click', async (e) => {
      e.preventDefault(); e.stopPropagation();
      if (btn.disabled) return;
      const site = await chrome.runtime.sendMessage({ type: 'fylo.site', chat: location.href }).catch(() => null);
      const live = site?.update?.['publish-code'];
      const pick = live ? await CX.ui.updateOrNew(btn, live) : 'update';
      if (!pick || btn.disabled) return;
      btn.disabled = true; btn.lastChild.textContent = CX.t('b_publishing');
      try {
        const code = await getCode();
        const files = Array.isArray(code) ? code : [{ path: 'index.html', content: code }];
        const html = files.find((f) => f.path === 'index.html')?.content;
        if (!isPage(html)) return CX.ui.toast(CX.t('t_notpage'), 'error');
        const title = (html.match(/<title[^>]*>([^<]*)/i) || [])[1]?.trim() || document.title;
        await publish({ url: location.href, title }, { kind: 'code', files, asNew: pick === 'new' });
      } catch (err) { CX.ui.toast(err.message || CX.t('t_pubfail'), 'error'); }
      finally { btn.disabled = false; btn.lastChild.textContent = CX.t('b_publish'); }
    });
    return btn;
  }

  /* Artifact / canvas panels (Claude artifacts, ChatGPT canvas) keep their code
     outside the reply, behind a header "Copy" button. Like Tiiny Host: add a
     button beside it, click Copy, read the clipboard, publish if it's HTML. */
  function injectPanelButtons() {
    for (const copyBtn of document.querySelectorAll('button')) {
      if (copyBtn.dataset.cxPanel || copyBtn.dataset.cxDone) continue; // cxDone: a reply's own Copy
      const isCopy = copyBtn.textContent.trim() === 'Copy' || copyBtn.getAttribute('aria-label') === 'Copy';
      if (!isCopy || copyBtn.closest('pre, .cx-btn, .cx-menu') || copyBtn.closest([...SEL.assistantMessage, ...SEL.userMessage].join(','))) continue;
      copyBtn.dataset.cxPanel = '1';
      copyBtn.after(pubPill(async () => {
        copyBtn.click(); // the site's own Copy; its "Copied" badge is expected
        await new Promise((r) => setTimeout(r, 400));
        try { return await navigator.clipboard.readText(); } catch (_) { return ''; }
      }));
    }
  }

  /* Grok Build: beside Grok's own Publish button, above the app preview. */
  function injectGrokButton() {
    if (SEL.key !== 'grok') return;
    let el = document.querySelector('header [role="toolbar"][aria-label="Publish"]');
    while (el && el.parentElement?.childElementCount === 1) el = el.parentElement;
    if (el && !el.parentElement.querySelector(':scope > .cx-pub')) el.before(pubPill(CX.grokProject));
  }

  /* ChatGPT: in each HTML file card. Grok: after it. Gemini: in the Canvas bar, before Export. Perplexity and Kimi: in each HTML file card. Claude: in the artifact panel's bar and in each HTML file card. Copilot: after each "Download index.html" link. GitHub Copilot: in the file panel's toolbar while an HTML file is open. */
  function injectFileButtons() {
    if (SEL.key === 'chatgpt') for (const c of CX.gptCards()) {
      const row = c.nextElementSibling;
      if (row && !row.querySelector('.cx-pub')) { const p = pubPill(() => CX.gptFiles(c)); p.classList.add('cx-card'); row.insertBefore(p, row.lastElementChild); }
    }
    if (SEL.key === 'grok') for (const c of CX.grokCards()) if (!c.nextElementSibling?.matches('.cx-pub')) { const p = pubPill(() => CX.grokFiles(c)); p.classList.add('cx-card'); c.after(p); }
    if (SEL.key === 'gemini') for (const x of CX.geminiExports()) if (!x.previousElementSibling?.matches('.cx-pub')) x.before(pubPill(() => CX.geminiCode(x)));
    if (SEL.key === 'perplexity') for (const c of CX.pplxCards()) { const row = c.parentElement.lastElementChild; if (!row.querySelector('.cx-pub')) { const p = pubPill(() => CX.pplxFiles(c)); p.classList.add('cx-card'); row.prepend(p); } }
    if (SEL.key === 'kimi') for (const c of CX.kimiCards()) if (!c.querySelector('.cx-pub')) c.insertBefore(pubPill(() => CX.kimiFiles(c)), c.querySelector(':scope > button'));
    if (SEL.key === 'claude') for (const a of CX.claudeCards()) { const h = a.closest('[data-testid="file-card-block"]').querySelector('.cds-card-hover-actions'); if (h && !h.parentElement.querySelector('.cx-pub')) h.before(pubPill(() => CX.claudeCardFiles(a))); }
    if (SEL.key === 'claude') { const bar = CX.claudeBar(); if (bar && !bar.querySelector('.cx-pub')) bar.prepend(pubPill(CX.claudeFiles)); else if (!bar) document.querySelector('[data-drawer-tabs-slot] .cx-pub:not(:disabled)')?.remove(); }
    if (SEL.key === 'copilot') for (const a of CX.copilotLinks()) if (!a.nextElementSibling?.matches('.cx-pub')) a.after(pubPill(() => CX.copilotFiles(a)));
    if (SEL.key !== 'githubcopilot') return;
    const bar = CX.githubToolbar(), mine = bar?.querySelector('.cx-pub');
    if (mine && !mine.disabled && !CX.githubPageOpen()) mine.remove(); // the toolbar is reused for CSS and JS files
    else if (bar && !mine && CX.githubPageOpen()) bar.prepend(pubPill(CX.githubFiles));
  }

  /* ChatGPT, Grok, Perplexity, Kimi: in the bar of the file viewer, while it shows an HTML file. */
  CX.watchViewer(SEL.key);
  function injectViewerButton() {
    const v = CX.viewer(SEL.key), mine = document.querySelector('.cx-viewer');
    if (mine && (v?.bar.contains(mine) || (!v && mine.disabled))) return;
    mine?.remove();
    if (!v) return;
    const p = pubPill(() => CX.viewerFiles(SEL.key)); p.classList.add('cx-viewer');
    v.bar.insertBefore(p, v.before || v.bar.firstChild);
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
    const kimi = pre.closest('.segment-code')?.querySelector('.segment-code-header-content'); // its icons have no labels
    if (kimi) return { row: kimi, before: kimi.querySelector(':scope > .icon-button') };
    const qwen = pre.querySelector('.qwen-markdown-code-header-actions');
    if (qwen) return { row: qwen, before: qwen.firstChild };
    const box = pre.closest('[data-testid="code-block"], ms-code-block') || pre.parentElement;
    const copy = box && [...box.querySelectorAll('button, [role="button"]')].find((b) => !pre.contains(b) && !b.querySelector('button') && !b.closest('.cx-btn, [data-fylo-deployer]') && /copy/i.test(`${b.getAttribute('aria-label') || ''} ${b.textContent || ''}`));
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
    if (SEL.key === 'qwen') document.dispatchEvent(new Event('cx-code')); // qwen-page.js puts each block's whole text on data-cx-code
    for (const pre of document.querySelectorAll('pre, ms-code-block[data-test-language="html" i] .preview')) { // .preview: AI Studio's, in place of the code
      if (pre.closest(`${GPT.block}, [data-is-streaming="true"], .cx-menu`) || !(pre.matches('.preview') || isPage(pre.dataset.cxCode || pre.textContent))) continue;
      const tb = codeToolbar(pre);
      const ai = pre.closest('ms-code-block');
      const code = ai ? () => CX.parser.withCode(() => ai.querySelector('pre code')?.textContent || '') : () => { document.dispatchEvent(new Event('cx-code')); return pre.dataset.cxCode || (pre.querySelector('code') || pre).textContent; };
      if (tb) placePill(tb.row, tb.row, tb.before, code);
      else if (/copilot|notebooklm/.test(SEL.key) && !pre.previousElementSibling?.matches('.cx-code')) { const p = pubPill(code); p.classList.add('cx-code'); pre.before(p); } // no toolbar found: sit above the code
    }
  }
  let scheduled = false;
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; injectMessageButtons(); injectPanelButtons(); injectCodeButtons(); injectGrokButton(); injectFileButtons(); injectViewerButton(); });
  });
  observer.observe(document.body, { childList: true, subtree: true });
  injectMessageButtons(); injectPanelButtons(); injectCodeButtons(); injectGrokButton(); injectFileButtons(); injectViewerButton();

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
    const conv = await CX.parser.withCode(() => convFor(btn, scope));
    const last = conv.messages[conv.messages.length - 1];
    const hasCode = !!(last && CX.model.firstHtmlCode(last));
    const update = (await chrome.runtime.sendMessage({ type: 'fylo.site', chat: conv.url }).catch(() => null))?.update || null;
    CX.ui.menu(btn, { scope, hasCode, hidden: settings.hiddenItems, includePrompts: settings.includePrompts, wholeChat: settings.wholeChat }, async (id, o) => {
      const pick = update?.[id] ? await CX.ui.updateOrNew(btn, update[id]) : 'update';
      if (!pick) return;
      const whole = id !== 'publish-code' && (scope === 'chat' || o.wholeChat); // code is always this reply's
      run(id, () => (whole ? CX.parser.full() : conv), { ...settings, ...o, asNew: pick === 'new' });
    });
  }

  // Fetch an image and redraw it as a data URL (fixed size, or longest side ≤ max), so exports carry it with them.
  async function toDataUrl(href, { size, max, type = 'image/png', credentials = 'omit' }) {
    // Gemini's images can't be read directly; asked this way, Google answers with the next address as text, twice, then the image.
    const google = /^https:\/\/lh3\.googleusercontent\.com\/[\w-]*gg[\w-]*\//.test(href);
    let r = await fetch(google ? `${href.replace(/=[\w-]+$/, '')}=s1600?alr=yes` : href, { credentials });
    for (let i = 0; google && i < 3 && r.ok && r.headers.get('content-type')?.startsWith('text/plain'); i++) {
      const next = new URL(await r.text());
      if (next.protocol !== 'https:' || !/\.google(usercontent)?\.com$/.test(next.hostname)) throw new Error('image');
      r = await fetch(next, { credentials });
    }
    if (!r.ok) throw new Error(r.status);
    const bmp = await createImageBitmap(await r.blob());
    const k = max ? Math.min(1, max / Math.max(bmp.width, bmp.height)) : 0;
    const cv = new OffscreenCanvas(size || Math.round(bmp.width * k), size || Math.round(bmp.height * k));
    const g = cv.getContext('2d');
    if (type === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); } // JPEG has no transparency
    g.drawImage(bmp, 0, 0, cv.width, cv.height);
    if (size) { // a dark-mode favicon (GitHub's) is near-white and vanishes on a white page: put it on dark
      const px = g.getImageData(0, 0, size, size).data;
      let light = 0, solid = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 128) { solid++; if (Math.min(px[i], px[i + 1], px[i + 2]) > 200) light++; }
      if (light > solid * 0.6 && solid < size * size * 0.9) { g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#1F2328'; g.fillRect(0, 0, size, size); }
    }
    const blob = await cv.convertToBlob({ type, quality: 0.85 });
    return new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(blob); });
  }

  // Images in the chat link to the site (and need its login): embed them for the PDF and pages.
  async function embedImages(conv) {
    const ready = (b) => /^data:image\/(png|jpe?g);/i.test(b.src); // Copilot's are data:application/octet-stream, which the PDF can't draw
    await Promise.all(conv.messages.flatMap((m) => m.blocks).map(async (b) => {
      if (b.type !== 'image' || !b.src || ready(b)) return;
      for (const href of new Set([b.src.replace(/\/thumbnail(?=\?|$)/, '/preview'), b.src])) { // Claude's small tiles have a full-size /preview
        // Some hosts need your login, others (signed links, as on Perplexity) refuse requests that send it.
        for (const credentials of ['include', 'omit']) if (!ready(b)) {
          try { b.src = await toDataUrl(href, { max: 1600, type: 'image/jpeg', credentials }); } catch { /* keep the link */ }
        }
        if (ready(b)) break;
      }
    }));
  }

  // The site's own favicon as a 64px PNG data URL, so exports show the platform's icon beside its replies.
  let iconP;
  function siteIcon() {
    return (iconP ??= (async () => {
      const px = (l) => /\.svg(\?|$)/i.test(l.href) ? -1 : l.rel === 'apple-touch-icon' ? 180 : Math.max(0, ...(l.sizes?.value || '').split(/\s+/).map((s) => parseInt(s) || 16));
      const links = [...document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]')].sort((a, b) => px(b) - px(a));
      for (const href of [...links.map((l) => l.href), location.origin + '/favicon.ico']) {
        try {
          return await toDataUrl(href, { size: 64 });
        } catch { /* cross-origin without CORS, SVG, or not an image: try the next one */ }
      }
      return null;
    })());
  }

  /* Counts a finished export or publish; now and then the service worker says to ask for a rating. */
  async function askToRate() {
    try {
      const r = await chrome.runtime.sendMessage({ type: 'rate.saved' });
      if (!r?.ask) return;
      await new Promise((k) => setTimeout(k, 1500)); // let them see that it worked first
      CX.ui.toast(CX.t('r_ask', [String(r.n)]), 'info', [
        { label: CX.t('r_rate'), run: () => { window.open(r.url, '_blank', 'noopener'); chrome.runtime.sendMessage({ type: 'rate.done' }); } },
        { label: CX.t('r_later'), run() {} }], 'ask');
    } catch { /* the extension was updated while this page was open */ }
  }
  const done = (...toast) => { CX.ui.toast(...toast); askToRate(); };

  async function run(id, read, o) {
    CX.ui.loading(true);
    try {
      const conv = await read();
      if (!conv.messages.length) return CX.ui.toast(CX.t('t_empty'), 'error');
      if (['pdf', 'preview', 'html', 'publish-page'].includes(id)) { conv.icon ??= await siteIcon(); await embedImages(conv); }
      if (/publish|notion/.test(id)) CX.ui.loading(false); // these say how they are doing in a toast
      const name = (ext) => CX.filename(conv, ext, o.filenamePattern);
      switch (id) {
        case 'md': await CX.download(name('md'), CX.exportMarkdown(conv, o)); return done(CX.t('t_saved_md'), 'success');
        case 'copy-md': await navigator.clipboard.writeText(CX.exportMarkdown(conv, o)); return done(CX.t('t_copied_md'), 'success');
        case 'txt': await CX.download(name('txt'), CX.exportText(conv, o)); return done(CX.t('t_saved_txt'), 'success');
        case 'json': await CX.download(name('json'), CX.exportJson(conv, o)); return done(CX.t('t_saved_json'), 'success');
        case 'docx': await CX.download(name('docx'), CX.exportDocx(conv, o)); return done(CX.t('t_saved_docx'), 'success');
        case 'notion': {
          CX.ui.toast(CX.t('t_notion_sending'));
          const r = await chrome.runtime.sendMessage({ type: 'notion.export', conv, opts: { includePrompts: o.includePrompts } });
          if (!r?.ok) return CX.ui.toast(r?.error || CX.t('t_notion_fail'), 'error');
          return done(CX.t('t_notion_saved', [String(r.blocks)]), 'success', { href: r.url, label: CX.t('t_open') });
        }
        case 'html': await CX.download(name('html'), CX.exportHtml(conv, { ...o, noindex: false })); return done(CX.t('t_saved_html'), 'success');
        case 'pdf': {
          const blob = await CX.exportPdf(conv, o);
          if (blob) { await CX.download(name('pdf'), blob); return done(CX.t('t_saved_pdf'), 'success'); }
        } // falls through: text the PDF fonts can't draw (CJK, Arabic, Indic…) prints from the preview page instead
        case 'preview': {
          const r = await chrome.runtime.sendMessage({ type: 'preview', conv, opts: o, print: id === 'pdf' });
          if (!r?.ok) throw new Error(r?.error || CX.t('t_print_fail'));
          return id === 'pdf' && CX.ui.toast(CX.t('t_pdf_hint'));
        }
        case 'publish-page': return publish(conv, { kind: 'page', asNew: o.asNew, files: [{ path: 'index.html', content: CX.exportHtml(conv, { ...o, author: o.author, badge: null }) }] });
        case 'publish-code': {
          const last = conv.messages[conv.messages.length - 1];
          const code = CX.model.firstHtmlCode(last);
          return publish(conv, { kind: 'code', asNew: o.asNew, files: [{ path: 'index.html', content: code.code }] });
        }
      }
    } catch (e) {
      CX.ui.toast(e.message || CX.t('t_export_fail'), 'error');
    } finally { CX.ui.loading(false); }
  }

  async function publish(conv, { kind, files, asNew }) {
    CX.ui.toast(CX.t(kind === 'code' ? 't_publishing_site' : 't_publishing_page'));
    /* Chrome asks for the clipboard if the click is over 5 s old, and publishing can take longer: reserve the copy now, fill it in when the link arrives. */
    let gotLink, noLink; const link = new Promise((ok, no) => { gotLink = ok; noLink = no; }); link.catch(() => {});
    const copied = !!navigator.userActivation?.isActive && (async () => { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': link })]); return true; })().catch(() => false);
    const r = await chrome.runtime.sendMessage({ type: 'fylo.publish', chat: conv.url, kind, title: conv.title, files, asNew: !!asNew }).catch((e) => ({ error: e.message }));
    if (!r?.ok || r.pending) noLink(); else gotLink(new Blob([r.url], { type: 'text/plain' }));
    if (!r?.ok) {
      if (r?.code === 'plan_limit') return CX.ui.toast(r.error || CX.t('e_plan'), 'error', { href: 'https://fylo.host/#pricing', label: CX.t('t_plans') });
      return CX.ui.toast(r?.error || CX.t('t_pubfail'), 'error');
    }
    if (r.pending) return CX.ui.toast(CX.t('t_pending'), 'info',
      [r.previewUrl && { href: r.previewUrl, label: CX.t('t_open_preview') }, { href: 'https://fylo.host/dashboard/ai-safe-mode', label: CX.t('t_approve') }].filter(Boolean), true);
    let done = r.until ? CX.t('t_guest', [new Date(r.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })]) : CX.t(r.updated ? 't_updated' : 't_published');
    if (!await Promise.race([copied, new Promise((k) => setTimeout(k, 1000))])) done = done.replace(/ · [^·]*$/, ''); // drop "link copied"
    const open = (href) => ({ href, label: CX.t('t_open') });
    /* No account: sign in or up, and the 30-minute link moves into it. */
    const keep = async () => {
      const k = await chrome.runtime.sendMessage({ type: 'fylo.keep', chat: conv.url, kind }).catch((e) => ({ error: e.message }));
      if (k?.ok) CX.ui.toast(CX.t('t_kept'), 'success', open(k.url), true);
      else CX.ui.toast(k?.error || CX.t('p_wrong'), 'error', k?.code === 'plan_limit' && { href: 'https://fylo.host/#pricing', label: CX.t('t_plans') });
    };
    CX.ui.toast(done, 'success', [open(r.url), r.keep && { run: keep, label: CX.t('t_keep') }].filter(Boolean), true);
    askToRate();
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
    if (msg?.type === 'export') { run(msg.id, () => CX.parser.full(), { ...settings, ...(msg.opts || {}) }).then(() => reply({ ok: true })); return true; }
    if (msg?.type === 'ping') { reply({ ok: true, messages: CX.parser.messageElements().length }); }
    if (msg?.type === 'diag') { reply({ ok: true, text: diag() }); }
  });
})(globalThis);
