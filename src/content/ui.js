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
    globe: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 4 10 15 15 0 0 1-4 10 15 15 0 0 1-4-10 15 15 0 0 1 4-10z"/></svg>',
    notion: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8v8M8 8l8 8M16 8v8" stroke-linecap="round"/></svg>',
    publish: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4M6 10l6-6 6 6"/><path d="M4 20h16"/></svg>'
  };

  /* fylo.host's favicon mark (from the fylo.host header logo), drawn inline: no network request. */
  const FYLO_MARK = '<svg width="18" height="18" viewBox="8 8 48 48" aria-hidden="true"><rect x="8" y="8" width="48" height="48" rx="11" fill="#4F46E5"/><path transform="translate(19.1 42.95) scale(0.3)" d="M7.4 0.0V-73.0H26.0V0.0ZM24.0 -28.3V-43.5H51.1V-28.3ZM24.0 -57.8V-73.0H52.2V-57.8Z" fill="#FFFFFF" opacity="0.2"/><path transform="translate(23.6 42.95) scale(0.3)" d="M7.4 0.0V-73.0H26.0V0.0ZM24.0 -28.3V-43.5H51.1V-28.3ZM24.0 -57.8V-73.0H52.2V-57.8Z" fill="#FFFFFF" opacity="0.42"/><path transform="translate(28.1 42.95) scale(0.3)" d="M7.4 0.0V-73.0H26.0V0.0ZM24.0 -28.3V-43.5H51.1V-28.3ZM24.0 -57.8V-73.0H52.2V-57.8Z" fill="#FFFFFF"/></svg>';

  const ITEMS = [
    { id: 'md', label: t('m_md'), icon: ICON.md },
    { id: 'copy-md', label: t('m_copy'), icon: ICON.copy },
    { id: 'docx', label: t('m_docx'), icon: ICON.doc },
    { id: 'pdf', label: t('m_pdf'), icon: ICON.pdf },
    { id: 'html', label: t('m_html'), icon: ICON.html },
    { id: 'txt', label: t('m_txt'), icon: ICON.txt },
    { id: 'json', label: t('m_json'), icon: ICON.json },
    { sep: true },
    { id: 'notion', label: t('m_notion'), icon: ICON.notion },
    { id: 'publish-page', label: t('m_pubpage'), icon: ICON.globe, fylo: true },
    { id: 'publish-code', label: t('m_pubcode'), icon: ICON.publish, fylo: true, when: 'hasCode' }
  ];

  const UPDATE_LABEL = { 'publish-page': t('m_updpage'), 'publish-code': t('m_updcode') };

  let openMenu = null;
  function closeMenu() { if (openMenu) { openMenu.remove(); openMenu = null; } }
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
      m.className = 'cx-menu'; m.setAttribute('role', 'menu'); m.dir = t('dir');
      /* Items the user chose in the popup (Show in the Export menu), minus a separator with nothing on one side. */
      const items = ITEMS.filter((it) => (!it.when || ctx[it.when]) && !(ctx.hidden || []).includes(it.id))
        .filter((it, i, a) => !it.sep || (i > 0 && i < a.length - 1));
      const head = (whole) => (whole ? t('m_head_chat') : t('m_head_reply')) + (ctx.site ? ` · ${ctx.site}` : '');
      m.innerHTML = `<div class="cx-menu-head">${head(ctx.scope === 'chat' || ctx.wholeChat)}</div>` +
        items.map((it) => it.sep
          ? '<div class="cx-sep"></div>'
          : `<button type="button" role="menuitem" class="cx-item" data-id="${it.id}">${it.icon}${ctx.update?.[it.id] ? `<span data-pub="${it.label}">${UPDATE_LABEL[it.id]}</span>` : `<span>${it.label}</span>`}${it.fylo ? `<i class="cx-fylo" title="Fylo.Host">${FYLO_MARK}</i>` : ''}</button>`).join('') +
        `<button type="button" class="cx-preview" data-id="preview">${t('pv_open')}<span aria-hidden="true">→</span></button>` +
        `<div class="cx-menu-foot">${ctx.scope === 'chat' ? '' : `<label><input type="checkbox" data-opt="wholeChat" ${ctx.wholeChat ? 'checked' : ''}> ${t('m_head_chat')}</label>`}<label><input type="checkbox" data-opt="includePrompts" ${ctx.includePrompts ? 'checked' : ''}> ${t('m_prompts')}</label>` +
        (items.some((it) => ctx.update?.[it.id]) ? `<label><input type="checkbox" data-opt="asNew"> ${t('m_asnew')}</label>` : '') + '</div>';
      m.addEventListener('change', (e) => { // "Publish as a new site" turns the Update items back into Publish
        if (e.target.dataset.opt === 'wholeChat') { m.querySelector('.cx-menu-head').textContent = head(e.target.checked); chrome.storage.sync.set({ wholeChat: e.target.checked }); }
        if (e.target.dataset.opt === 'asNew') for (const s of m.querySelectorAll('[data-pub]')) s.textContent = e.target.checked ? s.dataset.pub : UPDATE_LABEL[s.closest('.cx-item').dataset.id];
      });
      m.addEventListener('click', (e) => {
        const it = e.target.closest('.cx-item, .cx-preview');
        if (!it) return;
        const includePrompts = m.querySelector('[data-opt="includePrompts"]').checked;
        const asNew = !!m.querySelector('[data-opt="asNew"]')?.checked;
        closeMenu();
        const wholeChat = !!m.querySelector('[data-opt="wholeChat"]')?.checked;
        onPick(it.dataset.id, { includePrompts, asNew, wholeChat });
      });
      document.body.appendChild(m);
      const r = anchor.getBoundingClientRect();
      const mw = 280, mh = m.offsetHeight || 380;
      let left = Math.min(r.left, window.innerWidth - mw - 12);
      let top = r.bottom + 6;
      if (top + mh > window.innerHeight - 8) top = Math.max(8, r.top - mh - 6);
      m.style.left = `${Math.max(8, left + window.scrollX)}px`;
      m.style.top = `${top + window.scrollY}px`;
      openMenu = m;
      m.querySelector('.cx-item')?.focus();
    },
    toast(text, kind = 'info', action) {
      if (typeof text !== 'string') text = (text && (text.message || text.error)) || t('p_wrong');
      let host = document.querySelector('.cx-toasts');
      if (!host) { host = document.createElement('div'); host.className = 'cx-toasts'; host.dir = t('dir'); document.body.appendChild(host); }
      const el = document.createElement('div');
      el.className = `cx-toast cx-${kind}`;
      el.innerHTML = `<span></span>${[].concat(action || []).map((a) => `<a href="${a.href}" target="_blank" rel="noopener"></a>`).join('')}`;
      el.firstChild.textContent = text; // server and translated text: never parsed as HTML
      [].concat(action || []).forEach((a, i) => { el.querySelectorAll('a')[i].textContent = a.label; });
      host.appendChild(el);
      setTimeout(() => { el.classList.add('cx-out'); setTimeout(() => el.remove(), 300); }, action ? 9000 : 3500);
    }
  };
})(globalThis);
