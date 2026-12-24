/* ChatSave — PDF straight to a file with pdfmake (lib/, loaded only when a PDF is made).
 * Same look as the print layout in html.js. Text the bundled fonts can't draw (CJK,
 * Arabic, Indic scripts…) returns null, and the caller uses the print window instead,
 * where Chrome has every font and shapes those scripts properly.
 */
(function (g) {
  const CX = (g.CX = g.CX || {});
  const C = { fg: '#111827', muted: '#6B7280', faint: '#9CA3AF', border: '#E5E7EB', tint: '#F3F4F6', accent: '#4F46E5', codeBg: '#111827', codeFg: '#E5E7EB' };
  // Emoji aren't in Roboto; drop them rather than print empty boxes.
  const EMOJI = /[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}\uFE0E\uFE0F\u200D\u20E3]/gu;
  const clean = (s) => String(s ?? '').replace(EMOJI, '');

  async function lib() {
    if (!g.pdfMake?.createPdf) await import(chrome.runtime.getURL('lib/pdfmake.min.js'));
    if (!g.CX_PDF_FONTS) await import(chrome.runtime.getURL('lib/pdf-fonts.js'));
    return [g.pdfMake, g.CX_PDF_FONTS];
  }

  function inl(inlines, F) {
    return (inlines || []).map((i) => {
      const text = clean(i.v);
      switch (i.t) {
        case 'strong': return { text, bold: true };
        case 'em': return { text, italics: true };
        case 'del': return { text, decoration: 'lineThrough' };
        case 'code': return { text, font: 'Mono', fontSize: 8.5, background: C.tint };
        case 'link': return { text, link: i.href, color: C.accent };
        case 'br': return '\n';
        default: return text;
      }
    });
  }

  function codeBox(label, code) {
    return {
      // One cell, so the label can't be left alone at a page bottom while the code starts on the next page.
      table: { widths: ['*'], body: [[{ fillColor: C.codeBg, margin: [7, 4, 7, 6], stack: [
        { text: clean(label), fontSize: 7, color: C.faint, margin: [0, 0, 0, 3] },
        { text: clean(code).replace(/\n$/, ''), font: 'Mono', fontSize: 7.8, lineHeight: 1.25, color: C.codeFg, preserveLeadingSpaces: true }
      ] }]] },
      layout: 'noBorders', margin: [0, 2, 0, 7]
    };
  }

  function block(b) {
    switch (b.type) {
      case 'heading': return { text: inl(b.inlines), bold: true, fontSize: [14, 12.5, 11, 10.5][Math.min(3, Math.max(0, b.level - 1))], margin: [0, 6, 0, 3] };
      case 'paragraph': return { text: inl(b.inlines), margin: [0, 0, 0, 6] };
      case 'quote': return { table: { widths: ['*'], body: [[{ text: inl(b.inlines), fillColor: C.tint, margin: [7, 4, 7, 4] }]] },
        layout: { hLineWidth: () => 0, vLineWidth: (i) => (i === 0 ? 2 : 0), vLineColor: () => C.accent }, margin: [0, 0, 0, 6] };
      case 'list': {
        // Drawn by hand: pdfmake's own lists can't mix numbers and bullets.
        const wide = 7 + 5.3 * String(Math.max(...b.items.map((it) => it.n || 0))).length;
        return { stack: b.items.map((it) => ({ columns: [{ width: it.n ? wide : 10, text: it.n ? `${it.n}.` : '•' }, { width: '*', text: inl(it.inlines) }], margin: [(it.depth || 0) * 14, 1, 0, 1] })), margin: [0, 0, 0, 6] };
      }
      case 'code': return codeBox(b.filename || b.lang || 'code', b.code);
      case 'table': {
        const n = b.header.length;
        const row = (cells, head) => Array.from({ length: n }, (_, i) => ({ text: inl(cells[i] || []), bold: head, fillColor: head ? C.tint : null, margin: [4, 3, 4, 3] }));
        return { table: { headerRows: 1, widths: Array(n).fill('*'), body: [row(b.header, true), ...b.rows.map((r) => row(r, false))] },
          layout: { hLineColor: () => C.border, vLineColor: () => C.border, hLineWidth: () => 0.5, vLineWidth: () => 0.5 }, fontSize: 8.5, margin: [0, 0, 0, 7] };
      }
      // Images are embedded as data: URLs before export (main.js); one that couldn't be fetched shows its name.
      case 'image': return /^data:image\/(png|jpe?g);/i.test(b.src || '') ? { image: b.src, fit: [460, 360], margin: [0, 0, 0, 6] } : { text: `[${clean(b.alt) || 'Image'}]`, italics: true, color: C.muted, margin: [0, 0, 0, 6] };
      case 'rule': return { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 470, y2: 0, lineWidth: 0.5, lineColor: C.border }], margin: [0, 4, 0, 8] };
      case 'artifact': return b.code ? codeBox(`${b.title || 'Artifact'}${b.lang ? ' · ' + b.lang : ''}`, b.code)
        : { text: `${clean(b.title || 'Artifact')}${b.kind ? ' · ' + clean(b.kind) : ''}`, italics: true, color: C.muted, margin: [0, 0, 0, 6] };
      default: return null;
    }
  }

  /* All text that will be drawn, split by font, to check the fonts cover it. */
  function texts(conv) {
    const out = { text: [conv.title, conv.sourceName || conv.source || ''], mono: [] };
    const add = (inlines) => (inlines || []).forEach((i) => out[i.t === 'code' ? 'mono' : 'text'].push(i.v || ''));
    for (const m of conv.messages) for (const b of m.blocks) {
      if (b.type === 'code' || (b.type === 'artifact' && b.code)) { out.mono.push(b.code); out.text.push(b.title || b.lang || b.filename || ''); }
      else if (b.type === 'list') b.items.forEach((it) => add(it.inlines || it));
      else if (b.type === 'table') [b.header, ...b.rows].forEach((r) => r.forEach(add));
      else if (b.type === 'image') out.text.push(b.alt || '');
      else add(b.inlines);
    }
    return { text: clean(out.text.join('\n')), mono: clean(out.mono.join('\n')) };
  }

  // Same icons as the preview: person on indigo for you; the site's favicon (or a sparkle) for the AI.
  const AV_USER = `<svg width="13" height="13" viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="${C.accent}"/><g transform="translate(5.5 5.5) scale(0.54)" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></g></svg>`;
  const AV_AI = `<svg width="13" height="13" viewBox="0 0 24 24"><rect x="0.5" y="0.5" width="23" height="23" rx="6" fill="${C.tint}" stroke="${C.border}"/><g transform="translate(5.5 5.5) scale(0.54)" fill="none" stroke="${C.fg}" stroke-width="2.4" stroke-linejoin="round"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></g></svg>`;
  const avatar = (user, icon) => user ? { width: 14, svg: AV_USER } : /^data:image\/png;/.test(icon || '') ? { width: 14, image: icon, fit: [13, 13] } : { width: 14, svg: AV_AI };

  const when = (t) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  function docDefinition(conv, opts) {
    const msgs = conv.messages.filter((m) => opts.includePrompts !== false || m.role !== 'user');
    const src = conv.sourceName || conv.source;
    const line = () => ({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 0.6, lineColor: C.border }] }); // new each time: pdfmake moves the object it draws
    const content = [];
    if (opts.includeMeta !== false) {
      const date = new Date(conv.exportedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
      content.push({ text: clean(conv.title), fontSize: 18, bold: true, margin: [0, 0, 0, 5] },
        { text: [clean(src), conv.model, `${conv.messages.length} messages`, date].filter(Boolean).join('  ·  '), fontSize: 8.5, color: C.muted },
        conv.url ? { text: conv.url, link: conv.url, fontSize: 8, color: C.muted, margin: [0, 2, 0, 0] } : '',
        { ...line(), margin: [0, 8, 0, 0] });
    }
    msgs.forEach((m, i) => {
      const user = m.role === 'user';
      const body = m.blocks.map(block).filter(Boolean);
      if (i === msgs.length - 1 && body.at(-1)?.margin) body.at(-1).margin[3] = 0; // the space after the very last line can spill onto an empty page
      content.push({
        unbreakable: false, margin: [0, 9, 0, 0],
        stack: [
          { columns: [
            avatar(user, conv.icon),
            { width: '*', text: user ? 'You' : clean(src), bold: true, fontSize: 9.5, margin: [5, 1, 0, 0] },
            m.time ? { width: 'auto', text: when(m.time), fontSize: 7.5, color: C.faint, margin: [0, 2, 0, 0] } : ''
          ], margin: [0, 0, 0, 4] },
          user
            ? { table: { widths: ['*'], body: [[{ stack: body, fillColor: C.tint, margin: [7, 5, 7, 0] }]] }, layout: 'noBorders', margin: [19, 0, 0, 0] }
            : { stack: body, margin: [19, 0, 0, 0] }
        ]
      });
      if (i < msgs.length - 1) content.push({ ...line(), margin: [0, 6, 0, 0] });
    });
    return {
      pageSize: 'A4', pageMargins: [40, 40, 40, 46],
      info: { title: conv.title, creator: 'ChatSave', producer: 'ChatSave' },
      defaultStyle: { font: 'Roboto', fontSize: 9.5, lineHeight: 1.3, color: C.fg },
      footer: (page, pages) => ({ columns: [
        { text: 'Exported with ChatSave', fontSize: 7.5, color: C.faint },
        { text: `${page} / ${pages}`, fontSize: 7.5, color: C.faint, alignment: 'right' }
      ], margin: [40, 16, 40, 0] }),
      content
    };
  }

  /* Resolves to a PDF Blob, or null when the chat has text the bundled fonts can't draw. */
  CX.exportPdf = async function (conv, opts = {}) {
    const [pdfMake, F] = await lib();
    const t = texts(conv);
    if (F.text.test(t.text) || F.mono.test(t.mono)) return null;
    const fonts = {
      Roboto: { normal: 'Roboto-Regular.ttf', bold: 'Roboto-Medium.ttf', italics: 'Roboto-Italic.ttf', bolditalics: 'Roboto-MediumItalic.ttf' },
      Mono: { normal: 'Mono.ttf', bold: 'Mono.ttf', italics: 'Mono.ttf', bolditalics: 'Mono.ttf' }
    };
    return new Promise((resolve) => pdfMake.createPdf(docDefinition(conv, opts), null, fonts, F.vfs).getBlob(resolve));
  };
})(globalThis);
