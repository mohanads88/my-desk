'use strict';
(() => {
const $ = s => document.querySelector(s), app = $('#app');
if (self !== top) { app.textContent = 'لا تعمل المنصة داخل صفحة أخرى، وذلك لحمايتك. يُرجى فتحها في نافذة مستقلة.'; return; }
if (!window.isSecureContext || !crypto.subtle) { app.textContent = 'تتطلب المنصة اتصالًا آمنًا (HTTPS).'; return; }

/* أدوات بناء الصفحة: كل النصوص تُدرج كنص خالص، فلا يمكن لأي محتوى مستورد أن يُنفَّذ */
const h = (tag, a, ...kids) => { const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a || {})) { if (v == null || v === false) continue; if (k === 'on') for (const [n, f] of Object.entries(v)) e.addEventListener(n, f); else if (k === 'css') for (const [n, x] of Object.entries(v)) e.style.setProperty(n, x); else if (k === 'value') e.value = v; else if (k === 'checked') e.checked = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat(9).filter(x => x != null && x !== false)); return e; };
const btn = (t, f, cls, extra) => h('button', { type: 'button', class: cls, on: { click: f }, ...extra }, t);
const toast = t => { const e = $('#toast'); e.textContent = t; clearTimeout(toast.t); toast.t = setTimeout(() => e.textContent = '', 4500); };
const uid = () => crypto.randomUUID();
const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const ym = () => today().slice(0, 7);
const addM = (m, n) => { let [y, k] = m.split('-').map(Number); k += n - 1; y += Math.floor(k / 12); k = ((k % 12) + 12) % 12; return `${y}-${String(k + 1).padStart(2, '0')}`; };
const MN = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const mName = m => MN[+m.slice(5) - 1], mFull = m => mName(m) + ' ' + m.slice(0, 4), dName = d => `${+d.slice(8)} ${mFull(d.slice(0, 7))}`;
const sum = (a, f) => Math.round(a.reduce((n, x) => n + (f(x) || 0), 0) * 100) / 100;
const lat = s => String(s).replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, c => c.charCodeAt(0) - 0x6F0).replace(/٫/g, '.').replace(/[٬،,]/g, '');
const num = v => { if (typeof v === 'number') return v; if (v == null || /%/.test(v)) return null; const s = lat(v).replace(/−/g, '-'), neg = /^\s*\(.*\)\s*$/.test(s), m = s.replace(/[^\d.\-]/g, '').match(/^-?\d+(\.\d+)?/); return m ? (neg ? -1 : 1) * +m[0] : null; };

const KIND = { cash: 'نقد وحسابات', invest: 'استثمارات', gold: 'ذهب ومعادن', estate: 'عقار', car: 'مركبة', owed: 'مبالغ لي عند الآخرين', other: 'أخرى' };
const DEBT = { personal: 'تمويل شخصي', estate: 'تمويل عقاري', car: 'تمويل مركبة', card: 'بطاقة ائتمانية', people: 'دين لشخص', other: 'أخرى' };
const CATS = ['السكن', 'الطعام', 'المواصلات', 'الفواتير', 'الصحة', 'التعليم', 'الأسرة', 'الهدايا والمناسبات', 'السفر', 'الترفيه', 'التسوق', 'الأقساط', 'الادخار', 'أخرى'], INC = ['الراتب', 'مكافأة', 'استثمار', 'دخل إضافي', 'أخرى'];
const blank = () => ({ v: 1, tx: [], assets: [], debts: [], fixed: [], budgets: {}, goals: [], snaps: {}, sheets: [], set: { lock: 5, hide: false, backup: null } });

let D = null, page = 'home', month = ym(), last = Date.now(), hiddenAt = 0, sheetIx = 0, filter = '';
const money = (n, cls) => { const s = D.set.hide ? '••••' : (n < 0 ? '−' : '') + nf.format(Math.abs(n)); return h('span', { class: 'm ' + (cls || '') }, h('i', { 'aria-label': 'ريال' }, '\u20C1'), s); };
const moneyT = n => D.set.hide ? '••••' : `\u2066\u20C1 ${nf.format(n)}\u2069`;
const net = () => sum(D.assets, x => x.value) - sum(D.debts, x => x.value);
const save = async msg => { if (D.assets.length || D.debts.length) D.snaps[ym()] = net(); render(); try { await Vault.save(D); if (msg) toast(msg); return true; } catch (e) {
  if (e.message === 'conflict') { alert('جرى تعديل الخزنة من نافذة أخرى، فلم يُحفظ هذا التغيير. ستُقفل هذه النافذة لتفتح أحدث نسخة.'); location.reload(); } else alert('تعذّر الحفظ في هذا المتصفح. يُرجى التحقق من توفر المساحة، وعدم استخدام التصفح الخاص.'); } };

/* القفل: إعادة تحميل الصفحة تمحو البيانات والمفتاح من الذاكرة */
const lock = async () => { if (!D) return; app.replaceChildren(); document.querySelectorAll('dialog').forEach(d => d.remove()); await Vault.idle(); location.reload(); };
for (const e of ['pointerdown', 'keydown', 'scroll', 'touchstart']) addEventListener(e, () => { if (D && Date.now() - last > D.set.lock * 6e4) lock(); else last = Date.now(); }, { passive: true, capture: true });
setInterval(() => { if (D && (Date.now() - last > D.set.lock * 6e4 || (document.hidden && hiddenAt && Date.now() - hiddenAt > 6e4))) lock(); }, 5000);
document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenAt = Date.now(); else { if (D && (Date.now() - hiddenAt > 6e4 || Date.now() - last > D.set.lock * 6e4)) lock(); hiddenAt = 0; } });
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });

/* ===== الدخول ===== */
const gate = (...k) => app.replaceChildren(h('div', { class: 'gate' }, h('div', { class: 'stack' }, h('img', { src: 'icon.svg', alt: '' }), ...k)));
const field = (label, attrs, hint) => { const i = h('input', attrs); return [h('label', {}, label, i, hint && h('span', { class: 'mute' }, hint)), i]; };
const busy = async (b, t, f) => { const o = b.textContent; b.disabled = true; b.textContent = t; try { await f(); } finally { b.disabled = false; b.textContent = o; } };
const form = (kids, submit, attrs) => h('form', { class: 'stack', ...attrs, on: { submit: e => { e.preventDefault(); submit(e); } } }, kids);
const enter = d => { D = { ...blank(), ...d, set: { ...blank().set, ...d.set } }; last = Date.now(); navigator.storage?.persist?.().catch(() => {}); render(); };

