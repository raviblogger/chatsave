/* ChatSave — full preview: the chat as it will print, with downloads and Include switches.
   Opened with ?print=1 from "Save as PDF", which also opens the print window. */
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
    f.addEventListener('load', () => { f.style.height = f.contentDocument.documentElement.scrollHeight + 'px'; done(); }, { once: true });
    f.srcdoc = CX.exportHtml(v, { ...o(), theme: 'light', chrome: false, paper: true });
  });
  for (const c of Object.values(inc)) c.addEventListener('change', () => {
    if (!inc.user.checked && !inc.ai.checked) c.checked = true; // keep at least one side of the chat
    render();
  });

  const name = (ext) => CX.filename(conv, ext, opts.filenamePattern);
  const run = {
    pdf: () => { f.contentWindow.focus(); f.contentWindow.print(); },
    docx: () => CX.download(name('docx'), CX.exportDocx(view(), o())),
    md: () => CX.download(name('md'), CX.exportMarkdown(view(), o())),
    txt: () => CX.download(name('txt'), CX.exportText(view(), o())),
    json: () => CX.download(name('json'), CX.exportJson(view(), o())),
    html: () => CX.download(name('html'), CX.exportHtml(view(), { ...o(), noindex: false }))
  };
  for (const b of document.querySelectorAll('[data-f]')) b.addEventListener('click', () => run[b.dataset.f]());

  await render();
  if (q.get('print')) setTimeout(run.pdf, 300);
})();
