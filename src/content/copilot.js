/* ChatSave — Publish for the files Copilot, GitHub Copilot, ChatGPT, Grok, Gemini, Claude and Perplexity make. Most return [{path, content}]: the page, plus
 * the CSS, JS and other pages it links to, so the published site looks the same as it does there. */
(function (g) {
  const CX = (g.CX = g.CX || {});
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function until(fn, ms = 5000) {
    for (let t = 0; ; t += 100) { const v = await fn(); if (v || t >= ms) return v; await sleep(100); }
  }

  /* read(name) → the text of a file the chat made, or null when there is none.
     shortcut: files are matched by name without the folder, fine until a chat makes two with the same name. */
  async function withLinked(html, read) {
    const files = [{ path: 'index.html', content: html }], seen = new Set(['index.html']);
    for (const f of files) { // grows as linked pages are added
      if (!/\.html?$/i.test(f.path)) continue;
      for (const [, ref] of f.content.matchAll(/\b(?:src|href)\s*=\s*["']([^"'#?]+\.(?:html?|css|m?js|json|svg))["'#?]/gi)) {
        if (/^(?:[a-z][\w+.-]*:|\/\/)/i.test(ref)) continue; // another site
        const path = new URL(ref, `https://x/${f.path}`).pathname.slice(1);
        if (seen.has(path)) continue;
        seen.add(path);
        const content = await read(path.split('/').pop());
        if (content != null) files.push({ path, content });
        else if (/\.(css|m?js)$/i.test(path)) throw new Error(`${CX.t('t_pubfail')}: ${path}`); // better than a broken-looking site
      }
    }
    return files;
  }

  /* Copilot: files are "Download index.html" links in the reply. */
  const fileName = (a) => a.download.match(/[^\s/]+\.\w+$/)?.[0] || '';
  CX.copilotLinks = () => [...document.querySelectorAll('[data-testid="markdown-reply"] a[download][href^="blob:"]')].filter((a) => /\.html?$/i.test(fileName(a)));
  CX.copilotFiles = async (link) => {
    const all = [...link.closest('[data-testid="markdown-reply"]').querySelectorAll('a[download][href^="blob:"]')];
    const text = async (a) => (a ? (await fetch(a.href)).text() : null);
    return withLinked(await text(link), (name) => text(all.find((a) => fileName(a) === name)));
  };

  /* ChatGPT: a file is a card in the reply. Opening it makes ChatGPT ask for the file and then fetch it from a signed link:
     open it, read that link, close it again. */
  const cardName = (b) => b.getAttribute('aria-label')?.match(/[^\s/"'“”«»]+\.[a-z]\w*/i)?.[0] || '';
  const cardsIn = (el) => [...el.querySelectorAll('[data-response-body] button[class*="resource-card"][aria-label]')];
  CX.gptCards = () => cardsIn(document).filter((b) => /\.html?$/i.test(cardName(b)));
  const closeViewer = () => { const x = document.querySelector('button[aria-label="Close viewer"]'); x?.click(); return !!x; };
  /* Run open(), wait for the page to request a link that match(URL) accepts, and return that file's text. */
  async function catchFile(open, match) {
    let link = null;
    const seen = new PerformanceObserver((l) => { for (const { name } of l.getEntries()) if (!link && match(new URL(name))) link = name; });
    seen.observe({ type: 'resource' });
    try {
      open();
      if (!await until(() => link, 10000)) throw new Error(CX.t('t_pubfail'));
      const r = await fetch(link, { credentials: 'include' });
      if (!r.ok) throw new Error(`${CX.t('t_pubfail')} (${r.status})`);
      return await r.text();
    } finally { seen.disconnect(); }
  }
  async function gptFile(card) {
    if (!card) return null;
    if (closeViewer()) await sleep(500); // already open: it would not fetch again
    let asked = false;
    try {
      return await catchFile(() => card.click(), (u) => {
        if (u.pathname.endsWith('/interpreter/download')) asked = u.searchParams.get('sandbox_path')?.split('/').pop() === cardName(card);
        else return asked && u.pathname.endsWith('/estuary/content');
      });
    } finally { closeViewer(); }
  }
  CX.gptFiles = async (card) => {
    const all = cardsIn(card.closest('main') || document);
    return withLinked(await gptFile(card), (name) => gptFile(all.findLast((b) => cardName(b) === name)));
  };

  /* Grok: a file is a card too. Its chat's workspace has the page with its CSS and JS, until Grok clears it; then only the card's own file is left. */
  const label = (el, name) => el.querySelector(`button[aria-label="${name.replace(/["\\]/g, '\\$&')}"]`);
  CX.grokCards = () => [...document.querySelectorAll('[data-response-markdown] [data-attachment]')].filter((c) => /\.html?$/i.test(cardName(c.querySelector('button[aria-label]') || c)));
  async function grokFile(card) {
    const btn = card?.querySelector('button[aria-label]');
    if (!btn) return null;
    const name = cardName(btn), pane = !!label(document, 'Hide pane'), old = label(document, `Close ${name}`);
    if (old) { old.click(); await sleep(500); }
    try { return await catchFile(() => btn.click(), (u) => u.hostname === 'assets.grok.com' && u.pathname.endsWith(`/${encodeURIComponent(name)}`)); }
    finally { label(document, `Close ${name}`)?.click(); if (!pane) label(document, 'Hide pane')?.click(); }
  }
  CX.grokFiles = async (card) => {
    if (cardName(card.querySelector('button[aria-label]')) === 'index.html') {
      const site = await CX.grokProject().catch(() => null);
      if (site?.some((f) => f.path === 'index.html')) return site;
    }
    const all = [...document.querySelectorAll('[data-response-markdown] [data-attachment]')];
    return withLinked(await grokFile(card), (name) => grokFile(all.findLast((c) => cardName(c.querySelector('button[aria-label]') || c) === name)));
  };

  /* Gemini Canvas: the code is in an editor that keeps only the lines on screen; gemini-page.js puts the whole text on data-cx-code. */
  CX.geminiExports = () => [...document.querySelectorAll('[data-test-id="export-web-button"]')];
  CX.geminiCode = async (exp) => {
    const box = exp.closest('immersive-entry-chip, immersive-panel, code-immersive-panel') || document.body;
    const tabs = [...box.querySelectorAll('mat-button-toggle')], preview = tabs[1]?.matches('.mat-button-toggle-checked');
    if (preview) tabs[0].querySelector('button').click(); // Code | Preview
    try {
      return await until(() => { document.dispatchEvent(new Event('cx-code')); return box.querySelector('xap-code-editor')?.dataset.cxCode; });
    } finally { if (preview) tabs[1].querySelector('button').click(); }
  };

  /* Perplexity: a file is a card named without its extension ("index", type "HTML"). Opening it fetches the file from a signed link. */
  const pplxAll = () => [...document.querySelectorAll('[data-workflow-items] button.absolute[aria-label]')];
  const pplxType = (b, type) => [...b.parentElement.querySelectorAll('*')].some((e) => !e.children.length && e.textContent.trim() === type);
  const closeArtifact = () => { const x = document.querySelector('button[aria-label="Close artifact"]'); x?.click(); return !!x; };
  CX.pplxCards = () => pplxAll().filter((b) => pplxType(b, 'HTML'));
  async function pplxFile(card) {
    if (!card) return null;
    if (closeArtifact()) await sleep(800); // already open: it would not fetch again
    try { return await catchFile(() => card.click(), (u) => u.hostname.endsWith('.amazonaws.com') && u.pathname.includes('/direct-files/')); }
    finally { closeArtifact(); }
  }
  CX.pplxFiles = async (card) => withLinked(await pplxFile(card), (name) => {
    const [, base, ext] = name.match(/^(.*)\.(\w+)$/);
    return pplxFile(pplxAll().findLast((b) => b.ariaLabel === name || (b.ariaLabel === base && pplxType(b, ext.toUpperCase()))));
  });

  /* The file viewer ChatGPT, Grok, Perplexity and Kimi open beside the chat: where its Publish pill goes, and the HTML file it shows. Null when it shows something else. */
  const shown = (sel) => [...document.querySelectorAll(sel)].find((e) => e.checkVisibility());
  const VIEWERS = {
    chatgpt: { all: () => cardsIn(document), html: () => CX.gptCards(), name: cardName, files: (c) => CX.gptFiles(c), find() {
      const h = shown('[data-testid="viewer-header"]');
      return h && { bar: h.querySelector('[data-viewer-header-overflow-row]'), name: h.closest('[role="tabpanel"]')?.getAttribute('aria-label') };
    } },
    grok: { all: () => [...document.querySelectorAll('[data-response-markdown] [data-attachment]')], html: () => CX.grokCards(), name: (c) => cardName(c.querySelector('button[aria-label]') || c), files: (c) => CX.grokFiles(c), find() {
      const before = shown('[role="toolbar"][aria-label="Pane actions"]');
      return before && { bar: before.parentElement, before, name: before.closest('header')?.querySelector('[role="tab"][aria-selected="true"]')?.textContent.trim() || '-' };
    } },
    perplexity: { all: pplxAll, html: () => CX.pplxCards(), name: (c) => c.getAttribute('aria-label'), files: (c) => CX.pplxFiles(c), find() {
      const v = shown('[data-zoom-viewer]');
      return v && { bar: v.querySelector('button[aria-label="Artifact options"]')?.parentElement, name: v.querySelector('iframe[title]')?.title }; // no frame, so no name, in Code view
    } },
    kimi: { find() {
      const h = shown('.side-panel header.top-bar');
      return h && /\.html?$/i.test(h.querySelector('.top-bar__title-text')?.textContent.trim()) && { bar: h.querySelector('.generic-header__right') };
    } },
  };
  let opened = null; // two cards can have the same name: remember which one was clicked
  CX.viewer = (key) => {
    const site = VIEWERS[key], v = site?.find();
    if (!v?.bar) return null;
    if (!site.html) return v;
    v.card = opened?.isConnected && (!v.name || site.name(opened) === v.name) ? opened : site.html().findLast((c) => site.name(c) === v.name);
    return site.html().includes(v.card) ? v : null;
  };
  CX.watchViewer = (key) => { if (VIEWERS[key]?.all) document.addEventListener('click', (e) => { opened = VIEWERS[key].all().find((c) => c.contains(e.target)) || opened; }, true); };
  const kimiRun = () => document.querySelector('.side-panel iframe.codeRunner[src^="blob:"]'); // Preview; in Code view the text is in the page
  const kimiPre = () => document.querySelector('.side-panel pre');
  const kimiOpen = async () => withLinked(kimiRun() ? await (await fetch(kimiRun().src)).text() : kimiPre()?.textContent || '', async () => null);
  /* Kimi's file cards: open the file, read it, and close it again unless a file was already open. */
  CX.kimiCards = () => [...document.querySelectorAll('.preview-card')].filter((c) => c.querySelector('.subtitle')?.textContent.trim() === 'HTML');
  CX.kimiFiles = async (card) => {
    const close = () => { const x = shown('.side-panel header.top-bar')?.querySelector('.top-bar__icon-group > .icon-button:last-child'); x?.click(); return !!x; };
    const was = close();
    if (!await until(() => !kimiRun() && !kimiPre())) throw new Error(CX.t('t_pubfail')); // never publish the file that was open before
    if (was) await sleep(500);
    card.click();
    try {
      if (!await until(() => kimiRun() || kimiPre(), 10000)) throw new Error(CX.t('t_pubfail'));
      return await kimiOpen();
    } finally { if (!was) close(); }
  };
  CX.viewerFiles = async (key) => {
    const v = CX.viewer(key);
    if (!v) throw new Error(CX.t('t_pubfail'));
    if (key === 'kimi') return kimiOpen();
    try { return await VIEWERS[key].files(v.card); }
    finally { setTimeout(() => { if (!CX.viewer(key)) (v.card.matches('button') ? v.card : v.card.querySelector('button[aria-label]')).click(); }, 800); } // reading a file closes the viewer: open it again
  };

  /* Claude: the artifact runs in a sealed frame, so use Claude's own Export → HTML (a ZIP when it has several files)
     and take the file from the download link it clicks, instead of letting it save. */
  const artMenu = () => document.querySelector('[data-testid="frame-drawer-title-menu"]');
  CX.claudeBar = () => artMenu()?.closest('[data-drawer-tabs-row]')?.querySelector('[data-drawer-tabs-slot]');
  CX.claudeFiles = async () => {
    const step = async (fn, ms) => { const v = await until(fn, ms); if (!v) throw new Error(CX.t('t_pubfail')); return v; };
    let file = null;
    const grab = (e) => {
      const a = e.target.closest?.('a[download][href^="blob:"]');
      if (!a || file) return;
      e.preventDefault();
      file = fetch(a.href).then((r) => r.blob());
      file.catch(() => {}); // reported by the await below
    };
    document.addEventListener('click', grab, true);
    try {
      artMenu().click();
      (await step(() => { // Export has no name of its own: it is the item after Share
        const items = [...document.querySelectorAll('[role="menuitem"]')], i = items.findIndex((x) => x.dataset.testid === 'frame-title-menu-share');
        return i >= 0 && items[i + 1];
      })).click();
      const row = await step(() => [...document.querySelectorAll('iframe[src*="/artifact/"]')].filter((f) => f.checkVisibility())
        .map((f) => f.contentDocument?.querySelector('[data-share-export-row="html"], [data-share-export-row="zip"]')).find(Boolean));
      await sleep(300); // let the dialog finish opening
      row.click();
      const blob = await (await step(() => file, 20000));
      const buf = await blob.arrayBuffer(), zip = new Uint8Array(buf, 0, Math.min(2, buf.byteLength)).join() === '80,75'; // "PK"
      return zip ? (await CX.siteFromZip(buf, document.title)) || [] : new TextDecoder().decode(buf);
    } finally { document.removeEventListener('click', grab, true); }
  };

  /* Claude's file cards ("Sitemap generator", "Code · HTML"): opening one loads the file in a side panel tab. Read it, then leave the panel as it was. */
  const claudeLinks = () => [...document.querySelectorAll('[data-testid="file-card-block"] [data-testid="file-card-open"]')];
  const claudeHtml = (a) => /\bHTML$/.test(document.getElementById(a.getAttribute('aria-describedby'))?.textContent.trim());
  CX.claudeCards = () => claudeLinks().filter(claudeHtml);
  async function claudeFile(a) {
    if (!a) return null;
    const tabs = () => document.querySelectorAll('[data-testid="view-tab"]').length, hide = () => document.querySelector('[data-shuts-side-panel]');
    const current = () => a.getAttribute('aria-current') === 'true';
    const close = () => document.querySelector('[data-testid="view-tab"][aria-selected="true"]')?.parentElement.querySelector('[data-testid="view-tab-close"]')?.click();
    const was = current(), pane = !!hide();
    if (was) { close(); await sleep(500); } // already open: it would not load again
    const before = tabs();
    try { return await catchFile(() => a.click(), (u) => /\/files\/[\w-]+\/contents$/.test(u.pathname)); }
    finally {
      if (!was && await until(current, 2000) && tabs() > before) { close(); if (!pane) { await sleep(300); hide()?.click(); } }
    }
  }
  const plain = (s) => s.toLowerCase().replace(/[-_\s]+/g, ' ').trim();
  CX.claudeCardFiles = async (a) => withLinked(await claudeFile(a), (name) => { // cards show "my-page.css" as "My page"
    const html = /\.html?$/i.test(name), base = plain(name.replace(/\.\w+$/, ''));
    return claudeFile(claudeLinks().findLast((x) => claudeHtml(x) === html && [base, plain(name)].includes(plain(x.textContent))));
  });

  /* GitHub Copilot: the file panel holds only the lines on screen, so use its own "Copy code" button. */
  const PANEL = '[data-testid="content-preview"]';
  /* A file link in a reply opens the "Files" tab instead: a folder list beside the file, with its own toolbar. Closed tabs stay in the page, hidden. */
  const filesTab = () => [...document.querySelectorAll('section[aria-label="Workspace files"]')].find((s) => s.checkVisibility());
  const filesCopy = (tab) => tab.querySelector('[data-telemetry-action="copilot.workbench.copy_file"]');
  const filesPath = (tab) => tab.querySelector('h3')?.textContent.trim() || '';
  const openName = () => { const tab = filesTab(); return (tab ? filesPath(tab) : document.querySelector('[role="tab"][aria-selected="true"]')?.textContent.trim() || '').split('/').pop(); };
  CX.githubToolbar = () => { const tab = filesTab(); return tab ? filesCopy(tab)?.parentElement : document.querySelector(`${PANEL} [class*="toolbarActions__"]`); };
  CX.githubPageOpen = () => /\.html?$/i.test(openName());
  const items = () => [...document.querySelectorAll('li button')];
  async function openFile(name) {
    if (openName() === name) return true;
    const tab = filesTab(), near = tab && [...tab.querySelectorAll('button[title]')].find((b) => b.title === `file://${filesPath(tab).replace(/[^/]*$/, name)}`);
    if (near) { near.click(); return until(() => openName() === name); }
    const list = [...document.querySelectorAll('button[aria-expanded]')].find((b) => /^Artifacts/.test(b.textContent.trim()));
    if (list?.getAttribute('aria-expanded') === 'false') list.click();
    const item = await until(() => items().find((b) => b.textContent.trim() === name), 1500);
    if (!item) return false;
    item.click();
    return until(() => openName() === name);
  }
  async function copyOpen() {
    const btn = await until(() => {
      const tab = filesTab(), b = tab && filesCopy(tab);
      return tab ? b?.getAttribute('aria-disabled') !== 'true' && b : document.querySelector(`${PANEL} button:has(+ [aria-label="Copy code"])`); // disabled while the file loads
    });
    if (!btn) return null;
    await sleep(300); // let the panel swap to the new file
    await navigator.clipboard.writeText(''); // so an old copy can't be mistaken for this file
    btn.click();
    return (await until(() => navigator.clipboard.readText())) || null;
  }
  CX.githubFiles = async () => {
    const page = openName();
    try {
      return await withLinked((await copyOpen()) || '', async (name) => ((await openFile(name)) ? copyOpen() : null));
    } finally { await openFile(page); }
  };
})(globalThis);