function setup() {
  const [l1, p1] = field('كلمة المرور الرئيسية', { type: 'password', autocomplete: 'new-password', required: true }, 'لا تقل عن 14 خانة، ويُفضّل أن تكون أربع كلمات لا رابط بينها.'), [l2, p2] = field('تأكيد كلمة المرور', { type: 'password', autocomplete: 'new-password', required: true });
  const er = h('p', { class: 'err', role: 'alert' }), b = h('button', { class: 'main' }, 'إنشاء الخزنة');
  gate(h('h1', {}, 'أنشئ خزنتك المالية'), h('p', { class: 'mute' }, 'تُشفَّر بياناتك داخل هذا المتصفح، ولا تُرسل إلى أي خادم. لا يستطيع أحد استعادة كلمة المرور نيابةً عنك.'),
    form([l1, l2, er, b], () => { const bad = Vault.check(p1.value) || (p1.value !== p2.value ? 'كلمتا المرور غير متطابقتين.' : ''); er.textContent = bad; if (bad) return;
      busy(b, 'جارٍ إنشاء المفاتيح…', async () => { const d = blank(); try { const c = await Vault.create(p1.value, d); showCode(c, () => enter(d)); } catch { er.textContent = 'تعذّر إنشاء الخزنة في هذا المتصفح. يُرجى إيقاف التصفح الخاص ثم المحاولة مرة أخرى.'; } }); }),
    btn('لديّ نسخة احتياطية', restore, 'link'));
}
function showCode(code, next) {
  const c = h('input', { type: 'checkbox' }), b = btn('فتح الخزنة', next, 'main', { disabled: true }); c.addEventListener('change', () => b.disabled = !c.checked);
  const parts = code.split('-');
  gate(h('h1', {}, 'احتفظ برمز الاستعادة'), h('p', {}, 'يفتح هذا الرمز خزنتك إذا نسيت كلمة المرور، ولن يظهر مرة أخرى. اكتبه على ورقة واحفظها في مكان آمن، ولا تصوّره بالهاتف.'),
    h('div', { class: 'code' }, parts.slice(0, 4).join('-'), h('br'), parts.slice(4).join('-')), h('label', { class: 'chk' }, c, 'دوّنت الرمز في مكان آمن، وأدرك أن فقدانه مع كلمة المرور يعني فقدان البيانات نهائيًا.'), b);
}
function unlock(useCode) {
  const [l, p] = useCode ? field('رمز الاستعادة', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', dir: 'ltr', required: true }) : field('كلمة المرور الرئيسية', { type: 'password', autocomplete: 'current-password', required: true });
  const er = h('p', { class: 'err', role: 'alert' }), b = h('button', { class: 'main' }, 'فتح الخزنة');
  const pk = !useCode && Vault.passkey && btn('الفتح ببصمة الجهاز', async () => { er.textContent = ''; try { enter(await Vault.unlockPasskey()); } catch { er.textContent = 'لم يكتمل التحقق بالبصمة. يمكنك استخدام كلمة المرور.'; } });
  gate(h('h1', {}, 'الخزنة مقفلة'), form([l, er, b, pk], () => busy(b, 'جارٍ التحقق…', async () => { er.textContent = ''; try { const s = p.value; const d = await (useCode ? Vault.unlockCode(s) : Vault.unlock(s)); enter(d); if (useCode) { page = 'vault'; render(); passDlg(s); } }
      catch { er.textContent = useCode ? 'الرمز غير صحيح. يُرجى مراجعة الخانات كلها.' : 'كلمة المرور غير صحيحة.'; p.select(); } })),
    h('div', { class: 'row' }, btn(useCode ? 'العودة إلى كلمة المرور' : 'نسيت كلمة المرور', () => unlock(!useCode), 'link'), btn('استعادة نسخة احتياطية', restore, 'link')));
  p.focus();
}
const pick = (accept, f) => { const i = h('input', { type: 'file', accept }); i.addEventListener('change', () => i.files[0] && f(i.files[0])); i.click(); };
const restore = () => pick('.khazna,application/json', async f => { if (await Vault.load() && !confirm('ستحل هذه النسخة محل الخزنة الموجودة في هذا الجهاز بالكامل. هل تريد المتابعة؟')) return;
  try { await Vault.restore(await f.text()); D = null; location.reload(); } catch (e) { alert(e.message === 'format' ? 'هذا الملف ليس نسخة احتياطية صالحة من المنصة.' : 'تعذّر حفظ النسخة في هذا المتصفح.'); } });

/* ===== النوافذ ===== */
function dlg(title, kids, wide) { const d = h('dialog', { class: wide && 'wide', on: { close: () => d.remove() } }, h('div', { class: 'row sp' }, h('h2', {}, title), btn('إغلاق', () => d.close(), 'link')), kids); document.body.append(d); d.showModal(); return d; }
/* نموذج عام: fields = [المفتاح، العنوان، النوع، الخيارات] */
function edit(title, fields, item, ok, del) {
  const ins = {}; const lab = fields.map(([k, t, ty, o]) => { let i;
    if (ty === 'sel') i = h('select', {}, Object.entries(o).map(([v, n]) => h('option', { value: v }, n)));
    else if (ty === 'list') { const id = 'l' + k; i = h('input', { list: id, required: true, maxlength: 80 }); ins[k] = i; i.value = item[k] ?? ''; return h('label', {}, t, i, h('datalist', { id }, o.map(v => h('option', { value: v })))); }
    else i = h('input', { type: ty === 'num' ? 'text' : ty, inputmode: ty === 'num' && 'decimal', required: !o?.opt, maxlength: 300, dir: ty === 'num' && 'ltr' });
    i.value = item[k] ?? (ty === 'sel' ? Object.keys(o)[0] : ''); ins[k] = i; return h('label', {}, t, i); });
  const er = h('p', { class: 'err', role: 'alert' });
  const d = dlg(title, form([lab, er, h('div', { class: 'row sp' }, h('button', { class: 'main' }, 'حفظ'), del && btn('حذف', () => { if (confirm('هل تريد حذف هذا العنصر؟')) { d.close(); del(); save('حُذف العنصر.'); } }, 'bad'))], () => {
    const v = {}; for (const [k, t, ty, o] of fields) { const s = ins[k].value.trim(); if (ty === 'num') { const n = s ? num(s) : null; if (s && (n == null || n < 0)) { er.textContent = `قيمة «${t}» غير صحيحة.`; return; } v[k] = n ?? 0; if (o?.max && n > o.max) { er.textContent = `أعلى قيمة في «${t}» هي ${o.max}.`; return; } } else v[k] = s; }
    d.close(); ok(v); save('حُفظ التغيير.'); }));
  return ins;
}
const up = (arr, item, v) => { if (item.id) Object.assign(item, v); else arr.push({ id: uid(), ...v }); };
const rm = (key, it) => it.id && (() => { D[key] = D[key].filter(x => x.id !== it.id); });
const known = t => [...new Set([...(t === 'in' ? INC : CATS), ...D.tx.filter(x => x.type === t).map(x => x.cat), ...(t === 'out' ? Object.keys(D.budgets) : [])])];
const txDlg = (type, it = {}) => edit(it.id ? 'تعديل الحركة' : type === 'in' ? 'إضافة دخل' : 'إضافة مصروف', [['amount', 'المبلغ', 'num'], ['cat', 'التصنيف', 'list', known(type)], ['date', 'التاريخ', 'date'], ['note', 'ملاحظة', 'text', { opt: 1 }]], { date: month === ym() ? today() : month + '-01', ...it }, v => up(D.tx, it, { ...v, type }), rm('tx', it));
const assetDlg = (it = {}) => edit(it.id ? 'تعديل الأصل' : 'إضافة أصل', [['name', 'الاسم', 'text'], ['kind', 'النوع', 'sel', KIND], ['value', 'القيمة الحالية', 'num']], it, v => up(D.assets, it, v), rm('assets', it));
const debtDlg = (it = {}) => edit(it.id ? 'تعديل الدين' : 'إضافة دين', [['name', 'الاسم', 'text'], ['kind', 'النوع', 'sel', DEBT], ['value', 'المبلغ المتبقي', 'num'], ['pay', 'القسط الشهري', 'num', { opt: 1 }]], it, v => up(D.debts, it, v), rm('debts', it));
const fixDlg = (it = {}) => edit(it.id ? 'تعديل البند الثابت' : 'إضافة بند ثابت', [['name', 'الاسم', 'text'], ['type', 'النوع', 'sel', { out: 'مصروف', in: 'دخل' }], ['amount', 'المبلغ الشهري', 'num'], ['cat', 'التصنيف', 'list', [...new Set([...CATS, ...INC])]], ['day', 'يوم الاستحقاق من الشهر', 'num', { max: 31 }]], { cat: 'الفواتير', day: 27, ...it }, v => up(D.fixed, it, { ...v, day: Math.max(1, Math.round(v.day)) }), rm('fixed', it));
const goalDlg = (it = {}) => edit(it.id ? 'تعديل الهدف' : 'إضافة هدف', [['name', 'الهدف', 'text'], ['target', 'المبلغ المستهدف', 'num'], ['saved', 'المدّخر حتى الآن', 'num', { opt: 1 }], ['date', 'التاريخ المستهدف', 'date', { opt: 1 }]], it, v => up(D.goals, it, v), rm('goals', it));
const budDlg = c => edit(c ? 'تعديل الحد الشهري' : 'إضافة حد شهري', [['cat', 'التصنيف', 'list', known('out')], ['v', 'الحد الشهري', 'num']], { cat: c, v: c && D.budgets[c] }, v => { if (c) delete D.budgets[c]; Object.defineProperty(D.budgets, v.cat, { value: v.v, enumerable: true, configurable: true, writable: true }); }, c && (() => { delete D.budgets[c]; }));

/* ===== العناصر المرئية ===== */
const tip = (e, t) => { const b = $('#tip'); if (!t) { b.hidden = true; return; } b.replaceChildren(...t.map(x => h('div', {}, x))); b.hidden = false; const r = e.currentTarget.getBoundingClientRect(), w = b.offsetWidth; b.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; b.style.top = Math.max(8, r.top - b.offsetHeight - 6) + 'px'; };
const tips = t => ({ pointerenter: e => tip(e, t), focus: e => tip(e, t), click: e => tip(e, t), pointerleave: e => tip(e), blur: e => tip(e) });
const empty = (t, b) => h('div', { class: 'stack' }, h('p', { class: 'mute' }, t), b && h('div', {}, b));
const card = (title, act, ...k) => h('section', { class: 'card stack' }, h('div', { class: 'row sp' }, h('h2', {}, title), act), ...k);
const tbl = (head, rows) => h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, head.map(x => h('th', {}, x)))), h('tbody', {}, rows.map(r => h('tr', {}, r.map(c => h('td', {}, c)))))));
const meter = (v, max, over) => { const m = h('div', { class: 'meter' }, h('div', { class: over ? 'ko' : 'kg', css: { width: Math.min(100, max ? v / max * 100 : 0) + '%' } })); return m; };
const item = (t, sub, val, f) => h('div', { class: 'item' }, h('div', {}, h('b', {}, t), sub && h('div', { class: 'mute' }, sub)), val, f && btn('تعديل', f, 'link', { 'aria-label': 'تعديل ' + t }));
const inM = (m, t) => D.tx.filter(x => x.type === t && x.date.startsWith(m));
const byCat = m => { const o = new Map(); for (const x of inM(m, 'out')) o.set(x.cat, (o.get(x.cat) || 0) + x.amount); return [...o].sort((a, b) => b[1] - a[1]); };
const monthNav = () => h('div', { class: 'row' }, btn('السابق', () => { month = addM(month, -1); render(); }, 'link'), h('b', {}, mFull(month)), btn('التالي', () => { month = addM(month, 1); render(); }, 'link', { disabled: month >= addM(ym(), 12) }));

