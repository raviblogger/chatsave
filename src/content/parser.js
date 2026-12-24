/* ChatSave — parser (DOM → Conversation), driven by CX.selectors.current(). */
(function (g) {
  const CX = (g.CX = g.CX || {});
  const S = CX.selectors;
  const SEL = S.current();
  if (!SEL) return;

  const SKIP_TAGS = new Set(['BUTTON', 'SVG', 'STYLE', 'SCRIPT', 'NOSCRIPT', 'TEMPLATE']);
  const clean = (s) => s.replace(/\u00a0/g, ' ');

  /* Gemini marks a one-line prompt aria-hidden, because a heading for screen readers repeats it. */
  const hidden = (n) => n.hidden || (n.getAttribute('aria-hidden') === 'true' && !n.matches('.query-text-line'));

  /* ---------- inline ---------- */
  function inlines(node, out = [], ctx = {}) {
    for (const n of node.childNodes) {
      if (n.nodeType === Node.TEXT_NODE) {
        const v = clean(n.nodeValue);
        if (!v) continue;
        if (ctx.code) out.push({ t: 'code', v });
        else if (ctx.strong) out.push({ t: 'strong', v });
        else if (ctx.em) out.push({ t: 'em', v });
        else if (ctx.del) out.push({ t: 'del', v });
        else if (ctx.href) out.push({ t: 'link', v, href: ctx.href });
        else out.push({ t: 'text', v });
        continue;
      }
      if (n.nodeType !== Node.ELEMENT_NODE) continue;
      if (SKIP_TAGS.has(n.tagName) && !n.matches('button:has(> code:only-child)')) continue; // Grok makes file names in a sentence clickable
      if (hidden(n)) continue;
      if (SEL.inlineSkip && S.matches(n, SEL.inlineSkip)) continue;
      switch (n.classList.contains('inline-code') ? 'CODE' : n.tagName) { // AI Studio's inline code is a <span>
        case 'BR': out.push({ t: 'br' }); break;
        case 'STRONG': case 'B': inlines(n, out, { ...ctx, strong: true }); break;
        case 'EM': case 'I': inlines(n, out, { ...ctx, em: true }); break;
        case 'DEL': case 'S': inlines(n, out, { ...ctx, del: true }); break;
        case 'CODE': out.push({ t: 'code', v: clean(n.textContent) }); break;
        case 'A': inlines(n, out, { ...ctx, href: (n.getAttribute('href') || '').replace(/^blob:.*/, '') }); break;
        case 'IMG': out.push({ t: 'text', v: n.alt ? `[${n.alt}]` : '' }); break;
        default: inlines(n, out, ctx);
      }
    }
    /* merge adjacent plain text runs */
    return out.reduce((acc, i) => {
      const p = acc[acc.length - 1];
      // a new object: the pieces live in `out`, which nested calls share, so changing them in place repeats text
      if (p && p.t === 'text' && i.t === 'text') acc[acc.length - 1] = { t: 'text', v: p.v + i.v }; else acc.push(i);
      return acc;
    }, []);
  }

  /* ---------- blocks ---------- */
  function codeBlock(pre) {
    if (pre.matches('.qwen-markdown-code')) {
      if (pre.isConnected) document.dispatchEvent(new Event('cx-code')); // answered by qwen-page.js before this returns
      // shortcut: without that answer only the lines on screen are left; upgrade if Qwen drops React or renames the prop
      return { type: 'code', lang: (S.q(SEL.codeLangLabel, pre)?.textContent || '').trim().toLowerCase(), code: (pre.dataset.cxCode ?? pre.querySelector('.view-lines')?.innerText ?? '').replace(/\n$/, '') };
    }
    const code = pre.querySelector('code') || pre;
    let lang = pre.closest('[data-language]')?.dataset.language?.toLowerCase() || pre.closest('[data-test-language]')?.dataset.testLanguage.toLowerCase() || '';
    const cls = (code.className || '') + ' ' + (pre.className || '');
    const m = cls.match(/language-([\w+#-]+)/i);
    if (!lang && m) lang = m[1].toLowerCase();
    if (!lang) {
      /* Claude renders a small label above the code; it's a sibling/ancestor of <pre> */
      const wrap = pre.closest('div');
      const label = wrap && S.q(SEL.codeLangLabel, wrap);
      if (label && label.textContent.trim().length < 20) lang = label.textContent.trim().toLowerCase();
    }
    return { type: 'code', lang, code: code.textContent.replace(/^(?:[ \t]*\n)+|\n$/g, '') };
  }

  function listBlock(listEl, depth = 0, acc = null) {
    const block = acc || { type: 'list', ordered: listEl.tagName === 'OL', start: Number(listEl.getAttribute('start')) || 1, items: [] };
    let n = listEl.tagName === 'OL' ? Number(listEl.getAttribute('start')) || 1 : 0;
    // by closest(), not children: AI Studio puts a wrapper between lists, items and cells
    for (const li of listEl.querySelectorAll('li')) {
      if (li.parentElement.closest('ul,ol') !== listEl) continue;
      const own = li.cloneNode(true);
      own.querySelectorAll('ul,ol').forEach((x) => x.remove());
      block.items.push({ depth, ...(n && { n: n++ }), inlines: inlines(own) });
      li.querySelectorAll('ul,ol').forEach((sub) => { if (sub.parentElement.closest('li') === li) listBlock(sub, depth + 1, block); });
    }
    return block;
  }

  function tableBlock(tbl) {
    const rows = Array.from(tbl.querySelectorAll('tr'));
    if (!rows.length) return null;
    const cells = (tr) => Array.from(tr.querySelectorAll('th,td')).filter((c) => c.closest('tr') === tr).map((c) => inlines(c));
    const hasThead = !!tbl.querySelector('thead tr');
    const header = cells(rows[0]);
    const body = rows.slice(1).map(cells);
    return { type: 'table', header: hasThead || rows[0].querySelector('th') ? header : header.map(() => []), rows: hasThead || rows[0].querySelector('th') ? body : [header, ...body] };
  }

  function artifactBlock(el) {
    const raw = el.innerText != null ? el.innerText : Array.from(el.querySelectorAll('*')).filter((x) => !x.children.length).map((x) => x.textContent).join('\n');
    const text = raw.split('\n').map((s) => s.trim()).filter(Boolean);
    return { type: 'artifact', title: text[0] || 'Artifact', kind: text[1] || '' };
  }

  function blocks(root, out = []) {
    for (const n of root.childNodes) {
      if (n.nodeType === Node.TEXT_NODE) {
        const v = clean(n.nodeValue).trim();
        if (v) out.push({ type: 'paragraph', inlines: [{ t: 'text', v }] });
        continue;
      }
      if (n.nodeType !== Node.ELEMENT_NODE || SKIP_TAGS.has(n.tagName)) continue;
      if (hidden(n)) continue;
      if (S.matches(n, SEL.skip)) continue;
      if (n.tagName !== 'PRE' && S.matches(n, SEL.codeLangLabel) && n.parentElement && n.parentElement.querySelector('pre') && !n.querySelector('pre')) continue; // language label above a code block (<pre class="language-html"> is the code itself)
      if (SEL.artifactCard.length && S.matches(n, SEL.artifactCard)) { out.push(artifactBlock(n)); continue; }
      const tag = n.tagName;
      if (/^H[1-6]$/.test(tag)) out.push({ type: 'heading', level: Number(tag[1]), inlines: inlines(n) });
      else if (tag === 'P') { const il = inlines(n); if (il.length) out.push({ type: 'paragraph', inlines: il }); }
      else if (tag === 'PRE') out.push(codeBlock(n));
      else if (tag === 'UL' || tag === 'OL') out.push(listBlock(n));
      else if (tag === 'TABLE') { const t = tableBlock(n); if (t) out.push(t); }
      else if (tag === 'BLOCKQUOTE') out.push({ type: 'quote', inlines: inlines(n) });
      else if (tag === 'IMG') out.push({ type: 'image', src: n.currentSrc || n.src, alt: n.alt || '' });
      else if (tag === 'HR') out.push({ type: 'rule' });
      else if (n.querySelector('pre,table,ul,ol,h1,h2,h3,h4,h5,h6,p,blockquote,img') || S.q(SEL.artifactCard, n)) blocks(n, out); // wrapper div
      else { const il = inlines(n); if (il.length && il.some((i) => (i.v || '').trim())) out.push({ type: 'paragraph', inlines: il }); }
    }
    return out;
  }

  /* Claude renders some chips as the same text stacked several times
     ("Used 5 toolsUsed 5 toolsUsed 5 tools"). Collapse "sss" → "s" and drop
     consecutive duplicate paragraphs. Belt-and-braces behind the skip rules. */
  function collapseRepeat(t) {
    const m = t.match(/^(.{3,}?)\1{1,}$/s);
    return m ? m[1] : t;
  }
  function tidy(blocksIn) {
    const out = [];
    for (const b of blocksIn) {
      if (b.type === 'paragraph' || b.type === 'heading' || b.type === 'quote') {
        const plain = CX.model.inlinesToPlain(b.inlines);
        const c = collapseRepeat(plain);
        if (c !== plain) b.inlines = [{ t: 'text', v: c }];
        if (!c.trim()) continue;
        const prev = out[out.length - 1];
        if (prev && prev.type === b.type && CX.model.inlinesToPlain(prev.inlines) === c) continue;
      }
      out.push(b);
    }
    return out;
  }

  /* ---------- messages ---------- */
  /* ChatGPT keeps the chats you opened before in the page, hidden: only the one on screen counts. */
  function onScreen(el) {
    let n = el.closest('main');
    while (n && getComputedStyle(n).display === 'contents') n = n.parentElement; // has no box of its own to test
    return !n || n.checkVisibility();
  }
  function messageElements() {
    const users = S.qa(SEL.userMessage).filter(onScreen).map((el) => ({ el, role: 'user' }));
    const bots = S.qa(SEL.assistantMessage).filter(onScreen).map((el) => ({ el, role: 'assistant' }));
    /* Scope assistant matches to the conversation column: the project-name chip
       and sidebar items can match loose "font-claude" selectors. */
    const main = users[0]?.el.closest('main');
    const scoped = bots.filter((b) =>
      (!main || main.contains(b.el)) &&
      !b.el.closest('aside, nav, header, [role="navigation"], [role="complementary"]') &&
      (S.matches(b.el, SEL.contentRoot) || S.q(SEL.contentRoot, b.el) || (b.el.textContent || '').trim().length >= 20));
    /* dedupe nested matches: keep outermost; drop empty */
    const all = [...users, ...scoped]
      .filter((a, _, arr) => !arr.some((b) => b !== a && b.el !== a.el && b.el.contains(a.el)))
      .filter((a) => (a.el.textContent || '').trim().length > 0);
    return all.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  }

  function parseMessage(el, role, idx) {
    let roots = [];
    if (role === 'assistant') {
      const skipSel = SEL.skip.join(',');
      roots = S.qa(SEL.contentRoot, el)
        .filter((r) => { const k = r.closest(skipSel); return !(k && el.contains(k)); }) // not inside a tool/thinking chip
        .filter((r, _, arr) => !arr.some((o) => o !== r && o.contains(r)));            // outermost only
    }
    if (!roots.length) roots = [el];
    const row = SEL.attachmentImage && (el.closest('article') || el.closest(SEL.turn.join(',')));
    const pics = row ? [...new Set(S.qa(SEL.attachmentImage, row))].filter((img) => !roots.some((r) => r.contains(img))) : [];
    const out = [];
    for (const n of [...roots, ...pics].sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))) {
      if (n.tagName !== 'IMG') { blocks(n, out); continue; }
      const name = n.closest('button[aria-label]')?.getAttribute('aria-label') || n.parentElement?.querySelector(':scope > span')?.textContent || '';
      const file = name.replace(/,\s*[A-Z0-9]+$/, '').trim();
      out.push({ type: 'image', src: n.currentSrc || n.src, alt: /\.\w{2,5}$/.test(file) ? file : '' }); // a file name, not "Show the uploaded image…"
    }
    const time = role === 'user' && el.closest('[data-turn-key]')?.querySelector('time[datetime]')?.dateTime; // ChatGPT
    return { id: `m${idx + 1}`, role, ...(time && { time }), blocks: tidy(out) };
  }

  function title() {
    const el = S.q(SEL.title);
    const t = (el && el.textContent.trim()) || document.title.replace(new RegExp(`\\s*[-–|·]\\s*(?:Google )?${SEL.name}.*$`, 'i'), '').trim();
    return t || `${SEL.name} chat`;
  }

  function scrollParent(el) {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 10) return n;
    }
    return document.scrollingElement || document.documentElement;
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /* claude.ai keeps only the rows near the screen in the page, so a whole-chat export
     reads the conversation from claude.ai's own API (your login, same origin): every
     message on the branch you're viewing, the title, the model and the times. */
  async function claudeApi() {
    const id = location.pathname.match(/\/chat\/([0-9a-f-]{36})/i)?.[1];
    if (!id) return null;
    const get = (u) => fetch(u, { credentials: 'include' }).then((r) => { if (!r.ok) throw new Error(`${u} → ${r.status}`); return r.json(); });
    const org = decodeURIComponent(document.cookie.match(/(?:^|;\s*)lastActiveOrg=([^;]+)/)?.[1] || '') || [].concat(await get('/api/organizations')).find((o) => o?.uuid)?.uuid;
    const raw = await get(`/api/organizations/${org}/chat_conversations/${id}?tree=True&rendering_mode=messages&render_all_tools=true`);
    const byId = new Map((raw.chat_messages || []).map((m) => [m.uuid, m]));
    const path = [];
    for (let m = byId.get(raw.current_leaf_message_uuid); m && path.length < byId.size; m = byId.get(m.parent_message_uuid)) path.unshift(m);
    if (!path.length) path.push(...byId.values());
    if (!globalThis.marked) await import(chrome.runtime.getURL('lib/marked.umd.js'));
    const conv = CX.model.create(SEL.key, SEL.name, raw.name || title(), location.origin + location.pathname);
    conv.model = raw.model || '';
    path.forEach((m, i) => {
      const user = m.sender === 'human', out = [];
      for (const f of [...(m.files || []), ...(m.files_v2 || [])]) {
        const src = f.preview_url || f.preview_asset?.url || f.thumbnail_url;
        if (f.file_kind === 'image' && src && !out.some((b) => b.alt === f.file_name)) out.push({ type: 'image', src: new URL(src, location.origin).href, alt: f.file_name || '' });
      }
      // Text parts only: tool calls, tool results and thinking are left out, as on the page.
      const md = Array.isArray(m.content) && m.content.length ? m.content.filter((c) => c.type === 'text' && c.text).map((c) => c.text).join('\n\n') : (m.text || '');
      if (user) { // your prompt is shown as typed, not as Markdown
        for (const p of md.split(/\n{2,}/)) if (p.trim()) out.push({ type: 'paragraph', inlines: p.split('\n').flatMap((l, k) => (k ? [{ t: 'br' }] : []).concat({ t: 'text', v: l })) });
      } else blocks(new DOMParser().parseFromString(globalThis.marked.parse(md), 'text/html').body, out);
      conv.messages.push({ id: `m${i + 1}`, role: user ? 'user' : 'assistant', time: m.created_at || '', blocks: tidy(out) });
    });
    return conv;
  }

  /* HTML blocks showing a preview have no code in the page: switch them to code, run fn, switch back. [block, to code, to preview]
     AI Studio may show a privacy warning instead of its preview; these are the header's buttons, so we never accept that for the user. */
  const PREVIEWS = [
    ['[data-markdown-copy="code-block"]:has([data-code-block-preview-pane])', 'Code', 'Preview'], // ChatGPT
    ['ms-code-block:has(button[aria-label="Stop preview"])', 'Stop preview', 'Show preview'], // AI Studio
  ];
  async function withCode(fn) {
    const blocks = PREVIEWS.flatMap(([sel, code, preview]) => [...document.querySelectorAll(sel)].map((el) => ({ el, code, preview })));
    const press = (b, name) => b.el.querySelector(`button[aria-label="${name}"]`)?.click();
    blocks.forEach((b) => press(b, b.code));
    for (let i = 0; i < 40 && blocks.some((b) => !b.el.querySelector('pre code')?.textContent.trim()); i++) await sleep(120);
    try { return fn(); } finally {
      blocks.forEach((b) => press(b, b.preview));
      if (blocks.length) await sleep(100); // the page changes height: let it settle before walk() scrolls on
    }
  }

  /* Read every message from the top down, a screen at a time, keyed so none repeats. */
  async function walk(sc) {
    const seen = new Map();
    for (;;) {
      await withCode(() => messageElements().forEach(({ el, role }) => {
        const id = el.closest(`[${SEL.messageKey}]`)?.getAttribute(SEL.messageKey), k = id ? role + id : el;
        const old = seen.get(k);
        if (!old?.blocks.length) seen.set(k, parseMessage(el, role, old ? old.id.slice(1) - 1 : seen.size)); // read again once an emptied message fills in
      }));
      const at = sc.scrollTop;
      sc.scrollTop += sc.clientHeight * 0.8;
      await sleep(350);
      if (sc.scrollTop - at < 2) return [...seen.values()].filter((m) => m.blocks.length);
    }
  }

  CX.parser = {
    withCode,
    /* The whole chat: from claude.ai's API where we can, else by scrolling the page. */
    async full() {
      if (SEL.key === 'claude') {
        try { const c = await claudeApi(); if (c?.messages.length) return c; } catch (e) { console.warn('ChatSave: Claude API read failed, reading the page instead', e); }
      }
      const messages = await this.loadAll();
      const conv = await withCode(() => this.conversation());
      if (messages?.length) conv.messages = messages;
      return conv;
    },
    /* Claude lazy-loads older turns. Scroll to the top until the count stops
       growing, then restore the scroll position. Returns the messages on sites with a messageKey. */
    async loadAll() {
      const els = messageElements();
      const first = els[0];
      if (!first) return null;
      const sc = scrollParent(first.el);
      /* Anchor on the message the user is looking at, so we can put it back
         exactly where it was even after older turns are inserted above. */
      const anchor = els.find((m) => m.el.getBoundingClientRect().bottom > 80) || first;
      const anchorTop = anchor.el.getBoundingClientRect().top;
      const fromEnd = sc.scrollHeight - sc.scrollTop;
      const count = (n) => { const veil = document.querySelector('.cx-veil'); if (veil) { veil.classList.add('cx-now'); veil.querySelector('span').textContent = CX.t('t_loading', [String(n)]); } }; // cx-now: hide the jumping at once
      count(els.length);
      let last = '', stable = 0;
      for (let i = 0; i < 80 && stable < 3; i++) {
        sc.scrollTop = 0;
        sc.dispatchEvent(new Event('scroll', { bubbles: true }));
        await sleep(650);
        const n = messageElements().length, now = `${n} ${sc.scrollHeight}`; // the count alone can stay the same while older turns load
        count(n);
        stable = now === last ? stable + 1 : 0;
        last = now;
      }
      if (SEL.messageKey) {
        const messages = await walk(sc);
        sc.scrollTop = sc.scrollHeight - fromEnd;
        return messages;
      }
      /* Put the anchor back where it was. */
      sc.scrollTop += anchor.el.getBoundingClientRect().top - anchorTop;
      await sleep(50);
      sc.scrollTop += anchor.el.getBoundingClientRect().top - anchorTop;
      return null;
    },
    conversation() {
      const conv = CX.model.create(SEL.key, SEL.name, title(), location.origin + location.pathname);
      messageElements().forEach(({ el, role }, i) => conv.messages.push(parseMessage(el, role, i)));
      return conv;
    },
    /* The assistant message that owns a given action-row button, with the prompt before it. */
    single(messageEl) {
      const els = messageElements();
      const i = els.findIndex((x) => x.el === messageEl || x.el.contains(messageEl) || messageEl.contains(x.el));
      const conv = CX.model.create(SEL.key, SEL.name, title(), location.origin + location.pathname);
      if (i < 0) return conv;
      const pick = [];
      if (i > 0 && els[i - 1].role === 'user') pick.push(els[i - 1]);
      pick.push(els[i]);
      pick.forEach((x, k) => conv.messages.push(parseMessage(x.el, x.role, k)));
      return conv;
    },
    messageElements
  };
})(globalThis);
