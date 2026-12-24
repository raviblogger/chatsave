/* ChatSave — background service worker.
 * Owns everything that needs a privileged context: the Fylo OAuth flow and
 * token storage, calls to the Fylo API, the print tab for PDF, and a fallback
 * download path. Exports themselves never come through here.
 */

import { notion } from './notion.js';
import '../shared/zip.js';

const FYLO = 'https://fylo.host';
const REDIRECT = chrome.identity.getRedirectURL(); // https://<ext-id>.chromiumapp.org/
const CLIENT_NAME = 'ChatSave (browser extension)';
const t = (k) => chrome.i18n.getMessage(k) || k;

const REVIEWS = 'https://chromewebstore.google.com/detail/lgoepfbmaagccnbdbkgfgccienacnhma/reviews';

/* ---------- storage ---------- */
const store = {
  async get(k, d) { const v = (await chrome.storage.local.get(k))[k]; return v === undefined ? d : v; },
  set(obj) { return chrome.storage.local.set(obj); },
  remove(k) { return chrome.storage.local.remove(k); }
};

/* ---------- OAuth 2.1 against Fylo ---------- */
async function metadata() {
  const cached = await store.get('fylo.meta');
  if (cached && cached.fetchedAt > Date.now() - 86_400_000) return cached;
  let meta;
  try {
    const r = await fetch(`${FYLO}/.well-known/oauth-authorization-server`);
    if (r.ok) meta = await r.json();
  } catch (_) {}
  meta = meta || {};
  meta.authorization_endpoint ||= `${FYLO}/oauth/authorize`;
  meta.token_endpoint ||= `${FYLO}/oauth/token`;
  meta.registration_endpoint ||= `${FYLO}/oauth/register`;
  meta.revocation_endpoint ||= `${FYLO}/oauth/revoke`;
  meta.fetchedAt = Date.now();
  await store.set({ 'fylo.meta': meta });
  return meta;
}

async function clientId(meta) {
  const existing = await store.get('fylo.client');
  if (existing?.client_id && existing.redirect === REDIRECT) return existing.client_id;
  const r = await fetch(meta.registration_endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_name: CLIENT_NAME,
      redirect_uris: [REDIRECT],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      client_uri: 'https://fylo.host',
      software_id: 'chatsave'
    })
  });
  if (!r.ok) throw new Error(`Fylo did not accept the app registration (${r.status})`);
  const j = await r.json();
  await store.set({ 'fylo.client': { client_id: j.client_id, redirect: REDIRECT } });
  return j.client_id;
}

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function pkce() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  return { verifier, challenge };
}

async function connect() {
  const meta = await metadata();
  const cid = await clientId(meta);
  const { verifier, challenge } = await pkce();
  const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
  const u = new URL(meta.authorization_endpoint);
  u.search = new URLSearchParams({
    response_type: 'code', client_id: cid, redirect_uri: REDIRECT, state,
    code_challenge: challenge, code_challenge_method: 'S256', scope: 'sites:write'
  }).toString();
  const back = await chrome.identity.launchWebAuthFlow({ url: u.toString(), interactive: true });
  const q = new URL(back).searchParams;
  if (q.get('state') !== state) throw new Error(t('e_signin'));
  if (q.get('error')) throw new Error(q.get('error_description') || q.get('error'));
  const code = q.get('code');
  const r = await fetch(meta.token_endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, client_id: cid, code_verifier: verifier })
  });
  if (!r.ok) throw new Error(`Could not finish sign-in (${r.status})`);
  await saveTokens(await r.json());
  const me = await api('GET', '/api/v1/me').catch(() => null);
  await store.set({ 'fylo.me': me });
  return me;
}

async function saveTokens(t) {
  await store.set({ 'fylo.tokens': { access: t.access_token, refresh: t.refresh_token || null, exp: Date.now() + ((t.expires_in || 3600) - 60) * 1000 } });
}