function scale() {
  const a = sum(D.assets, x => x.value), b = sum(D.debts, x => x.value), t = Math.max(a, b);
  if (!a && !b) return card('صافي الثروة', null, empty('أضف ما تملكه وما عليك ليظهر صافي ثروتك، أو استورد البيانات من ملف Excel.', h('div', { class: 'row' }, btn('إضافة أصل', () => assetDlg(), 'main'), btn('استيراد ملف Excel', importXl))));
  return h('section', { class: 'card scale' }, h('h2', {}, 'صافي الثروة'), h('div', { class: 'big' }, money(a - b)),
    h('div', { class: 'beam', role: 'img', 'aria-label': 'توزيع الأصول بين الديون وصافي الثروة' }, a >= b ? [a > b && h('div', { class: 'kg', css: { flex: (a - b) / t } }), b > 0 && h('div', { class: 'ko', css: { flex: b / t } })] : [a > 0 && h('div', { class: 'kn', css: { flex: a / t } }), h('div', { class: 'ko', css: { flex: (b - a) / t } })]),
    h('div', { class: 'row sp' }, h('span', {}, 'ما أملكه ', money(a)), h('span', {}, h('i', { class: 'key ko' }), a >= b ? 'منه ديون عليّ ' : 'الديون التي عليّ ', money(b))));
}
function flow() {
  const ms = [-5, -4, -3, -2, -1, 0].map(n => addM(month, n)), v = ms.map(m => [sum(inM(m, 'in'), x => x.amount), sum(inM(m, 'out'), x => x.amount)]), mx = Math.max(...v.flat());
  if (!mx) return card('الدخل والمصروف في ستة أشهر', null, empty('يظهر الرسم بعد تسجيل أول حركة.'));
  const H = x => ({ height: (x ? Math.max(1.5, x / mx * 96) : 0) + '%' });
  return card('الدخل والمصروف في ستة أشهر', h('div', { class: 'row mute' }, h('span', {}, h('i', { class: 'key kg' }), 'الدخل'), h('span', {}, h('i', { class: 'key ko' }), 'المصروف')),
    h('div', {}, h('div', { class: 'bars' }, ms.map((m, i) => h('div', { tabindex: 0, role: 'img', 'aria-label': D.set.hide ? mFull(m) : `${mFull(m)}: الدخل ${nf.format(v[i][0])}، والمصروف ${nf.format(v[i][1])}`, on: tips([mFull(m), 'الدخل ' + moneyT(v[i][0]), 'المصروف ' + moneyT(v[i][1])]) }, h('span', { class: 'kg', css: H(v[i][0]) }), h('span', { class: 'ko', css: H(v[i][1]) })))),
      h('div', { class: 'xl' }, ms.map(m => h('span', {}, mName(m)))), h('details', {}, h('summary', {}, 'عرض الأرقام في جدول'), tbl(['الشهر', 'الدخل', 'المصروف', 'المتبقي'], ms.map((m, i) => [mFull(m), money(v[i][0]), money(v[i][1]), money(v[i][0] - v[i][1])])))));
}
function trend() {
  const k = Object.keys(D.snaps).sort().slice(-12); if (k.length < 2) return card('مسار صافي الثروة', null, empty('تسجّل المنصة صافي ثروتك مرة كل شهر، ويظهر المسار ابتداءً من الشهر الثاني.'));
  const v = k.map(x => D.snaps[x]), lo = Math.min(...v), hi = Math.max(...v), pad = (hi - lo || Math.abs(hi) || 1) * .15, Y = x => 100 - (x - lo + pad) / (hi - lo + 2 * pad) * 100, X = i => 4 + i / (k.length - 1) * 92; // من اليمين
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'polyline'); s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('points', v.map((x, i) => `${100 - X(i)},${Y(x)}`).join(' ')); s.append(p);
  return card('مسار صافي الثروة', null, h('div', {}, h('div', { class: 'trend' }, s, k.map((m, i) => h('button', { type: 'button', 'aria-label': mFull(m) + (D.set.hide ? '' : ': ' + nf.format(v[i])), css: { right: X(i) + '%', '--y': Y(v[i]) + '%' }, on: tips([mFull(m), moneyT(v[i])]) }))),
    h('div', { class: 'row sp mute' }, h('span', {}, mFull(k[0]), ' ', money(v[0])), h('span', {}, mFull(k.at(-1)), ' ', money(v.at(-1))))));
}

