'use strict';
/* قارئ ملفات Excel داخل المتصفح، ويشمل الملفات المحمية بكلمة مرور (Agile Encryption). لا يُرسل الملف إلى أي جهة. */
const Excel = (() => {
  const S = crypto.subtle;
  const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
  const le32 = n => new Uint8Array([n, n >>> 8, n >>> 16, n >>> 24]);
  const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const policy = window.trustedTypes ? trustedTypes.createPolicy('khazna-xml', { createHTML: s => s }) : { createHTML: s => s };
  // يُستخدم لتحليل XML فقط، ولا يُدرج ناتجه في الصفحة
  const xml = u => new DOMParser().parseFromString(policy.createHTML(new TextDecoder().decode(u)), 'application/xml');
  const all = (n, t) => [...n.getElementsByTagNameNS('*', t)];

  function cfb(u) { // حاوية OLE
    const v = new DataView(u.buffer, u.byteOffset, u.length), ss = 1 << v.getUint16(30, true), ms = 1 << v.getUint16(32, true), END = 0xFFFFFFFA;
    const at = s => (s + 1) * ss, difat = [];
    for (let i = 0; i < 109; i++) difat.push(v.getUint32(76 + 4 * i, true));
    for (let s = v.getUint32(68, true), g = 0; s < END && g++ < 9999;) { for (let i = 0; i < ss / 4 - 1; i++) difat.push(v.getUint32(at(s) + 4 * i, true)); s = v.getUint32(at(s) + ss - 4, true); }
    const fat = []; for (const s of difat) if (s < END) for (let i = 0; i < ss / 4; i++) fat.push(v.getUint32(at(s) + 4 * i, true));
    const chain = s => { const out = []; while (s < END && out.length <= fat.length) { out.push(u.subarray(at(s), at(s) + ss)); s = fat[s]; } return cat(...out); };
    const dir = chain(v.getUint32(48, true)), dv = new DataView(dir.buffer), ents = [];
    for (let o = 0; o + 128 <= dir.length; o += 128) { const n = dv.getUint16(o + 64, true); let name = ''; for (let i = 0; i < n - 2; i += 2) name += String.fromCharCode(dv.getUint16(o + i, true)); ents.push({ name, type: dir[o + 66], start: dv.getUint32(o + 116, true), size: dv.getUint32(o + 120, true) }); }
    const mf = chain(v.getUint32(60, true)), mfv = new DataView(mf.buffer), root = ents.find(e => e.type === 5), mini = chain(root.start);
    return name => { const e = ents.find(x => x.name === name && x.type === 2); if (!e) return null; if (e.size >= v.getUint32(56, true)) return chain(e.start).slice(0, e.size);
      const out = []; for (let s = e.start; s < END && out.length <= mf.length; s = mfv.getUint32(s * 4, true)) out.push(mini.subarray(s * ms, (s + 1) * ms)); return cat(...out).slice(0, e.size); };
  }
  async function cbc(raw, iv, data) { // AES-CBC دون حشو: نضيف كتلة حشو صحيحة لأن المتصفح يشترطها
    const k = await S.importKey('raw', raw, 'AES-CBC', false, ['encrypt', 'decrypt']);
    const pad = new Uint8Array(await S.encrypt({ name: 'AES-CBC', iv: data.slice(-16) }, k, new Uint8Array(0)));
    return new Uint8Array(await S.decrypt({ name: 'AES-CBC', iv }, k, cat(data, pad)));
  }
  async function decrypt(u, pass, progress) {
    const get = cfb(u), info = get('EncryptionInfo'), pkg = get('EncryptedPackage');
    if (!info || !pkg) throw new Error('unsupported');
    if (info[0] !== 4 || info[2] !== 4) throw new Error('unsupported');
    if (pass == null) throw new Error('password');
    const x = xml(info.subarray(8)), kd = all(x, 'keyData')[0], ek = all(x, 'encryptedKey')[0];
    if (!kd || !ek || kd.getAttribute('cipherChaining') !== 'ChainingModeCBC') throw new Error('unsupported');
    const hn = e => e.getAttribute('hashAlgorithm').replace(/^SHA-?/, 'SHA-'), H = async (a, d) => new Uint8Array(await S.digest(a, d));
    const h1 = hn(ek), salt = un64(ek.getAttribute('saltValue')), n = Math.min(+ek.getAttribute('spinCount'), 1e7), kl = +ek.getAttribute('keyBits') / 8;
    const pw = new Uint8Array(pass.length * 2); for (let i = 0; i < pass.length; i++) { pw[2 * i] = pass.charCodeAt(i); pw[2 * i + 1] = pass.charCodeAt(i) >> 8; }
    let h = await H(h1, cat(salt, pw)); const buf = new Uint8Array(4 + h.length), bv = new DataView(buf.buffer);
    for (let i = 0; i < n; i++) { bv.setUint32(0, i, true); buf.set(h, 4); h = new Uint8Array(await S.digest(h1, buf)); if (i % 4000 === 0 && progress) { progress(i / n); await new Promise(r => setTimeout(r)); } }
    const part = async (block, attr) => { let k = await H(h1, cat(h, new Uint8Array(block))); return cbc(k.slice(0, kl), salt, un64(ek.getAttribute(attr))); };
    const vi = await part([0xfe, 0xa7, 0xd2, 0x76, 0x3b, 0x4b, 0x9e, 0x79], 'encryptedVerifierHashInput'), vh = await part([0xd7, 0xaa, 0x0f, 0x6d, 0x30, 0x61, 0x34, 0x4e], 'encryptedVerifierHashValue');
    const want = await H(h1, vi.slice(0, +ek.getAttribute('saltSize'))); if (!want.every((b, i) => b === vh[i])) throw new Error('wrong');
    const key = (await part([0x14, 0x6e, 0x0b, 0xe7, 0xab, 0xac, 0xd0, 0xd6], 'encryptedKeyValue')).slice(0, +kd.getAttribute('keyBits') / 8);
    const size = new DataView(pkg.buffer, pkg.byteOffset).getUint32(0, true), ks = un64(kd.getAttribute('saltValue')), h2 = hn(kd), out = [];
    for (let i = 0, p = 8; p < pkg.length; i++, p += 4096) { const seg = pkg.slice(p, p + 4096), whole = seg.slice(0, seg.length & ~15); if (whole.length) out.push(await cbc(key, (await H(h2, cat(ks, le32(i)))).slice(0, 16), whole)); }
    return cat(...out).slice(0, size);
  }
  function zip(u) {
    const v = new DataView(u.buffer, u.byteOffset, u.length); let e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('unsupported');
    const m = new Map(), td = new TextDecoder();
    for (let i = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true); i--;) { const nl = v.getUint16(p + 28, true); m.set(td.decode(u.subarray(p + 46, p + 46 + nl)), { method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), off: v.getUint32(p + 42, true) }); p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); }
    return async name => { const f = m.get(name); if (!f) return null; const s = f.off + 30 + v.getUint16(f.off + 26, true) + v.getUint16(f.off + 28, true), d = u.slice(s, s + f.size);
      return f.method === 0 ? d : new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); };
  }
  const iso = (n, d1904) => { const d = new Date(Math.round((n + (d1904 ? 1462 : 0) - 25569) * 864e5)); return isNaN(d) ? n : d.toISOString().slice(0, 10); };
  async function read(u, pass, progress) {
    if (u[0] === 0xD0 && u[1] === 0xCF) u = await decrypt(u, pass, progress);
    const get = zip(u), wbf = await get('xl/workbook.xml'); if (!wbf) throw new Error('unsupported');
    const wb = xml(wbf), rels = new Map(all(xml(await get('xl/_rels/workbook.xml.rels')), 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
    const d1904 = ['1', 'true'].includes(all(wb, 'workbookPr')[0]?.getAttribute('date1904'));
    const sf = await get('xl/sharedStrings.xml'), ss = sf ? all(xml(sf), 'si').map(si => all(si, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('')) : [];
    const st = await get('xl/styles.xml'), fmt = []; // نوع كل نمط: تاريخ أو نسبة
    if (st) { const x = xml(st), cust = new Map(all(x, 'numFmt').map(f => [f.getAttribute('numFmtId'), f.getAttribute('formatCode')])); const cx = all(x, 'cellXfs')[0];
      if (cx) for (const f of all(cx, 'xf')) { const id = f.getAttribute('numFmtId') || '0', c = (cust.get(id) || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''); fmt.push((+id >= 14 && +id <= 17) || +id === 22 || /[yd]/i.test(c) ? 'd' : id === '9' || id === '10' || c.includes('%') ? 'p' : ''); } }
    const sheets = [];
    for (const s of all(wb, 'sheet')) {
      const rid = [...s.attributes].find(a => a.localName === 'id' && a.prefix)?.value, t = rels.get(rid); if (!t || !/worksheets\//.test(t)) continue;
      const f = await get(t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, '')); if (!f) continue;
      const rows = []; let rn = 0, cut = false;
      for (const r of all(xml(f), 'row')) { rn = +r.getAttribute('r') || rn + 1; if (rn > 5000) { cut = true; break; } const row = []; let cn = -1;
        for (const c of r.children) { if (c.localName !== 'c') continue; const ref = (c.getAttribute('r') || '').match(/^[A-Z]+/); cn = ref ? [...ref[0]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : cn + 1; if (cn > 79) continue;
          const ty = c.getAttribute('t'), vn = all(c, 'v')[0]; let val = null;
          if (ty === 'inlineStr') val = all(c, 't').map(x => x.textContent).join(''); else if (vn) { const raw = vn.textContent; val = ty === 's' ? ss[+raw] ?? '' : ty === 'str' || ty === 'e' ? raw : ty === 'b' ? (raw === '1' ? 'نعم' : 'لا') : ty === 'd' ? raw.slice(0, 10) : +raw;
            if (typeof val === 'number') { const k = fmt[+c.getAttribute('s') || 0]; if (k === 'd') val = iso(val, d1904); else if (k === 'p') val = +(val * 100).toFixed(2) + '%'; } }
          if (val !== null && val !== '') row[cn] = val; }
        if (row.length) rows[rn - 1] = Array.from(row, x => x ?? null); }
      sheets.push({ name: s.getAttribute('name'), rows: Array.from(rows, r => r || []), cut });
    }
    return sheets;
  }
  return { read };
})();
