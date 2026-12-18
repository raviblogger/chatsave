/* ChatSave — fills extension pages from _locales: [data-i18n] text (data-i18n-arg = $1),
   [data-i18n-ph] placeholders, [data-i18n-title] titles; sets lang and right-to-left. */
const t = (k, subs) => chrome.i18n.getMessage(k, subs) || k;
document.documentElement.lang = chrome.i18n.getUILanguage();
document.documentElement.dir = t('dir');
for (const e of document.querySelectorAll('[data-i18n]')) e.textContent = t(e.dataset.i18n, e.dataset.i18nArg ? [e.dataset.i18nArg] : undefined);
for (const e of document.querySelectorAll('[data-i18n-ph]')) e.placeholder = t(e.dataset.i18nPh);
for (const e of document.querySelectorAll('[data-i18n-title]')) e.title = t(e.dataset.i18nTitle);