/* ===== الصفحات ===== */
const due = () => [...D.fixed.map(x => ({ ...x, key: x.id })), ...D.debts.filter(x => x.pay > 0 && x.value > 0).map(x => ({ name: 'قسط ' + x.name, type: 'out', amount: x.pay, cat: 'الأقساط', day: 27, key: x.id, debt: 1 }))];
const pending = () => due().filter(x => !D.tx.some(t => t.src === x.key + month));
const register = () => { const p = pending(), dm = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate(); for (const x of p) D.tx.push({ id: uid(), type: x.type, amount: x.amount, cat: x.cat, date: `${month}-${String(Math.min(dm, x.day)).padStart(2, '0')}`, note: x.name, src: x.key + month }); save(`سُجّلت البنود الثابتة لشهر ${mFull(month)}.`); };
const pages = {
  home: ['الملخص', () => { const i = sum(inM(month, 'in'), x => x.amount), o = sum(inM(month, 'out'), x => x.amount), c = byCat(month), has = D.tx.length || D.assets.length || D.debts.length, age = D.set.backup ? (Date.now() - Date.parse(D.set.backup)) / 864e5 : 1e9;
    return [has && age > 30 && h('div', { class: 'note row sp' }, h('span', {}, D.set.backup ? 'مضى أكثر من شهر على آخر نسخة احتياطية.' : 'بياناتك محفوظة في هذا الجهاز وحده. احفظ نسخة احتياطية مشفّرة منها.'), btn('حفظ نسخة', backup, 'main')), scale(),
      card('حصيلة الشهر', monthNav(), h('div', { class: 'trio' }, h('div', {}, h('div', { class: 'mute' }, 'الدخل'), money(i, 'in')), h('div', {}, h('div', { class: 'mute' }, 'المصروف'), money(o, 'out')), h('div', {}, h('div', { class: 'mute' }, 'المتبقي'), money(i - o))), i > 0 && !D.set.hide && h('p', { class: 'mute' }, i >= o ? `تبقّى لك ${Math.round((i - o) / i * 100)}% من دخل هذا الشهر.` : 'تجاوز المصروف دخل هذا الشهر.'), h('div', { class: 'row' }, btn('إضافة مصروف', () => txDlg('out'), 'main'), btn('إضافة دخل', () => txDlg('in')))),
      h('div', { class: 'cols' }, flow(), card('أين ذهب المصروف؟', null, c.length ? c.slice(0, 6).map(([n, v]) => h('div', {}, h('div', { class: 'row sp' }, n, money(v)), meter(v, c[0][1], true))) : empty('لا توجد مصروفات في هذا الشهر.')), trend(),
        card('الأهداف', btn('عرض الكل', () => go('budget'), 'link'), D.goals.length ? D.goals.slice(0, 4).map(goalRow) : empty('لم تضف هدفًا بعد.', btn('إضافة هدف', () => goalDlg()))))]; }],
  tx: ['الحركات', () => { const l = D.tx.filter(x => x.date.startsWith(month) && (!filter || (x.cat + ' ' + x.note).includes(filter))).sort((a, b) => b.date.localeCompare(a.date)), p = pending(), all = due(), un = D.tx.filter(x => !x.date).length;
    const q = h('input', { type: 'search', placeholder: 'ابحث في التصنيف أو الملاحظة', 'aria-label': 'بحث', value: filter, on: { change: e => { filter = e.target.value.trim(); render(); } } });
    return [card('حركات الشهر', monthNav(), h('div', { class: 'row' }, btn('إضافة مصروف', () => txDlg('out'), 'main'), btn('إضافة دخل', () => txDlg('in'))), q, l.length ? h('div', { class: 'list' }, l.map(x => item(x.cat, dName(x.date) + (x.note ? '، ' + x.note : ''), money(x.type === 'in' ? x.amount : -x.amount, x.type), () => txDlg(x.type, x)))) : empty(filter ? 'لا توجد نتائج مطابقة في هذا الشهر.' : 'لا توجد حركات في هذا الشهر.')),
      card('البنود الثابتة كل شهر', btn('إضافة بند', () => fixDlg()), h('p', { class: 'mute' }, 'تُضاف أقساط الديون هنا تلقائيًا، فلا حاجة إلى إدخالها مرتين.'), all.length ? [h('div', { class: 'list' }, all.map(x => item(x.name, `${x.cat}، يوم ${x.day}`, money(x.type === 'in' ? x.amount : -x.amount, x.type), !x.debt && (() => fixDlg(D.fixed.find(f => f.id === x.key)))))), p.length ? h('div', {}, btn(`تسجيل بنود ${mName(month)}`, register, 'main')) : h('p', { class: 'in' }, `سُجّلت جميع بنود ${mName(month)}.`)] : empty('أضف الراتب والإيجار والاشتراكات لتسجيلها كل شهر بضغطة واحدة.'))]; }],
  budget: ['الميزانية', () => { const c = new Map(byCat(month)), b = Object.entries(D.budgets);
    return [card('الحدود الشهرية', monthNav(), b.length ? b.map(([n, v]) => { const s = c.get(n) || 0; return h('div', {}, h('div', { class: 'row sp' }, h('b', {}, n), h('span', { class: 'row' }, h('span', {}, money(s), ' من ', money(v)), btn('تعديل', () => budDlg(n), 'link', { 'aria-label': 'تعديل ' + n }))), meter(s, v, s > v), h('p', { class: s > v ? 'out' : 'mute' }, s > v ? 'تجاوزت الحد بمقدار ' : 'المتبقي ', money(Math.abs(v - s)))); }) : empty('ضع حدًا شهريًا لكل تصنيف يهمك، وستنبهك المنصة عند تجاوزه.'), h('div', {}, btn('إضافة حد شهري', () => budDlg(), 'main'))),
      card('الأهداف', btn('إضافة هدف', () => goalDlg()), D.goals.length ? D.goals.map(goalRow) : empty('مثال: صندوق طوارئ يغطي ستة أشهر من المصروف.'))]; }],
  wealth: ['الأصول والديون', () => [scale(), h('div', { class: 'cols' },
    card('ما أملكه', btn('إضافة أصل', () => assetDlg()), D.assets.length ? h('div', { class: 'list' }, [...D.assets].sort((a, b) => b.value - a.value).map(x => item(x.name, KIND[x.kind], money(x.value), () => assetDlg(x)))) : empty('أضف حساباتك واستثماراتك وما تملكه.')),
    card('ما عليّ', btn('إضافة دين', () => debtDlg()), D.debts.length ? h('div', { class: 'list' }, [...D.debts].sort((a, b) => b.value - a.value).map(x => item(x.name, DEBT[x.kind] + (x.pay && x.value ? `، ينتهي بعد ${Math.ceil(x.value / x.pay)} قسطًا تقريبًا` : ''), money(x.value), () => debtDlg(x)))) : empty('لا توجد ديون مسجلة.'), D.debts.length > 0 && h('p', { class: 'mute' }, 'يُحسب عدد الأقساط بقسمة المتبقي على القسط. حدّث المبلغ المتبقي بعد كل سداد.'))), trend()]],
  vault: ['الخزنة', () => { const s = D.sheets, cur = s[Math.min(sheetIx, s.length - 1)];
    return [card('ملف Excel', btn(s.length ? 'استيراد ملف أحدث' : 'استيراد ملف', importXl, 'main'), s.length ? [h('div', { class: 'tabs' }, s.map((x, i) => btn(x.name, () => { sheetIx = i; render(); }, '', { 'aria-pressed': String(x === cur) }))), D.set.hide ? h('p', { class: 'mute' }, 'الجدول مخفي لأن خيار إخفاء المبالغ مفعّل.') : rawTable(cur.rows, 500), h('div', { class: 'row' }, btn('توزيع هذه البيانات على المنصة', () => mapDlg(cur)), btn('حذف نسخة الملف', () => { if (confirm('ستُحذف الجداول الأصلية، وتبقى البيانات التي وُزّعت على المنصة. هل تريد المتابعة؟')) { D.sheets = []; save('حُذفت نسخة الملف.'); } }, 'bad'))] : empty('يُفتح الملف داخل هذا المتصفح حتى لو كان محميًا بكلمة مرور، ثم تُحفظ جداوله مشفّرة في خزنتك.'), D.batch && h('div', {}, btn('التراجع عن آخر توزيع', undo))),
      h('div', { class: 'cols' }, card('النسخة الاحتياطية', null, h('p', {}, D.set.backup ? `آخر نسخة: ${dName(D.set.backup.slice(0, 10))}.` : 'لم تُحفظ أي نسخة بعد.'), h('p', { class: 'mute' }, 'ملف النسخة مشفّر، ولا يُفتح إلا بكلمة المرور أو برمز الاستعادة. استخدمه أيضًا لنقل الخزنة إلى جهاز آخر.'), h('div', { class: 'row' }, btn('حفظ نسخة', backup, 'main'), btn('استعادة نسخة', restore))),
      card('الدخول والقفل', null, h('label', {}, 'القفل التلقائي عند عدم الاستخدام', h('select', { value: null, on: { change: e => { D.set.lock = +e.target.value; save('حُفظ التغيير.'); } } }, [[1, 'بعد دقيقة'], [5, 'بعد 5 دقائق'], [15, 'بعد 15 دقيقة']].map(([v, t]) => { const o = h('option', { value: v }, t); if (v === D.set.lock) o.setAttribute('selected', ''); return o; }))), h('p', { class: 'mute' }, 'تُقفل الخزنة أيضًا إذا بقيت الصفحة مخفية أكثر من دقيقة.'), h('div', { class: 'row' }, btn('تغيير كلمة المرور', () => passDlg()), Vault.passkeyOK() && (Vault.passkey ? btn('إلغاء الفتح بالبصمة', async () => { await Vault.removePasskey(); render(); toast('أُلغي الفتح بالبصمة.'); }) : btn('تفعيل الفتح بالبصمة', keyDlg))), h('div', { class: 'row' }, btn('قفل الخزنة الآن', lock, 'main only-m'), btn(D.set.hide ? 'إظهار المبالغ' : 'إخفاء المبالغ', hide, 'only-m')))),
      card('حذف كل البيانات', btn('حذف الخزنة', async () => { if (prompt('لا يمكن التراجع عن هذا الإجراء. اكتب كلمة «حذف» للتأكيد.') === 'حذف') { await Vault.idle(); try { await Vault.erase(); D = null; location.reload(); } catch { alert('يُرجى إغلاق النوافذ الأخرى للمنصة ثم المحاولة مرة أخرى.'); } } }, 'bad'), h('p', { class: 'mute' }, 'تُحذف الخزنة من هذا المتصفح فقط، ولا تتأثر النسخ الاحتياطية التي حفظتها.'))]; }]
};
function goalRow(g) { const pc = g.target ? Math.min(100, Math.round(g.saved / g.target * 100)) : 0, left = g.target - g.saved, mo = g.date ? (+g.date.slice(0, 4) - +ym().slice(0, 4)) * 12 + +g.date.slice(5, 7) - +ym().slice(5) : 0;
  return h('div', {}, h('div', { class: 'row sp' }, h('b', {}, g.name), h('span', { class: 'row' }, h('span', {}, money(g.saved), ' من ', money(g.target)), btn('تعديل', () => goalDlg(g), 'link', { 'aria-label': 'تعديل ' + g.name }))), meter(g.saved, g.target), h('p', { class: 'mute' }, left <= 0 ? 'اكتمل الهدف.' : mo > 0 ? [`اكتمل ${pc}%. تحتاج إلى ادخار `, money(Math.ceil(left / mo)), ` شهريًا حتى ${mFull(g.date.slice(0, 7))}.`] : g.date ? `اكتمل ${pc}%، وقد حلّ التاريخ المستهدف.` : `اكتمل ${pc}%.`)); }
