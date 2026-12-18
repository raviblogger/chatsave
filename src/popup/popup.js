const $ = (s) => document.querySelector(s);
const DEFAULTS = { includePrompts: true, theme: 'light', filenamePattern: '{title} - {date}', author: '', hiddenItems: [] };

function toast(text) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = text;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2500);
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function init() {
  /* tabs */
  const tabs = [...document.querySelectorAll('.tabs button')];
  for (const b of tabs) b.addEventListener('click', () => {
    for (const x of tabs) { x.setAttribute('aria-selected', String(x === b)); $(`#${x.dataset.tab}`).hidden = x !== b; }
  });

  /* settings */
  const s = await chrome.storage.sync.get(DEFAULTS);
  $('#includePrompts').checked = s.includePrompts;
  $('#theme').value = s.theme;
  $('#filenamePattern').value = s.filenamePattern;
  $('#author').value = s.author;
  for (const id of ['includePrompts', 'theme', 'filenamePattern', 'author']) {
    $(`#${id}`).addEventListener('change', (e) => chrome.storage.sync.set({ [id]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  }

  /* Which items the in-chat Export menu shows (at least one stays on). */
  const checks = [...document.querySelectorAll('#menuItems input')];
  for (const c of checks) {
    c.checked = !s.hiddenItems.includes(c.value);
    c.addEventListener('change', () => {
      if (!checks.some((x) => x.checked)) { c.checked = true; return toast(t('p_keep_one')); }
      chrome.storage.sync.set({ hiddenItems: checks.filter((x) => !x.checked).map((x) => x.value) });
    });
  }

  /* page state */
  const tab = await activeTab();
  /* Supported = whatever the manifest injects into; one source of truth. */
  const patterns = chrome.runtime.getManifest().content_scripts[0].matches.map((m) => new RegExp('^' + m.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')));
  const onClaude = patterns.some((re) => re.test(tab?.url || ''));
  let ping = null;
  if (onClaude) { try { ping = await chrome.tabs.sendMessage(tab.id, { type: 'ping' }); } catch (_) {} }
  const state = $('#state');
  if (!onClaude) { state.textContent = t('p_open_chat'); state.className = 'chip off'; }
  else if (!ping) { state.textContent = t('p_reload'); state.className = 'chip off'; }
  else if (!ping.messages) { state.textContent = t('p_no_msgs'); state.className = 'chip off'; }
  else { state.textContent = t('p_msgs', [String(ping.messages)]); state.className = 'chip ok'; }
  state.title = state.textContent;
  const canExport = !!(ping && ping.messages);
  const dg = $('#diag'); dg.hidden = !(onClaude && ping);
  dg.addEventListener('click', async () => { const r = await chrome.tabs.sendMessage(tab.id, { type: 'diag' }); await navigator.clipboard.writeText(r?.text || ''); toast(t('p_diag_done')); });
  document.querySelectorAll('#export .grid button').forEach((b) => {
    b.disabled = !canExport;
    b.addEventListener('click', async () => {
      b.disabled = true;
      await chrome.tabs.sendMessage(tab.id, { type: 'export', id: b.dataset.id, opts: { includePrompts: $('#includePrompts').checked } });
      b.disabled = false;
      if (b.dataset.id !== 'pdf') window.close();
    });
  });

  /* Supported sites grid (icons are the sites' own favicons) */
  const SITES = [['ChatGPT','chatgpt.com'],['Claude','claude.ai'],['Gemini','gemini.google.com'],['Grok','grok.com'],['DeepSeek','chat.deepseek.com'],['Perplexity','perplexity.ai'],['Copilot','copilot.microsoft.com'],['M365 Copilot','m365.cloud.microsoft'],['GitHub Copilot','github.com'],['NotebookLM','notebooklm.google.com'],['AI Studio','aistudio.google.com'],['Kimi','kimi.com'],['Qwen','chat.qwen.ai'],['Doubao','doubao.com'],['Yuanbao','yuanbao.tencent.com']];
  $('#sitesGrid').innerHTML = SITES.map(([n, h]) => `<a href="https://${h}" target="_blank" rel="noopener" title="${n}" aria-label="${n}"><img src="https://www.google.com/s2/favicons?domain=${h}&sz=64" alt="" width="18" height="18"></a>`).join('');

  /* Notion */
  await refreshNotion();
  $('#notionConnect').addEventListener('click', async () => {
    const token = $('#notionToken').value.trim();
    if (!token) return toast(t('p_paste_token'));
    $('#notionConnect').disabled = true;
    const r = await chrome.runtime.sendMessage({ type: 'notion.connect', token });
    $('#notionConnect').disabled = false;
    if (!r?.ok) return toast(r?.error || t('p_token_rejected'));
    if (!r.pages.length) toast(t('p_no_pages_yet'));
    await refreshNotion();
  });
  $('#notionDisconnect').addEventListener('click', async () => { await chrome.runtime.sendMessage({ type: 'notion.disconnect' }); await refreshNotion(); });
  $('#notionParent').addEventListener('change', async (e) => {
    const o = e.target.selectedOptions[0];
    await chrome.runtime.sendMessage({ type: 'notion.parent', parent: o.value ? { id: o.value, title: o.textContent } : null });
  });

  /* Fylo */
  await refreshFylo();
  $('#fyloBtn').addEventListener('click', async () => {
    const st = await chrome.runtime.sendMessage({ type: 'fylo.status' });
    $('#fyloBtn').disabled = true;
    const r = await chrome.runtime.sendMessage({ type: st.connected ? 'fylo.disconnect' : 'fylo.connect' });
    $('#fyloBtn').disabled = false;
    if (!r?.ok) toast(r?.error || t('p_wrong'));
    await refreshFylo();
  });
}

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const option = (value, text) => `<option value="${esc(value)}">${esc(text)}</option>`;

async function refreshNotion() {
  const st = await chrome.runtime.sendMessage({ type: 'notion.status' });
  $('#notionOff').hidden = !!st?.connected;
  $('#notionOn').hidden = !st?.connected;
  $('#notionChip').hidden = !st?.connected;
  if (!st?.connected) return;
  $('#notionWho').textContent = st.name || 'Notion';
  const sel = $('#notionParent');
  sel.innerHTML = option('', t('p_loading_pages'));
  const r = await chrome.runtime.sendMessage({ type: 'notion.pages' });
  const pages = r?.pages || [];
  sel.innerHTML = option('', t('p_choose_page')) + pages.map((p) => option(p.id, p.title)).join('');
  if (st.parent?.id) sel.value = st.parent.id;
  if (!pages.length) sel.innerHTML = option('', t('p_no_pages'));
}

async function refreshFylo() {
  const st = await chrome.runtime.sendMessage({ type: 'fylo.status' });
  const btn = $('#fyloBtn');
  $('#fyloChip').hidden = !st?.connected;
  $('#fyloWho').textContent = st?.connected ? (st.email || t('p_connected')) : t('p_not_connected');
  btn.textContent = t(st?.connected ? 'p_disconnect' : 'p_connect');
  btn.className = st?.connected ? '' : 'primary';
  if (!st?.connected) { $('#sites').innerHTML = ''; return; }
  const r = await chrome.runtime.sendMessage({ type: 'fylo.sites' });
  const list = Object.values(r?.sites || {}).sort((a, b) => b.at - a.at).slice(0, 5);
  $('#sites').innerHTML = list.map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener" title="${esc(x.title)}">${esc(x.url.replace(/^https?:\/\//, ''))}</a><time>${esc(new Date(x.at).toLocaleDateString(chrome.i18n.getUILanguage()))}</time></li>`).join('');
}

init();
