/* ChatSave — Qwen only, runs in the page itself (manifest "world": "MAIN"). Qwen's code editor keeps just the visible
 * lines in the page; the whole text is on the block's React data, which content scripts can't see. On "cx-code",
 * copy it to data-cx-code, where they can. */
document.addEventListener('cx-code', () => {
  for (const pre of document.querySelectorAll('pre.qwen-markdown-code')) {
    let fiber = pre[Object.keys(pre).find((k) => k.startsWith('__reactFiber'))], code = '';
    for (let i = 0; fiber && i < 6; i++, fiber = fiber.return) {
      for (const f of [fiber, fiber.alternate]) { // React keeps two copies; one can be a render behind
        const t = f?.memoizedProps?.token?.text;
        if (typeof t === 'string' && t.length > code.length) code = t;
      }
    }
    if (code && pre.dataset.cxCode !== code) pre.dataset.cxCode = code;
  }
});