const go = p => { page = p; filter = ''; render(); scrollTo(0, 0); };
const hide = () => { D.set.hide = !D.set.hide; save(); };
function render() { if (!D) return; $('#tip').hidden = true; const [t, f] = pages[page];
  app.replaceChildren(h('div', { class: 'shell' }, h('nav', { 'aria-label': 'الصفحات' }, h('b', {}, 'خزنتي'), Object.entries(pages).map(([k, [n]]) => btn(k === 'wealth' ? [h('span', { class: 'only-m' }, 'الثروة'), h('span', { class: 'side' }, n)] : n, () => go(k), '', { 'aria-current': k === page && 'page' })), h('hr'), btn(D.set.hide ? 'إظهار المبالغ' : 'إخفاء المبالغ', hide, 'side'), btn('قفل الخزنة', lock, 'side')), h('main', {}, h('h1', {}, t), f().filter(Boolean)))); }

/* ===== الحماية ===== */
async function backup() { const now = new Date().toISOString(), old = D.set.backup; D.set.backup = now; if (!await save()) { D.set.backup = old; return; }
  const u = URL.createObjectURL(new Blob([Vault.backup()], { type: 'application/octet-stream' })); h('a', { href: u, download: `backup-${today()}.khazna` }).click(); setTimeout(() => URL.revokeObjectURL(u), 3e4); toast('حُفظت النسخة المشفّرة. انقلها إلى مكان غير هذا الجهاز.'); }
