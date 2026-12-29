'use strict';
/* طبقة التشفير والتخزين. لا تعتمد على أي مكتبة خارجية؛ كل العمليات من Web Crypto في المتصفح.
   مفتاح البيانات عشوائي (AES-256-GCM)، ويُغلَّف بمفتاح مشتق من كلمة المرور، وبآخر من رمز الاستعادة. */
const Vault = (() => {
  const ITER = 1000000, MIN_ITER = 600000, MAX_ITER = 5000000;
  const te = new TextEncoder(), td = new TextDecoder(), S = crypto.subtle;
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));
  const b64 = u => { u = new Uint8Array(u); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
  const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const aad = t => te.encode('khazna/v1/' + t);
  // توحيد الأرقام العربية واللاتينية حتى لا يختلف الناتج باختلاف لوحة المفاتيح
  const norm = p => p.normalize('NFKC').replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, c => c.charCodeAt(0) - 0x6F0);

  /* التخزين */
  const db = () => new Promise((ok, no) => { const r = indexedDB.open('khazna', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const read = async k => { const d = await db(); return new Promise((ok, no) => { const r = d.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => { d.close(); ok(r.result || null); }; r.onerror = () => no(r.error); }); };
  // كتابة ذرّية: ترفض الحفظ إذا تغيّرت الخزنة من نافذة أخرى
  const write = async (file, expectRev) => { const d = await db(); return new Promise((ok, no) => {
    let conflict = false; const t = d.transaction('kv', 'readwrite', { durability: 'strict' }), s = t.objectStore('kv'), g = s.get('vault');
    g.onsuccess = () => { const cur = g.result; if (expectRev != null && (!cur || cur.rev !== expectRev)) { conflict = true; t.abort(); return; } if (cur) s.put(cur, 'prev'); s.put(file, 'vault'); };
    t.oncomplete = () => { d.close(); ok(); }; t.onabort = t.onerror = () => { d.close(); no(new Error(conflict ? 'conflict' : 'storage')); }; }); };

  /* المفاتيح */
  const fromPass = async (secret, salt, iter) => S.deriveKey({ name: 'PBKDF2', hash: 'SHA-512', salt, iterations: iter }, await S.importKey('raw', te.encode(secret), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const fromPrf = async (bits, salt) => S.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: te.encode('khazna/passkey') }, await S.importKey('raw', bits, 'HKDF', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const seal = async (key, bytes, tag) => { const iv = rnd(12); return { iv: b64(iv), ct: b64(await S.encrypt({ name: 'AES-GCM', iv, additionalData: aad(tag) }, key, bytes)) }; };
  const open = async (key, box, tag) => new Uint8Array(await S.decrypt({ name: 'AES-GCM', iv: un64(box.iv), additionalData: aad(tag) }, key, un64(box.ct)));
  const wrapPass = async (raw, secret, tag) => { const salt = rnd(32); return { salt: b64(salt), iter: ITER, ...(await seal(await fromPass(secret, salt, ITER), raw, tag)) }; };
  const unwrapPass = async (w, secret, tag) => open(await fromPass(secret, un64(w.salt), w.iter), w, tag);
  const dataKey = raw => S.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

  const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const newCode = () => [...rnd(32)].map(x => ABC[x & 31]).join('').match(/.{4}/g).join('-'); // 160 بت
  const normCode = c => norm(c).toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');

  const valid = f => { const w = x => x && typeof x.salt === 'string' && typeof x.iv === 'string' && typeof x.ct === 'string' && Number.isInteger(x.iter) && x.iter >= MIN_ITER && x.iter <= MAX_ITER;
    return !!(f && f.app === 'khazna' && f.v === 1 && f.wraps && w(f.wraps.pass) && w(f.wraps.rec) && f.data && typeof f.data.iv === 'string' && typeof f.data.ct === 'string'); };

  let file = null, key = null, queue = Promise.resolve();
  const loadData = async raw => { const k = await dataKey(raw); raw.fill(0); const d = JSON.parse(td.decode(await open(k, file.data, 'data'))); key = k; return d; };
  const rawWith = pass => unwrapPass(file.wraps.pass, norm(pass), 'pass');
  const commit = async next => { next.rev = crypto.randomUUID(); next.updated = new Date().toISOString(); await write(next, file.rev); file = next; };
  const serial = fn => { const p = queue.then(fn); queue = p.catch(() => {}); return p; };

  return {
    check: p => { const n = norm(p); if ([...n].length < 14) return 'يجب ألا تقل كلمة المرور عن 14 خانة. ومن الأسهل أن تختار أربع كلمات لا رابط بينها.'; if (new Set(n).size < 7) return 'كلمة المرور تكرر الخانات نفسها. يُرجى اختيار كلمة أكثر تنوعًا.'; if (/^\d+$/.test(n)) return 'كلمة المرور مكوّنة من أرقام فقط. يُرجى إضافة كلمات أو حروف إليها.'; return ''; },
    load: async () => { file = await read('vault'); return file; },
    get passkey() { return !!(file && file.wraps.key); },
    async create(pass, data) { const raw = rnd(32), code = newCode(); const f = { app: 'khazna', v: 1, wraps: { pass: await wrapPass(raw, norm(pass), 'pass'), rec: await wrapPass(raw, normCode(code), 'rec') } };
      key = await dataKey(raw); raw.fill(0); f.data = await seal(key, te.encode(JSON.stringify(data)), 'data'); f.rev = crypto.randomUUID(); f.updated = new Date().toISOString(); await write(f, null); file = f; return code; },
    unlock: async pass => loadData(await rawWith(pass)),
    unlockCode: async code => loadData(await unwrapPass(file.wraps.rec, normCode(code), 'rec')),
    save: data => { const bytes = te.encode(JSON.stringify(data)); return serial(async () => commit({ ...file, data: await seal(key, bytes, 'data') })); },
    idle: () => queue,
    // يتحقق من كلمة المرور الحالية (أو رمز الاستعادة) ثم يصدر رمز استعادة جديدًا
    changePass: (cur, next, isCode) => serial(async () => { const raw = isCode ? await unwrapPass(file.wraps.rec, normCode(cur), 'rec') : await rawWith(cur); const code = newCode();
      const wraps = { pass: await wrapPass(raw, norm(next), 'pass'), rec: await wrapPass(raw, normCode(code), 'rec') }; raw.fill(0); await commit({ ...file, wraps }); return code; }),
    backup: () => { const { key: _, ...wraps } = file.wraps; return JSON.stringify({ ...file, wraps }); },
    async restore(text) { let f; try { f = JSON.parse(text); } catch { throw new Error('format'); } if (!valid(f)) throw new Error('format'); await write({ app: 'khazna', v: 1, wraps: { pass: f.wraps.pass, rec: f.wraps.rec }, data: f.data, rev: crypto.randomUUID(), updated: String(f.updated || '') }, null); },
    passkeyOK: () => !!window.PublicKeyCredential,
    addPasskey: pass => serial(async () => { const raw = await rawWith(pass), salt = rnd(32);
      const c = await navigator.credentials.create({ publicKey: { challenge: rnd(32), rp: { name: 'خزنتي' }, user: { id: rnd(16), name: 'khazna', displayName: 'خزنتي' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { userVerification: 'required', residentKey: 'preferred' }, extensions: { prf: {} } } });
      if (!c.getClientExtensionResults().prf?.enabled) throw new Error('prf');
      const id = b64(c.rawId), bits = await prf(id, salt); const w = await seal(await fromPrf(bits, salt), raw, 'key'); raw.fill(0);
      await commit({ ...file, wraps: { ...file.wraps, key: { id, salt: b64(salt), ...w } } }); }),
    removePasskey: () => serial(async () => { const { key: _, ...wraps } = file.wraps; await commit({ ...file, wraps }); }),
    async unlockPasskey() { const w = file.wraps.key, salt = un64(w.salt); return loadData(await open(await fromPrf(await prf(w.id, salt), salt), w, 'key')); },
    erase: () => new Promise((ok, no) => { const r = indexedDB.deleteDatabase('khazna'); r.onsuccess = ok; r.onerror = no; r.onblocked = no; })
  };
  async function prf(id, salt) { const c = await navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: un64(id) }], userVerification: 'required', extensions: { prf: { eval: { first: salt } } } } });
    const r = c.getClientExtensionResults().prf?.results?.first; if (!r) throw new Error('prf'); return r; }
})();