async function accessToken() {
  const t = await store.get('fylo.tokens');
  if (!t) return null;
  if (t.exp > Date.now()) return t.access;
  if (!t.refresh) return null;
  const meta = await metadata();
  const cid = (await store.get('fylo.client'))?.client_id;
  const r = await fetch(meta.token_endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t.refresh, client_id: cid })
  });
  if (!r.ok) { await disconnect(false); return null; }
  const j = await r.json();
  await saveTokens(j);
  return j.access_token;
}

async function disconnect(revoke = true) {
  if (revoke) {
    try {
      const t = await store.get('fylo.tokens'); const meta = await metadata(); const cid = (await store.get('fylo.client'))?.client_id;
      if (t?.refresh) await fetch(meta.revocation_endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: t.refresh, client_id: cid }) });
    } catch (_) {}
  }
  await store.remove(['fylo.tokens', 'fylo.me']);
}

/* ---------- Fylo API ---------- */
class ApiError extends Error { constructor(msg, status, code) { super(msg); this.status = status; this.code = code; } }

async function api(method, path, body) {
  const token = await accessToken();
  if (!token) throw new ApiError(t('e_not_connected'), 401, 'not_connected');
  const r = await fetch(FYLO + path, {
    method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'X-Fylo-Source': 'extension:chatsave' },
    body: body ? JSON.stringify(body) : undefined
  });
  return answer(r);
}

/* Fylo's JSON answer, or its error as an ApiError. */
async function answer(r) {
  const text = await r.text();
  let j = {}; try { j = JSON.parse(text); } catch (_) {}
  if (!r.ok) {
    /* Fylo may return {error:"..."}, {error:{code,message}}, {message}, or {code,message}. */
    const e = j.error && typeof j.error === 'object' ? j.error : j;
    const code = e.code || j.code || (r.status === 402 ? 'plan_limit' : r.status === 429 ? 'rate_limit' : r.status === 401 ? 'not_connected' : 'error');
    let msg = (typeof j.error === 'string' && j.error) || e.message || e.detail || j.message || '';
    if (!msg || typeof msg !== 'string') msg = code === 'plan_limit' ? t('e_plan') : code === 'rate_limit' ? t('e_rate') : `Fylo returned ${r.status}`;
    throw new ApiError(msg, r.status, code);
  }
  return j;
}

/* Chats are remembered as a SHA-256 of their address (origin + path, so ?query and
   #hash don't matter) plus what was published, so no browsing history is stored. */