function passDlg(code) { const [l0, p0] = field('كلمة المرور الحالية', { type: 'password', autocomplete: 'current-password', required: !code }), [l1, p1] = field('كلمة المرور الجديدة', { type: 'password', autocomplete: 'new-password', required: true }), [l2, p2] = field('تأكيد كلمة المرور الجديدة', { type: 'password', autocomplete: 'new-password', required: true }), er = h('p', { class: 'err', role: 'alert' }), b = h('button', { class: 'main' }, 'تغيير كلمة المرور');
  const d = dlg('تغيير كلمة المرور', [h('p', { class: 'mute' }, 'سيصدر رمز استعادة جديد، ويتوقف الرمز السابق. تبقى النسخ الاحتياطية القديمة مرتبطة بكلمة المرور القديمة.'), form([!code && l0, l1, l2, er, b], () => { const bad = Vault.check(p1.value) || (p1.value !== p2.value ? 'كلمتا المرور غير متطابقتين.' : ''); er.textContent = bad; if (bad) return;
    busy(b, 'جارٍ التغيير…', async () => { try { const c = await Vault.changePass(code || p0.value, p1.value, !!code); d.close(); showCode(c, render); } catch { er.textContent = 'كلمة المرور الحالية غير صحيحة.'; } }); })]); }
