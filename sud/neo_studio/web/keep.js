// Свои превью лор: шифрует и расшифровывает этот браузер, на VPS лежит шум (сервис sud-keep, адрес /sudkeep/).
// Пароль нигде не хранится: из него получаются два ключа, и браузер держит их у себя так, что вынуть их скриптом нельзя.
// Имя файла = HMAC от номера модели, поэтому и по списку файлов не видно, какие это лоры.
window.Keep = (() => {
    'use strict';
    const BASE = '/sudkeep/', ROUNDS = 600000, WORD = 'sud-neo';
    const te = new TextEncoder(), td = new TextDecoder();
    const b64 = (a) => btoa(String.fromCharCode(...new Uint8Array(a))), un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    let meta = null, items = {}, keys = null, up = false, why = '';
    const faces = new Map(), subs = new Set();                                     // модель → обещание картинки · кто перерисуется
    const tell = () => { for (const f of subs) f(); };

    async function net(path, opt = {}) {
        let r;
        try { r = await fetch(BASE + path, { ...opt, headers: { 'X-Sud': '1', ...opt.headers } }); } catch { throw new Error('хранилище превью не отвечает'); }
        if (r.ok) return r;
        const d = await r.json().catch(() => null);
        throw Object.assign(new Error((d && d.error) || 'хранилище ответило ошибкой ' + r.status), { code: r.status });
    }

    // ───── ключи в этом браузере ─────
    const db = (mode, fn) => new Promise((ok, no) => {
        const o = indexedDB.open('sudkeep', 1);
        o.onupgradeneeded = () => o.result.createObjectStore('k'); o.onerror = () => no(o.error);
        o.onsuccess = () => { const d = o.result, t = d.transaction('k', mode), q = fn(t.objectStore('k')); t.oncomplete = () => { d.close(); ok(q.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; };
    });
    async function derive(password, m) {
        const raw = await crypto.subtle.importKey('raw', te.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
        const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: un64(m.salt), iterations: m.rounds }, raw, 512));
        return { salt: m.salt, box: await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']),
            tag: await crypto.subtle.importKey('raw', bits.slice(32), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']) };
    }
    async function seal(k, name, bytes) {                                          // имя входит в подпись: файлы нельзя поменять местами
        const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(name) }, k.box, bytes));
        const out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return out;
    }
    const unseal = async (k, name, b) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: te.encode(name) }, k.box, b.slice(12)));
    const nameOf = async (what) => [...new Uint8Array(await crypto.subtle.sign('HMAC', keys.tag, te.encode(what)))].slice(0, 20).map((x) => x.toString(16).padStart(2, '0')).join('');

    // ───── файлы ─────
    async function get(what) {
        if (!keys) return null;
        const name = await nameOf(what), v = items[name];
        if (!v) return null;
        const r = await net(`b/${name}?v=${v}`), b = new Uint8Array(await r.arrayBuffer());
        try { return await unseal(keys, name, b); } catch { throw new Error('превью не расшифровалось'); }
    }
    async function put(what, bytes) {
        const name = await nameOf(what), r = await net('b/' + name, { method: 'PUT', body: await seal(keys, name, bytes) });
        items[name] = (await r.json()).v;
    }
    async function drop(what) { const name = await nameOf(what); if (items[name]) { await net('b/' + name, { method: 'DELETE' }); delete items[name]; } }

    // набор = подпись (JSON) и подряд картинки; миниатюра отдельно, чтобы список лор открывался мгновенно
    function pack(head, parts) {
        const h = te.encode(JSON.stringify({ ...head, sizes: parts.map((p) => p.length) })), out = new Uint8Array(4 + h.length + parts.reduce((a, p) => a + p.length, 0));
        new DataView(out.buffer).setUint32(0, h.length); out.set(h, 4);
        let i = 4 + h.length; for (const p of parts) { out.set(p, i); i += p.length; }
        return out;
    }
    function unpack(b) {
        const n = new DataView(b.buffer, b.byteOffset).getUint32(0), head = JSON.parse(td.decode(b.subarray(4, 4 + n))), parts = []; let i = 4 + n;
        for (const s of head.sizes) { parts.push(b.slice(i, i + s)); i += s; }
        return { ...head, parts };
    }
    async function shrink(blob, side, quality) {                                   // метаданные (промпт в PNG) при этом теряются, и хорошо
        const im = await createImageBitmap(blob), k = Math.min(1, side / Math.max(im.width, im.height)), c = document.createElement('canvas');
        c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); im.close();
        const out = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', quality));
        if (!out) throw new Error('браузер не смог уменьшить картинку');
        return new Uint8Array(await out.arrayBuffer());
    }
    const url = (bytes) => URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));

    async function load() {
        const d = await (await net('list', { cache: 'no-store' })).json();
        meta = d.meta; items = d.items; up = true; why = '';
    }
    const ready = (async () => {
        if (!(window.crypto && crypto.subtle && window.indexedDB)) { why = 'браузер не умеет шифровать на этой странице'; return; }
        try { await load(); } catch (e) { why = e.message; return; }
        try { const k = await db('readonly', (s) => s.get('keys')); if (k && meta && k.salt === meta.salt) keys = k; } catch { /* попросим пароль */ }
    })().then(tell);

    return {
        ready, onchange: (f) => subs.add(f),
        state: () => (!up ? 'off' : !meta ? 'new' : keys ? 'open' : 'locked'), why: () => why,
        async retry() { await load(); tell(); },
        async open(password) {                                                     // первый раз пароль задаём, дальше только проверяем
            await load();
            if (!meta) {
                const m = { v: 1, salt: b64(crypto.getRandomValues(new Uint8Array(16))), rounds: ROUNDS }, k = await derive(password, m);
                m.check = b64(await seal(k, 'meta', te.encode(WORD)));
                await net('meta', { method: 'PUT', body: JSON.stringify(m) });
                meta = m; keys = k;
            } else {
                const k = await derive(password, meta);
                try { if (td.decode(await unseal(k, 'meta', un64(meta.check))) !== WORD) throw 0; } catch { throw new Error('пароль не подошёл'); }
                keys = k;
            }
            try { await db('readwrite', (s) => s.put(keys, 'keys')); if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch { /* запомнит до закрытия страницы */ }
            faces.clear(); tell();
        },
        async forget() { keys = null; for (const p of faces.values()) p.then((f) => f && URL.revokeObjectURL(f.url), () => {}); faces.clear(); await db('readwrite', (s) => s.clear()).catch(() => {}); tell(); },
        face(model) {                                                              // миниатюра лоры → { url, adult } или null
            if (!keys) return Promise.resolve(null);
            if (!faces.has(model)) faces.set(model, get('face:' + model).then((b) => b && { url: url(b.subarray(1)), adult: b[0] === 1 }).catch(() => { faces.delete(model); return null; }));
            return faces.get(model);
        },
        async read(model) { const b = await get('full:' + model); return b ? unpack(b) : null; },
        async write(model, set) {                                                  // set: { prompt, adult, parts: [картинки] }, первая главная
            if (!set.parts.length && !set.prompt) { await drop('face:' + model); await drop('full:' + model); } else {
                await put('full:' + model, pack({ prompt: set.prompt || '', adult: !!set.adult }, set.parts));
                if (set.parts.length) {
                    const t = await shrink(new Blob([set.parts[0]]), 480, 0.82), b = new Uint8Array(t.length + 1); b[0] = set.adult ? 1 : 0; b.set(t, 1);
                    await put('face:' + model, b);
                } else await drop('face:' + model);
            }
            faces.delete(model); tell();                                           // старую картинку не отзываем: она может быть ещё на экране
        },
        async template(text) { if (text === undefined) { const b = await get('template'); return b ? td.decode(b) : ''; } if (text) await put('template', te.encode(text)); else await drop('template'); },
        raw: (what, bytes) => (bytes ? put(what, bytes) : get(what)), fresh: load,      // свой файл в том же сейфе: им пользуются вайлдкарды (wild.js)
        shrink, url, count: () => Object.keys(items).length,
    };
})();
