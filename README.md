# ChatSave

**Website:** [chatsave.app](https://chatsave.app) · **Privacy:** [chatsave.app/privacy](https://chatsave.app/privacy.html) · **License:** MIT

Free, serverless Chrome extension (Manifest V3). Exports a chat from ChatGPT, Claude, Gemini, Grok, DeepSeek, Perplexity, Copilot, GitHub Copilot, Gemini Notebook, AI Studio, Kimi or Qwen — or a single reply — to Markdown, Word (.docx), PDF, HTML, text or JSON entirely in the browser, and syncs to Notion. Optionally publishes a chat as a web page, or the HTML code in a reply as a live site, on Fylo.Host: a 30-minute link without an account, or a kept site via OAuth.

No build step, no bundler, no server. Load the folder and go.

## Install (unpacked, for testing)

1. Chrome → `chrome://extensions` → turn on **Developer mode**.
2. **Load unpacked** → pick this folder.
3. Open any chat on a supported site.
   - Under each reply, a new **Export** icon appears beside **Copy**.
   - HTML code in a reply gets a **Publish** button.
   - The toolbar popup exports the current chat, holds settings, and connects Fylo.

Works in Edge and Brave the same way.

## What's in the box

```
manifest.json
src/shared/model.js         Conversation / Message / Block data model (platform-neutral)
src/shared/selectors.js     Every site's DOM selectors, in one place
src/shared/{i18n,sites,zip}.js   Translations, the supported-site list, ZIP writer
src/content/parser.js       DOM → model, driven by the platform entry from selectors.js
src/content/ui.js           Injected button, menu, toasts
src/content/content.css
src/content/main.js         Wiring: observe DOM, run exports, call background
src/content/{grok,copilot}.js        Site-specific code and file capture (copilot.js also covers Kimi)
src/content/{gemini,qwen}-page.js    Page-side helpers for Gemini and Qwen
src/export/{inline,markdown,text,json,html,docx,pdf,download}.js   docx.js = OOXML + tiny ZIP writer, no library
src/bg/notion.js            Notion sync (model → Notion blocks, batched appends)
src/bg/service-worker.js    Fylo OAuth 2.1 (PKCE + dynamic registration), publish API, print tab
src/print/print.{html,css,js}   Preview page; also prints text the PDF fonts can't draw
src/popup/popup.{html,css,js}
src/welcome/                Guide shown after install
lib/                        pdfmake and the PDF fonts
_locales/                   52 languages
icons/
```

Exporters consume the model, never the DOM, so a new site needs a `selectors` entry and a `content_scripts` match.

## Formats

| Format | How | Notes |
|---|---|---|
| Markdown | client | GFM tables, fenced code with language, nested lists |
| Copy as Markdown | client | clipboard |
| Word | client | Real `.docx` (OOXML written in JS, store-only ZIP). Title, headings, lists with restart numbering, code with shading, tables, hyperlinks. Verified with python-docx and LibreOffice. |
| Sync to Notion | Notion API | Connection token pasted in the popup; pick a parent page. Headings, lists, code (with language), quotes, tables, images (external), dividers. Batched 100 blocks per request. |
| PDF | client | Downloads directly (pdfmake). Text the bundled fonts can't draw (CJK, Arabic, Indic) opens the print page instead. No server. |
| HTML | client | Self-contained share page (same design as the Fylo publish). |
| Text / JSON | client | JSON includes the full block model. |
| Publish as web page | Fylo | Chat → `index.html` → `POST /api/v1/sites`. Re-publishing the same chat does `PUT /api/v1/sites/:id` so the URL stays. |
| Publish code as a live site | Fylo | Shown only when the reply contains an HTML code block or artifact code. |

Tool-use chips and thinking summaries are skipped, and any text Claude renders in stacked duplicate layers is collapsed. For whole-chat exports the extension first scrolls to the top until no more turns load, since Claude lazy-loads older messages.

## Fylo side — things to confirm before shipping

The background worker talks to Fylo exactly as an MCP client would, so most of this already exists. Check these:

1. **Dynamic registration** (`/oauth/register`) accepts a redirect URI of the form `https://<extension-id>.chromiumapp.org/` and `token_endpoint_auth_method: "none"`. The extension id is stable once published; while testing unpacked it changes per machine unless you pin a `key` in the manifest.
2. **Scope.** The flow requests `scope=sites:write`. If the server rejects unknown scopes, either add it or delete the `scope` line in `connect()`.
3. **`/api/v1/me`** — the popup reads `email` (or `user.email`) and `plan`. Adjust `fylo.status` in the worker if the field names differ.
4. **Site response shape.** `publish()` accepts `id | project_id | site_id`, `url | public_url`, `subdomain | slug`. Confirm what `POST /api/v1/sites` returns and trim the fallbacks.
5. **Replace is paid-only.** On the free plan the `PUT` returns `402 plan_limit`; the extension shows a "See plans" toast. Decide whether re-publishing a *chat page* should be allowed on free (it's the natural upgrade moment either way).
6. **Site cap.** Today each chat becomes its own site, so free users hit the site limit fast. The better long-term shape is one `chats` site per user with one folder per chat, which needs an "add/replace files without sweeping the rest" option on the API.
7. **Moderation.** Published pages go through `/api/upload`'s existing scan; nothing extra needed.
8. **`X-Fylo-Source: extension:chatsave`** is sent on every call so PostHog can split extension traffic.

## Sending me a DOM sample when something breaks

Open a chat, press F12 → Console, and paste:

```js
copy([...document.querySelectorAll('[data-testid="user-message"], .font-claude-message, .standard-markdown')].slice(-3).map(e => e.outerHTML.replace(/>[^<]{200,}</g, '>…<').slice(0, 4000)).join('\n\n=====\n\n'))
```

That copies the last three message elements (text trimmed) to the clipboard. Paste them into the chat and the selectors can be fixed precisely.

## Platform support

The 12 sites are ChatGPT, Claude, Gemini, Grok, DeepSeek, Perplexity, Copilot, GitHub Copilot, Gemini Notebook, AI Studio, Kimi and Qwen. If the buttons disappear on one of them, run the console snippet above and fix that site's entry in `src/shared/selectors.js`.

## When a site changes its DOM

Everything is in `src/shared/selectors.js`. Each key is a list of candidates tried in order. The three that matter most:

- `userMessage` / `assistantMessage` — how messages are found.
- `actionCopyButton` — where the Export button is inserted (as a sibling of Copy).

Open DevTools on a chat, inspect a reply, and add the new stable attribute (`data-testid`, `aria-label`) to the top of the relevant list. Prefer attributes over hashed class names; they survive restyles.

## Privacy copy for the store listing

> All files are made in your browser. A chat is sent somewhere only when you choose **Publish** (to Fylo.Host) or **Sync to Notion**.

## Roadmap

1. Message selection UI (checkboxes + Shift-click range) for partial exports.
2. Firefox build (MV3 with `browser_specific_settings`), Edge Add-ons listing.