async function siteKey(chatUrl, kind) {
  const u = new URL(chatUrl);
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${u.origin}${u.pathname}#${kind}`));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/* v1.0.4 keyed sites by the raw chat URL ("<url>#page"); move those to hashed keys so they keep updating. */
async function sites() {
  const map = await store.get('fylo.sites', {});
  const legacy = Object.keys(map).filter((k) => k.includes('://'));
  if (!legacy.length) return map;
  for (const k of legacy) {
    const i = k.lastIndexOf('#'), s = map[k];
    delete map[k];
    try {
      const nk = await siteKey(k.slice(0, i), k.slice(i + 1));
      if (!map[nk] || map[nk].at < s.at) map[nk] = s; // two raw URLs of one chat → keep the newest site
    } catch (_) {} // unparsable old key: drop it
  }
  await store.set({ 'fylo.sites': map });
  return map;
}

/* No account: the same upload the Fylo homepage uses. The link works for 30 minutes; projectId is what lets an account claim it. */
async function publishGuest(key, title, files) {
  const slug = String(title || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').slice(0, 30).replace(/^-+|-+$/g, '');
  const taken = /^(www|mail|ftp|admin|api|fylo|app|dev|test|staging|support|help|blog)$/; // names Fylo keeps for itself
  const name = slug.length < 3 || taken.test(slug) ? 'my-ai-site' : slug; // the file name becomes the subdomain
  const bytes = (f) => f.encoding === 'base64' ? Uint8Array.from(atob(f.content), (c) => c.charCodeAt(0)) : f.content;
  const form = new FormData();
  form.append('file', files.length === 1
    ? new File([files[0].content], `${name}.html`, { type: 'text/html' })
    : new File([CX.zip(files.map((f) => ({ name: f.path, data: bytes(f) })))], `${name}.zip`, { type: 'application/zip' }));
  const j = await answer(await fetch(`${FYLO}/api/upload`, { method: 'POST', headers: { 'X-Fylo-Source': 'extension:chatsave' }, body: form }));
  if (!j.url) throw new ApiError(typeof j.error === 'string' ? j.error : 'Published, but Fylo did not return a URL', 500, 'no_url');
  const until = Date.parse(j.expiresAt) || Date.now() + 30 * 60_000;
  const guests = Object.fromEntries(Object.entries(await store.get('fylo.guests', {})).filter(([, g]) => g.until > Date.now()));
  guests[key] = { project: j.projectId || null, url: j.url, title, until };
  await store.set({ 'fylo.guests': guests });
  return { ok: true, url: j.url, until, keep: !!j.projectId };
}

/* Move this chat's 30-minute link into the connected account. Null if there is none. */
async function claim(key) {
  const guests = await store.get('fylo.guests', {}), g = guests[key];
  if (!g?.project || g.until < Date.now()) return null;
  const s = await api('POST', '/api/v1/sites/claim', { project_id: g.project });
  if (!s.id) throw new ApiError(t('p_wrong'), 500, 'error');
  const site = { id: s.id, url: s.url || g.url, title: g.title, at: Date.now() };
  delete guests[key];
  await store.set({ 'fylo.guests': guests, 'fylo.sites': { ...(await sites()), [key]: site } });
  return site;
}

/* Publish (or update) a site. Re-publishing from the same chat keeps the URL unless `asNew`. */
async function publish({ chat, kind, title, files, asNew }) {
  const key = await siteKey(chat, kind);
  const map = await sites();
  if (!(await store.get('fylo.tokens'))) return publishGuest(key, title, files);
  const existing = asNew ? null : map[key] || await claim(key).catch(() => null); // not claimable any more: a new site below
  if (existing) map[key] = existing;
  let res, updated = false;
  if (existing?.id) {
    try { res = await api('PUT', `/api/v1/sites/${existing.id}`, { files }); updated = true; }
    catch (e) { if (e.status !== 404) throw e; } // site deleted on Fylo → create a fresh one
  }
  if (!res) res = await api('POST', '/api/v1/sites', { name: title, files });
  const site = res.site || res.project || res;
  const id = site.id || site.project_id || site.site_id || (updated ? existing.id : undefined);
  const sub = site.subdomain || site.slug;
  const url = site.url || site.public_url || (sub ? `https://${sub}.fylo.dev` : null) || (updated ? existing.url : null);
  if (!url) throw new ApiError('Published, but Fylo did not return a URL', 500, 'no_url');
  map[key] = { id, url, title, at: Date.now() };
  await store.set({ 'fylo.sites': map });
  /* AI Safe Mode (website part on): the PUT answers 202 {pending, preview_url}; the change waits for the owner's approval. */
  const pending = !!(site.pending || res.pending);
  return { ok: true, url, id, updated, pending, previewUrl: pending ? site.preview_url || res.preview_url || null : null };
}

/* ---------- preview tab (full preview; PDF prints from it) ---------- */
async function openPreview(conv, opts, print) {
  const id = `print-${Date.now()}`;
  await chrome.storage.session.set({ [id]: { conv, opts } });
  await chrome.tabs.create({ url: chrome.runtime.getURL(`src/print/print.html?id=${id}${print ? '&print=1' : ''}`), active: true });
  return { ok: true };
}

/* Guide page, first install only (not on updates). */
chrome.runtime.onInstalled.addListener((d) => {
  if (d.reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('src/welcome/welcome.html') });
});

/* ---------- messages ---------- */
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  (async () => {
    try {
      switch (msg?.type) {
        case 'preview': return reply(await openPreview(msg.conv, msg.opts, msg.print));
        case 'download': { await chrome.downloads.download({ url: msg.dataUrl, filename: msg.filename, saveAs: false }); return reply({ ok: true }); }
        case 'fylo.status': {
          const t = await store.get('fylo.tokens'); const me = await store.get('fylo.me');
          return reply({ connected: !!t, email: me?.email || me?.user?.email || null, plan: me?.plan || me?.user?.plan || null });
        }
        case 'fylo.connect': { const me = await connect(); return reply({ ok: true, email: me?.email || me?.user?.email || null }); }
        case 'fylo.disconnect': { await disconnect(); return reply({ ok: true }); }
        case 'fylo.publish': return reply(await publish(msg));
        case 'fylo.sites': return reply({ ok: true, sites: await sites() });
        case 'fylo.site': { // the live site each publish item would update for this chat (accounts only: a guest link can't be updated)
          const map = (await store.get('fylo.tokens')) ? await sites() : {};
          const url = async (kind) => map[await siteKey(msg.chat, kind)]?.url || null;
          return reply({ ok: true, update: { 'publish-page': await url('page'), 'publish-code': await url('code') } });
        }
        case 'fylo.keep': {
          if (!(await store.get('fylo.tokens'))) await connect();
          const site = await claim(await siteKey(msg.chat, msg.kind));
          return reply(site ? { ok: true, url: site.url } : { ok: false, error: t('t_expired') });
        }
        case 'rate.saved': { // ask on the 5th save, once 3 days have passed since the first; again 20 saves later; then never
          const r = { n: 0, at: 5, asked: 0, since: Date.now(), ...await store.get('rate', {}) };
          r.n++;
          const ask = r.asked < 2 && r.n >= r.at && Date.now() - r.since >= 3 * 86_400_000;
          if (ask) { r.asked++; r.at = r.n + 20; }
          await store.set({ rate: r });
          return reply({ ok: true, ask, n: r.n, url: REVIEWS });
        }
        case 'rate.done': { await store.set({ rate: { ...await store.get('rate', {}), asked: 2 } }); return reply({ ok: true }); }
        case 'notion.status': { const n = await store.get('notion', null); return reply({ connected: !!n?.token, parent: n?.parent || null, name: n?.name || null }); }
        case 'notion.connect': { const v = await notion.verify(msg.token); const pages = await notion.pages(msg.token); await store.set({ notion: { token: msg.token, name: v.name, parent: null } }); return reply({ ok: true, name: v.name, pages }); }
        case 'notion.pages': { const n = await store.get('notion'); if (!n?.token) throw new ApiError(t('e_notion_nc'), 401, 'not_connected'); return reply({ ok: true, pages: await notion.pages(n.token) }); }
        case 'notion.parent': { const n = await store.get('notion'); await store.set({ notion: { ...n, parent: msg.parent } }); return reply({ ok: true }); }
        case 'notion.disconnect': { await store.remove('notion'); return reply({ ok: true }); }
        case 'notion.export': {
          const n = await store.get('notion');
          if (!n?.token) return reply({ ok: false, code: 'not_connected', error: t('e_notion_token') });
          if (!n.parent?.id) return reply({ ok: false, code: 'no_parent', error: t('e_notion_parent') });
          const r = await notion.exportConversation(n.token, n.parent.id, msg.conv, msg.opts || {});
          return reply({ ok: true, ...r });
        }
        default: return reply({ ok: false, error: 'Unknown message' });
      }
    } catch (e) {
      reply({ ok: false, error: e.message, code: e.code || 'error' });
    }
  })();
  return true;
});
