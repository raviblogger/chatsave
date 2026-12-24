/* ChatSave — injected UI. */
(function (g) {
  const CX = (g.CX = g.CX || {});
  const t = CX.t;

  const ICON = {
    export: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    md: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 15V9l2.5 3L12 9v6M16 9v6m0 0l-2-2m2 2l2-2"/></svg>',
    txt: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
    doc: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13l1.5 5 2-4 2 4 1.5-5"/></svg>',
    html: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
    pdf: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
    json: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1M16 3h1a2 2 0 0 1 2 2v5a2 2 0 0 0 2 2 2 2 0 0 0-2 2v5a2 2 0 0 1-2 2h-1"/></svg>',
    copy: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    eye: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    globe: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 4 10 15 15 0 0 1-4 10 15 15 0 0 1-4-10 15 15 0 0 1 4-10z"/></svg>',
    notion: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8v8M8 8l8 8M16 8v8" stroke-linecap="round"/></svg>',
    publish: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4M6 10l6-6 6 6"/><path d="M4 20h16"/></svg>'
  };

  /* fylo.host's favicon mark (from the fylo.host header logo), drawn inline: no network request. */
  const FYLO_MARK = '<svg width="18" height="18" viewBox="8 8 48 48" aria-hidden="true"><rect x="8" y="8" width="48" height="48" rx="11" fill="#4F46E5"/><path transform="translate(19.1 42.95) scale(0.3)" d="M7.4 0.0V-73.0H26.0V0.0ZM24.0 -28.3V-43.5H51.1V-28.3ZM24.0 -57.8V-73.0H52.2V-57.8Z" fill="#FFFFFF" opacity="0.2"/><path transform="translate(23.6 42.95) scale(0.3)" d="M7.4 0.0V-73.0H26.0V0.0ZM24.0 -28.3V-43.5H51.1V-28.3ZM24.0 -57.8V-73.0H52.2V-57.8Z" fill="#FFFFFF" opacity="0.42"/><path transform="translate(28.1 42.95) scale(0.3)" d="M7.4 0.0V-73.0H26.0V0.0ZM24.0 -28.3V-43.5H51.1V-28.3ZM24.0 -57.8V-73.0H52.2V-57.8Z" fill="#FFFFFF"/></svg>';

  /* tip: the long name, on hover. */
  const TILES = [
    { id: 'pdf', label: t('p_pdf'), tip: t('m_pdf'), icon: ICON.pdf },
    { id: 'docx', label: t('p_word'), tip: t('m_docx'), icon: ICON.doc },
    { id: 'md', label: t('p_md'), tip: t('m_md'), icon: ICON.md },
    { id: 'html', label: t('p_web'), tip: t('m_html'), icon: ICON.html },
    { id: 'txt', label: t('p_text'), tip: t('m_txt'), icon: ICON.txt },
    { id: 'json', label: t('p_json'), tip: t('m_json'), icon: ICON.json }
  ];
  const QUICK = [
    { id: 'copy-md', label: t('m_s_copy'), tip: t('m_copy'), icon: ICON.copy },
    { id: 'notion', label: 'Notion', tip: t('m_notion'), icon: ICON.notion },
    { id: 'preview', label: t('m_s_preview'), tip: t('pv_open'), icon: ICON.eye }
  ];
  const PUBLISH = [
    { id: 'publish-page', label: t('m_s_chat'), tip: t('m_pubpage') },
    { id: 'publish-code', label: t('m_s_code'), tip: t('m_pubcode') }
  ];

  let openMenu = null;
  function closeMenu() { const m = openMenu; openMenu = null; m?.remove(); m?.onclosed?.(); }
  function place(m, anchor) {
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect(), mw = 280, mh = m.offsetHeight || 380;
    const left = Math.min(r.left, window.innerWidth - mw - 12);
    let top = r.bottom + 6;
    if (top + mh > window.innerHeight - 8) top = Math.max(8, r.top - mh - 6);
    m.style.left = `${Math.max(8, left + window.scrollX)}px`;
    m.style.top = `${top + window.scrollY}px`;
    openMenu = m;
    m.querySelector('.cx-item')?.focus();
  }
  document.addEventListener('click', (e) => { if (openMenu && !openMenu.contains(e.target) && !e.target.closest('.cx-btn')) closeMenu(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

  CX.ui = {
    ICON,
    /* Small icon button that matches Claude's action row. */
    iconButton(label, scope) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'cx-btn'; b.dataset.cxScope = scope;
      b.setAttribute('aria-label', label); b.title = label; b.innerHTML = ICON.export;
      return b;
    },
    menu(anchor, ctx, onPick) {
      closeMenu();
      const m = document.createElement('div');
      m.className = 'cx-menu'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'ChatSave'); m.dir = t('dir');
      let whole = !!ctx.wholeChat;
      /* Items the user chose in the popup (Show in the Export menu); a group with none left is dropped. */
      const group = (cls, items, before = '') => {
        const on = items.filter((it) => !(ctx.hidden || []).includes(it.id) && (it.id !== 'publish-code' || ctx.hasCode));
        return on.length ? `<div class="${cls}">${before}${on.map((it) => `<button type="button" class="cx-item" data-id="${it.id}" title="${it.tip}">${it.icon || ''}<span>${it.label}</span></button>`).join('')}</div>` : '';
      };
      m.innerHTML = (ctx.scope === 'chat' ? '' : `<div class="cx-seg"><button type="button" data-whole="">${t('m_s_reply')}</button><button type="button" data-whole="1">${t('m_s_whole')}</button></div>`) +
        group('cx-tiles', TILES) + group('cx-quick', QUICK) +
        group('cx-pubrow', PUBLISH, `<i class="cx-fylo" title="Fylo.Host">${FYLO_MARK}</i><b>${t('b_publish')}</b>`) +
        `<label class="cx-switch"><span>${t('m_s_prompts')}</span><input type="checkbox" role="switch" data-opt="includePrompts" ${ctx.includePrompts ? 'checked' : ''}></label>`;
      const seg = [...m.querySelectorAll('[data-whole]')];
      const mark = () => seg.forEach((b) => b.setAttribute('aria-pressed', String(!!b.dataset.whole === whole)));
      mark();
      m.addEventListener('click', (e) => {
        const s = e.target.closest('[data-whole]');
        if (s) { whole = !!s.dataset.whole; mark(); chrome.storage.sync.set({ wholeChat: whole }); return; }
        const it = e.target.closest('.cx-item');
        if (!it) return;
        const includePrompts = m.querySelector('[data-opt="includePrompts"]').checked;
        closeMenu();
        onPick(it.dataset.id, { includePrompts, wholeChat: whole });
      });
      place(m, anchor);
    },
    /* This chat already has a live site: 'update' it, publish a 'new' one, or null if dismissed. */
    updateOrNew(anchor, url) {
      closeMenu();
      const m = document.createElement('div');
      m.className = 'cx-menu'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'ChatSave'); m.dir = t('dir');
      m.innerHTML = `<div class="cx-menu-head">${FYLO_MARK}<span></span></div><div class="cx-pick"><button type="button" class="cx-item" data-id="update" title="${t('m_updcode')}">${t('m_s_update')}</button><button type="button" class="cx-item" data-id="new" title="${t('m_asnew')}">${t('m_s_new')}</button></div>`;
      m.querySelector('.cx-menu-head span').textContent = url.replace(/^https?:\/\//, '');
      return new Promise((done) => {
        m.onclosed = () => done(null);
        m.addEventListener('click', (e) => { const it = e.target.closest('.cx-item'); if (it) { done(it.dataset.id); closeMenu(); } });
        place(m, anchor);
      });
    },
    /* The skeleton shown while a chat is read and its file is made. */
    loading(on) {
      document.querySelector('.cx-veil')?.remove();
      if (!on) return;
      const v = document.createElement('div');
      v.className = 'cx-veil'; v.dir = t('dir'); v.setAttribute('role', 'status');
      v.innerHTML = `<div class="cx-skel">${'<i class="cx-me"></i><i class="cx-ai"></i><i></i><i></i><i class="cx-end"></i>'.repeat(2)}<span></span></div>`;
      document.body.appendChild(v);
    },
    /* stay: no timer; it goes when closed, or when the next one replaces it. */
    toast(text, kind = 'info', action, stay) {
      if (typeof text !== 'string') text = (text && (text.message || text.error)) || t('p_wrong');
      let host = document.querySelector('.cx-toasts');
      if (!host) { host = document.createElement('div'); host.className = 'cx-toasts'; host.dir = t('dir'); document.body.appendChild(host); }
      const el = document.createElement('div');
      el.className = `cx-toast cx-${kind}`;
      el.append(document.createElement('span'));
      el.firstChild.textContent = text; // server and translated text: never parsed as HTML
      for (const a of [].concat(action || [])) { // a link { href }, or a button { run }
        const b = document.createElement(a.run ? 'button' : 'a');
        b.className = 'cx-act'; b.textContent = a.label;
        if (a.run) { b.type = 'button'; b.addEventListener('click', async () => { b.disabled = true; await a.run(); b.disabled = false; if (stay === 'ask') hide(); }); }
        else { b.href = a.href; b.target = '_blank'; b.rel = 'noopener'; }
        el.append(b);
      }
      host.appendChild(el);
      const hide = () => { el.classList.add('cx-out'); setTimeout(() => el.remove(), 300); };
      if (!stay) return void setTimeout(hide, action ? 9000 : 3500);
      const kindOf = stay === 'ask' ? 'cx-ask' : 'cx-stay'; // the rating question must not replace a published link
      host.querySelector(`.${kindOf}`)?.remove();
      el.classList.add(kindOf);
      const x = document.createElement('button');
      x.type = 'button'; x.className = 'cx-close'; x.textContent = '×'; x.title = t('t_close'); x.setAttribute('aria-label', x.title);
      x.addEventListener('click', hide);
      el.append(x);
    }
  };
})(globalThis);