function keyDlg() { const [l, p] = field('كلمة المرور الرئيسية', { type: 'password', autocomplete: 'current-password', required: true }), er = h('p', { class: 'err', role: 'alert' }), b = h('button', { class: 'main' }, 'تفعيل');
  const d = dlg('تفعيل الفتح بالبصمة', [h('p', { class: 'mute' }, 'تُفتح الخزنة في هذا الجهاز ببصمة الإصبع أو الوجه. وتبقى كلمة المرور صالحة دائمًا.'), form([l, er, b], () => busy(b, 'جارٍ التفعيل…', async () => { try { await Vault.addPasskey(p.value); d.close(); render(); toast('فُعّل الفتح بالبصمة.'); } catch (e) { er.textContent = e.name === 'OperationError' ? 'كلمة المرور غير صحيحة.' : e.message === 'prf' ? 'لا يدعم هذا الجهاز أو المتصفح هذه الخاصية.' : 'لم يكتمل التفعيل.'; } }))]); }

/* ===== استيراد Excel ===== */
const cell = v => v == null ? '' : typeof v === 'number' ? nf.format(v) : String(v);
function rawTable(rows, max) { const w = Math.max(0, ...rows.slice(0, max).map(r => r.length)), k = rows.slice(0, max).filter(r => r.some(x => x != null)); return h('div', {}, h('div', { class: 'scroll raw' }, h('table', {}, h('tbody', {}, k.map(r => h('tr', {}, Array.from({ length: w }, (_, i) => h('td', { title: cell(r[i]) }, h('bdi', {}, cell(r[i]))))))))), rows.length > max && h('p', { class: 'mute' }, `يظهر أول ${max} صف فقط.`)); }
function importXl() { pick('.xlsx,.xlsm', async f => { const u = new Uint8Array(await f.arrayBuffer());
  const done = async s => { D.sheets = s; sheetIx = 0; page = 'vault'; await save('فُتح الملف وحُفظت جداوله مشفّرة. وزّع بيانات كل جدول على المنصة.'); };
  try { await done(await Excel.read(u)); } catch (e) { if (e.message !== 'password') return alert('تعذّر فتح الملف. يُرجى التأكد من أنه بصيغة xlsx حديثة.');
    const [l, p] = field('كلمة مرور ملف Excel', { type: 'password', autocomplete: 'off', required: true }), er = h('p', { class: 'err', role: 'alert' }), b = h('button', { class: 'main' }, 'فتح الملف');
    const d = dlg('الملف محمي بكلمة مرور', [h('p', { class: 'mute' }, 'تُستخدم كلمة المرور داخل هذا المتصفح فقط، ولا تُحفظ.'), form([l, er, b], () => busy(b, 'جارٍ فك التشفير…', async () => { er.textContent = ''; try { const s = await Excel.read(u, p.value, x => { b.textContent = `جارٍ فك التشفير… ${Math.round(x * 100)}%`; last = Date.now(); }); d.close(); await done(s); } catch (x) { er.textContent = x.message === 'wrong' ? 'كلمة مرور الملف غير صحيحة.' : 'تعذّر فتح هذا الملف.'; } }))]); } }); }
