/* ChatSave — Grok "Build" projects: turn the project Grok hands out as a ZIP into files a static host can serve.
 * Build apps are TanStack Start: the ZIP has the finished browser build, but its HTML page is normally made by a
 * server. We add the page TanStack itself writes in "SPA mode", which starts the app in the browser. */
(function (g) {
  const CX = (g.CX = g.CX || {});
  const TEXT = /\.(html?|css|m?js|json|svg|txt|xml|webmanifest|md)$/i;

  /* shortcut: no ZIP64, fine until a project passes 4 GB or 65,535 files. */
  function unzip(buf) {
    const u = new Uint8Array(buf), d = new DataView(buf), files = new Map();
    let e = u.length - 22;
    while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error(CX.t('t_pubfail'));
    for (let p = d.getUint32(e + 16, true), n = d.getUint16(e + 10, true); n--;) {
      const method = d.getUint16(p + 10, true), size = d.getUint32(p + 20, true), nameLen = d.getUint16(p + 28, true), at = d.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nameLen));
      if (!name.endsWith('/')) files.set(name, () => {
        const start = at + 30 + d.getUint16(at + 26, true) + d.getUint16(at + 28, true), raw = new Blob([u.subarray(start, start + size)]);
        return method ? new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))) : new Response(raw);
      });
      p += 46 + nameLen + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
    }
    return files;
  }

  const base64 = (blob) => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1] || ''); f.onerror = no; f.readAsDataURL(blob); });

  const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  function shell(entry, css, title) {
    const src = JSON.stringify(entry).replace(/</g, '\\u003c');
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>${css.map((c) => `<link rel="stylesheet" href="${esc(c)}" data-precedence="default">`).join('')}</head><body>` +
      `<script>(self.$R=self.$R||{}).tsr=[];self.$_TSR={h(){this.hydrated=!0,this.c()},e(){this.streamEnded=!0,this.c()},c(){this.hydrated&&this.streamEnded&&(delete self.$_TSR,delete self.$R.tsr)},p(e){this.initialized?e():this.buffer.push(e)},buffer:[],` +
      `router:{manifest:{routes:{__root__:{preloads:[${src}],scripts:[{attrs:{type:"module",async:!0,src:${src}}}]}}},matches:[{i:"__root__#",u:Date.now(),s:"success",ssr:!0}]}};$_TSR.e()</script><script type="module" src="${esc(entry)}"></script></body></html>`; // not async: Fylo defers inline scripts, and only in-order modules wait for them
  }

  /* ZIP → [{path, content, encoding?}] ready for Fylo, or null when there is no web page in it. */
  CX.siteFromZip = async function (buf, title) {
    const zip = unzip(buf), names = [...zip.keys()];
    const built = '.vercel/output/static/';
    let base = [built, 'dist/', 'build/', 'out/', 'artifacts/'].find((b) => zip.has(b + 'index.html')) ?? (zip.has('index.html') && !zip.has('package.json') ? '' : null);
    const pages = [];
    if (base === null) {
      const mf = names.find((n) => /^\.vercel\/output\/functions\/.*tanstack-start-manifest[^/]*\.m?js$/.test(n));
      const manifest = mf ? await zip.get(mf)().text() : '';
      const entry = manifest.match(/\bsrc:\s*"(\/[^"]+\.js)"/)?.[1];
      if (!entry || !zip.has(built + entry.slice(1))) return null;
      base = built;
      const css = names.filter((n) => n.startsWith(`${built}assets/`) && n.endsWith('.css')).map((n) => n.slice(built.length - 1));
      const routes = [...manifest.matchAll(/^\s*"(\/[^"$]*)":\s*\{/gm)].map((m) => m[1]); // "/user/$id" has no fixed address
      const html = shell(entry, css, title);
      for (const r of new Set(['/', ...routes])) pages.push({ path: `${r.replace(/^\/|\/$/g, '')}/index.html`.replace(/^\//, ''), content: html });
    }
    const files = names.filter((n) => n.startsWith(base) && !/(^|\/)(\.|node_modules\/)|\.map$/.test(n.slice(base.length)));
    return [...pages, ...await Promise.all(files.map(async (n) => {
      const path = n.slice(base.length), r = zip.get(n)();
      return TEXT.test(path) ? { path, content: await r.text() } : { path, content: await base64(await r.blob()), encoding: 'base64' };
    }))];
  };

  /* The project behind the open Grok chat. Same request as Grok's own Download menu item. */
  CX.grokProject = async function () {
    const id = location.pathname.match(/\/c\/([0-9a-f-]{36})/i)?.[1];
    const r = await fetch(`/rest/app-chat/conversations/${id}/download-workspace`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (!r.ok) throw new Error(`Grok: ${r.status}`);
    const z = await fetch((await r.json()).downloadUrl, { credentials: 'include' });
    if (!z.ok) throw new Error(`Grok: ${z.status}`);
    return CX.siteFromZip(await z.arrayBuffer(), document.title.replace(/\s*-\s*Grok$/, ''));
  };
})(globalThis);
