"""Build _locales/<code>/messages.json from i18n/<code>.txt (key=text lines) and check each against en."""
import json, os, re, sys
SRC = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(SRC, '..', '..', '_locales')
LOCALES = 'en ar am bg bn ca cs da de el es es_419 et fa fi fil fr gu he hi hr hu id it ja kn ko lt lv ml mr ms nl no pl pt_BR pt_PT ro ru sk sl sr sv sw ta te th tr uk vi zh_CN zh_TW'.split()
def load(code):
    d = {}
    for ln in open(f'{SRC}/{code}.txt', encoding='utf-8'):
        ln = ln.rstrip('\n')
        if ln.strip(): k, v = ln.split('=', 1); d[k.strip()] = v.strip()
    return d
en = load('en'); bad = 0; done = []
SAME = {'p_pdf', 'p_json', 'p_md', 'p_word'}  # product names: English text when a locale leaves them out
for code in LOCALES:
    if not os.path.exists(f'{SRC}/{code}.txt'): continue
    d = load(code); errs = []
    for k in SAME: d.setdefault(k, en[k])
    if set(d) != set(en): errs.append(f'keys missing {sorted(set(en)-set(d))} extra {sorted(set(d)-set(en))}')
    for k, v in d.items():
        if k not in en: continue
        if sorted(re.findall(r'\$\d', v)) != sorted(re.findall(r'\$\d', en[k])): errs.append(f'{k}: placeholders')
        for tok in ['{title}', '{date}', '{time}', '{source}', 'Fylo', 'Notion', 'ChatSave']:
            if tok in en[k] and tok not in v: errs.append(f'{k}: lost {tok}')
    if len(d.get('extName', '')) > 75: errs.append(f'extName {len(d["extName"])} > 75')
    if len(d.get('extDesc', '')) > 132: errs.append(f'extDesc {len(d["extDesc"])} > 132')
    if errs: bad += 1; print(code, 'ERR', errs[:6]); continue
    os.makedirs(f'{OUT}/{code}', exist_ok=True)
    msgs = {k: {'message': d[k]} for k in en}
    msgs['dir'] = {'message': 'rtl' if code in ('ar', 'he', 'fa') else 'ltr'}  # text direction of this locale's own text
    json.dump(msgs, open(f'{OUT}/{code}/messages.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    done.append(code)
print(len(done), 'locales ok', '' if not bad else f'{bad} with errors')
sys.exit(1 if bad else 0)
