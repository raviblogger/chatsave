/* ChatSave — Gemini only, runs in the page itself (manifest "world": "MAIN"). Canvas code sits in a Monaco editor that keeps
 * just the visible lines in the page. On "cx-code", copy each editor's whole text to data-cx-code, where content scripts can read it. */
document.addEventListener('cx-code', () => {
  for (const ed of window.monaco?.editor?.getEditors?.() || []) {
    const box = ed.getContainerDomNode?.().closest('xap-code-editor');
    if (box) box.dataset.cxCode = ed.getValue();
  }
});
