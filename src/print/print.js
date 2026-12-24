/* ChatSave — full preview: the chat as it will print, with downloads and Include switches.
   Opened with ?print=1 when a PDF needs the print window (scripts the PDF fonts can't draw). */
(async () => {
  const $ = (s) => document.querySelector(s);
  const q = new URLSearchParams(location.search);
  const id = q.get('id');
  const data = id && (await chrome.storage.session.get(id))[id];
  const f = $('#f');
  if (!data) { $('main').textContent = t('pr_nothing'); return; }
  addEventListener('pagehide', () => chrome.storage.session.remove(id)); // chats can be large; don't fill session storage

  const { conv, opts = {} } = data;
  const inc = { meta: $('#inc-meta'), user: $('#inc-user'), ai: $('#inc-ai') };
  inc.user.checked = opts.includePrompts !== false;
  document.title = conv.title;
  $('#title').textContent = conv.title;
  $('#src').textContent = conv.sourceName || conv.source;

  const view = () => ({ ...conv, messages: conv.messages.filter((m) => (m.role === 'user' ? inc.user : inc.ai).checked) });
  const o = () => ({ ...opts, includePrompts: true, includeMeta: inc.meta.checked });
  const render = () => new Promise((done) => {
    const v = view();
    $('#count').textContent = t('p_msgs', [String(v.messages.length)]);
    f.addEventListener('load', () => {
      const root = f.contentDocument.documentElement, fit = () => { f.style.height = root.scrollHeight + 'px'; };
      fit(); new ResizeObserver(() => requestAnimationFrame(fit)).observe(f.contentDocument.body); // late images grow the page; resizing on the next frame avoids "ResizeObserver loop" errors
      done();
    }, { once: true });
    f.srcdoc = CX.exportHtml(v, { ...o(), theme: 'light', chrome: false, paper: true });
  });
  for (const c of Object.values(inc)) c.addEventListener('change', () => {
    if (!inc.user.checked && !inc.ai.checked) c.checked = true; // keep at least one side of the chat
    render();
  });

  const name = (ext) => CX.filename(conv, ext, opts.filenamePattern);
  const run = {
    print: () => { f.contentWindow.focus(); f.contentWindow.print(); },
    pdf: async () => {
      const blob = await CX.exportPdf(view(), o());
      if (blob) return CX.download(name('pdf'), blob);
      run.print(); // text the PDF fonts can't draw: Chrome's print window has every font
    },
    docx: () => CX.download(name('docx'), CX.exportDocx(view(), o())),
    md: () => CX.download(name('md'), CX.exportMarkdown(view(), o())),
    txt: () => CX.download(name('txt'), CX.exportText(view(), o())),
    json: () => CX.download(name('json'), CX.exportJson(view(), o())),
    html: () => CX.download(name('html'), CX.exportHtml(view(), { ...o(), noindex: false }))
  };
  for (const b of document.querySelectorAll('[data-f]')) b.addEventListener('click', () => run[b.dataset.f]());

  await render();
  if (q.get('print')) setTimeout(run.print, 300);
})();