const MAP = {
  tx: ['حركات (دخل ومصروف)', { date: ['التاريخ', /تاريخ|date|اليوم/i], amount: ['المبلغ', /مبلغ|قيمة|amount|value|total|المجموع/i], inn: ['عمود الدخل', /^(ال)?(دخل|وارد|إيراد|ايراد|دائن)|income|credit|deposit/i], out: ['عمود المصروف', /مصروف|صرف|منصرف|مدين|expense|debit|spent/i], type: ['نوع الحركة', /نوع|type/i], cat: ['التصنيف', /تصنيف|فئة|بند|category|item/i], note: ['الملاحظة', /ملاحظ|وصف|بيان|note|desc|detail/i] }],
  assets: ['أصول أملكها', { name: ['الاسم', /اسم|بند|أصل|حساب|بيان|name|item|asset|account|desc/i], amount: ['القيمة', /قيمة|مبلغ|رصيد|value|amount|balance|total/i] }],
  debts: ['ديون عليّ', { name: ['الاسم', /اسم|بند|دين|جهة|بيان|name|item|debt|loan|desc/i], amount: ['المتبقي', /متبق|رصيد|مبلغ|قيمة|remain|balance|amount|value/i], pay: ['القسط الشهري', /قسط|شهري|install|monthly|payment/i] }],
  fixed: ['بنود ثابتة كل شهر', { name: ['الاسم', /اسم|بند|بيان|name|item|desc/i], amount: ['المبلغ', /مبلغ|قيمة|amount|value|cost|monthly/i], type: ['نوع البند', /نوع|type/i], cat: ['التصنيف', /تصنيف|فئة|category/i], day: ['يوم الاستحقاق', /يوم|استحقاق|day|due/i] }],
  goals: ['أهداف ادخار', { name: ['الهدف', /هدف|اسم|بند|goal|name|item/i], amount: ['المبلغ المستهدف', /مستهدف|مبلغ|target|amount|value/i], saved: ['المدّخر', /مدخر|مدّخر|محقق|saved|current/i] }]
};
const isDate = v => { if (v == null) return ''; const s = lat(v).trim(); let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/); if (!m) { const x = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/); if (x) m = [0, x[3], x[2], x[1]]; } if (!m || +m[2] > 12 || +m[2] < 1 || +m[3] > 31 || +m[3] < 1 || +m[1] < 1900) return ''; return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`; };
const total = s => /^\s*(ال)?(إ|ا)?(جمالي|مجموع)|^\s*(grand\s+|sub)?total/i.test(s);
function mapDlg(sheet) {
  const rows = sheet.rows; let hd = rows.slice(0, 30).reduce((b, r, i) => { const n = r.filter(x => typeof x === 'string' && x.trim()).length; return n > b[1] ? [i, n] : b; }, [0, 0])[0], kind = 'tx', cols = {}, dir = 'out';
  const body = h('div', { class: 'stack' }), er = h('p', { class: 'err', role: 'alert' });
  const guess = () => { cols = {}; const used = new Set(); for (const [k, [, re]] of Object.entries(MAP[kind][1])) { const i = (rows[hd] || []).findIndex((c, j) => !used.has(j) && typeof c === 'string' && re.test(c)); if (i >= 0) { cols[k] = i; used.add(i); } } };
  const parse = () => { const out = [], g = (r, k) => cols[k] == null ? null : r[cols[k]]; let skip = 0;
    for (const r of rows.slice(hd + 1)) { if (!r.some(x => x != null)) continue;
      const nm = String(g(r, kind === 'tx' ? 'cat' : 'name') ?? '').trim().slice(0, 80), note = String(g(r, 'note') ?? '').trim().slice(0, 300), ty = String(g(r, 'type') ?? ''), a = num(g(r, 'amount')); if (total(nm) || total(note) || total(String(r.find(x => x != null)))) { skip++; continue; }
      const word = /دخل|وارد|إيراد|ايراد|دائن|income|credit|^in$/i.test(ty) ? 'in' : /مصروف|صرف|مدين|expense|debit|^out$/i.test(ty) ? 'out' : '';
      if (kind === 'tx') { const d = isDate(g(r, 'date')); const add = (t, v) => out.push({ type: t, amount: Math.abs(v), cat: nm || 'أخرى', date: d, note }); const i = num(g(r, 'inn')), o = num(g(r, 'out')); if (!d) { skip++; continue; } if (i || o) { if (i) add('in', i); if (o) add('out', o); } else if (a) add(word || (a < 0 ? 'out' : dir), a); else skip++; }
      else { if (!nm || a == null) { skip++; continue; } const v = Math.abs(a);
        out.push(kind === 'assets' ? { name: nm, kind: 'other', value: v } : kind === 'debts' ? { name: nm, kind: 'other', value: v, pay: Math.abs(num(g(r, 'pay')) || 0) } : kind === 'goals' ? { name: nm, target: v, saved: Math.abs(num(g(r, 'saved')) || 0), date: '' } : { name: nm, type: word || dir, amount: v, cat: String(g(r, 'cat') ?? '').slice(0, 80) || 'أخرى', day: Math.min(31, Math.max(1, Math.round(num(g(r, 'day')) || 27))) }); } }
    return { out, skip }; };
  const sel = (o, v, f) => { const s = h('select', { on: { change: e => { f(e.target.value); draw(); } } }, o.map(([k, t]) => h('option', { value: k }, t))); s.value = v; return s; };
  const draw = () => { const { out, skip } = parse(), w = Math.max(0, ...rows.slice(hd, hd + 40).map(r => r.length)), opt = [['', 'غير موجود'], ...Array.from({ length: w }, (_, i) => [String(i), cell(rows[hd]?.[i]) || `العمود ${i + 1}`])];
    er.textContent = ''; body.replaceChildren(h('div', { class: 'two' }, h('label', {}, 'محتوى الجدول', sel(Object.entries(MAP).map(([k, [t]]) => [k, t]), kind, v => { kind = v; guess(); })), h('label', {}, 'صف العناوين', sel(rows.slice(0, 40).map((r, i) => [String(i), `الصف ${i + 1}: ${r.filter(x => x != null).slice(0, 3).map(cell).join('، ').slice(0, 50) || 'فارغ'}`]), String(hd), v => { hd = +v; guess(); })),
      Object.entries(MAP[kind][1]).map(([k, [t]]) => h('label', {}, t, sel(opt, cols[k] == null ? '' : String(cols[k]), v => { if (v === '') delete cols[k]; else cols[k] = +v; }))), (kind === 'tx' || kind === 'fixed') && h('label', {}, 'النوع إذا لم يُذكر', sel([['out', 'مصروف'], ['in', 'دخل']], dir, v => dir = v))),
      h('p', {}, h('b', {}, `عدد الصفوف الجاهزة: ${out.length}`), skip ? `، وتُستبعد ${skip} من الصفوف لأنها مجاميع أو ناقصة البيانات.` : '.'),
      out.length > 0 && tbl(kind === 'tx' ? ['التاريخ', 'النوع', 'التصنيف', 'المبلغ', 'الملاحظة'] : ['الاسم', 'المبلغ'], out.slice(0, 5).map(x => kind === 'tx' ? [dName(x.date), x.type === 'in' ? 'دخل' : 'مصروف', x.cat, money(x.amount), x.note] : [x.name, money(x.value ?? x.target ?? x.amount)])),
      er, h('div', {}, btn('إضافة إلى المنصة', () => { if (!out.length) { er.textContent = 'لم يُعثر على صفوف صالحة. يُرجى مراجعة صف العناوين والأعمدة المختارة.'; return; } const batch = uid(); D[kind].push(...out.map(x => ({ id: uid(), ...x, batch }))); D.batch = batch; if (kind === 'tx') month = out.reduce((m, x) => x.date > m ? x.date : m, '').slice(0, 7); d.close(); save(`أُضيفت البيانات، وعدد صفوفها ${out.length}.`); }, 'main'))); };
  const d = dlg(`توزيع بيانات «${sheet.name}»`, body, true); guess(); draw();
}
const undo = () => { if (!confirm('ستُحذف البيانات التي أضافها آخر توزيع من الملف. هل تريد المتابعة؟')) return; for (const k of Object.keys(MAP)) D[k] = D[k].filter(x => x.batch !== D.batch); delete D.batch; save('أُلغي آخر توزيع.'); };

/* ===== البدء ===== */
Vault.load().then(f => f ? unlock() : setup()).catch(() => { app.textContent = 'يمنع هذا المتصفح حفظ البيانات. يُرجى إيقاف التصفح الخاص ثم إعادة المحاولة.'; });
if ('serviceWorker' in navigator) { const p = window.trustedTypes ? trustedTypes.createPolicy('khazna-sw', { createScriptURL: () => 'sw.js' }) : null; navigator.serviceWorker.register(p ? p.createScriptURL('') : 'sw.js').catch(() => {}); }
})();
