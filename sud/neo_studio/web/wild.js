// Вайлдкарды: списки строк и подстановка в промпт. Живут в этом браузере; если введён пароль от превью,
// ещё и в зашифрованном хранилище (keep.js), тогда они одни на всех устройствах. Neo получает только готовые промпты.
window.Wild = (() => {
    'use strict';
    const TOKEN = /__((?:(?!__)[\p{L}\p{N} .\-_/]){1,80}?)__/u, MANY = 400;        // MANY: защита от бесконечных подстановок
    let all = [], sent = '', status = 'local', why = '';
    const subs = new Set(), tell = () => { for (const f of subs) f(); };
    const low = (n) => n.toLowerCase(), alive = () => all.filter((x) => !x.gone).sort((a, b) => a.name.localeCompare(b.name, 'ru', { numeric: true }));
    const find = (n) => { const k = low(n), x = all.find((x) => !x.gone && low(x.name) === k); return x || (n.includes('/') ? find(n.split('/').pop()) : undefined); };
    const clean = (n) => String(n).normalize('NFC').replace(/[^\p{L}\p{N} .\-_]+/gu, '-').replace(/_{2,}/g, '_').replace(/^[\s_.-]+|[\s_.-]+$/g, '').slice(0, 60);
    const cache = new Map();
    function lines(x) {                                                            // пустые строки и комментарии # не считаются
        const c = cache.get(x.name); if (c && c.text === x.text) return c.list;
        const list = x.text.split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));
        cache.set(x.name, { text: x.text, list }); return list;
    }

    // ───── имена внутри текста ─────
    const retoken = (t, old, to) => t.replace(new RegExp('__' + old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '__', 'giu'), () => `__${to}__`);

    // ───── подстановка ─────
    const heavy = (s) => { const m = /^\s*(\d+(?:\.\d+)?)::/.exec(s); return m ? { w: Number(m[1]), s: s.slice(m[0].length) } : { w: 1, s }; };    // «3::текст» выпадает втрое чаще
    function shuffled(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
    function draw(run, key, list) {                                                // без повторов, пока варианты не кончатся
        const opts = list.map(heavy);
        if (opts.some((o) => o.w !== 1)) {
            let r = Math.random() * opts.reduce((a, o) => a + o.w, 0);
            return (opts.find((o) => o.w > 0 && (r -= o.w) < 0) || opts.find((o) => o.w > 0) || opts[0]).s;
        }
        let bag = run.bags.get(key); if (!bag || !bag.length) run.bags.set(key, bag = shuffled(opts));
        return bag.pop().s;
    }
    function brace(t) {                                                            // первая {а|б}: где стоит и какие части
        for (let i = t.indexOf('{'); i >= 0; i = t.indexOf('{', i + 1)) {
            let d = 0, from = i + 1; const parts = [];
            for (let j = i; j < t.length; j++) {
                if (t[j] === '{') d++;
                else if (t[j] === '|' && d === 1) { parts.push(t.slice(from, j)); from = j + 1; }
                else if (t[j] === '}' && !--d) { if (!parts.length) break; parts.push(t.slice(from, j)); return { at: i, end: j + 1, parts, src: t.slice(i, j + 1) }; }
            }
        }
        return null;
    }
    function fill(t, run, got, path) {
        for (let from = 0; ;) {
            const rest = t.slice(from), b = brace(rest), m = TOKEN.exec(rest);
            if (!b && !m) return t;
            if (++run.n > MANY) throw new Error('слишком много подстановок, проверь списки');
            let at, end, value, name = '';
            if (b && (!m || b.at < m.index)) {
                at = b.at; end = b.end;
                const many = /^\s*(\d+)(?:-(\d+))?\$\$(?:([^$]*)\$\$)?/.exec(b.parts[0]);          // {2$$а|б|в}: взять два; {1-2$$ and $$а|б}: свой разделитель
                if (many) {
                    const p = [b.parts[0].slice(many[0].length), ...b.parts.slice(1)], lo = Number(many[1]), hi = Number(many[2] || lo), k = Math.min(p.length, lo + Math.floor(Math.random() * (Math.max(hi - lo, 0) + 1)));
                    value = shuffled(p).slice(0, k).map((s) => heavy(s).s.trim()).join(many[3] ?? ', ');
                } else value = draw(run, b.src, b.parts).trim();
            } else {
                at = m.index; end = at + m[0].length;
                const x = find(m[1]); if (!x) throw new Error(`нет списка «${m[1]}»: загрузи его или убери из промпта`);
                const list = lines(x), mode = run.modes[x.name] || {}; name = x.name;
                if (path.includes(name)) throw new Error(`список «${name}» ссылается сам на себя`);
                if (!list.length) throw new Error(`список «${name}» пустой`);
                if (mode.pin && list.includes(mode.pin)) value = heavy(mode.pin).s;
                else if (mode.seq) { const i = (run.pos[name] ?? mode.pos ?? 0) % list.length; value = heavy(list[i]).s; run.pos[name] = (i + 1) % list.length; }
                else value = draw(run, '_' + name, list);
            }
            value = fill(value, run, null, name ? [...path, name] : path);
            if (got) got.push(name ? `${name}: ${value}` : value);
            t = t.slice(0, from + at) + value + t.slice(from + end); from += at + value.length;
        }
    }
    const has = (t) => !!brace(t) || TOKEN.test(t);
    // Промпт → готовые промпты для count картинок и новые места в списках «по порядку»; null = подставлять нечего
    function expand(text, count, modes = {}) {
        if (!has(text)) return null;
        const run = { modes, bags: new Map(), pos: {}, n: 0 }, out = [], picks = [];
        for (let i = 0; i < count; i++) {
            run.n = 0; const got = [];
            out.push(fill(text, run, got, []).replace(/,(?:[ \t]*,)+/g, ',').replace(/[ \t]{2,}/g, ' ').replace(/^[\s,]+|[\s,]+$/g, '')); picks.push(got.filter(Boolean));
        }
        if (out.some((x) => !x)) throw new Error('после подстановки промпт вышел пустым');
        return { prompts: out, picks, pos: run.pos };
    }

    // ───── этот браузер ─────
    const db = (mode, fn) => new Promise((ok, no) => {
        const o = indexedDB.open('sudwild', 1);
        o.onupgradeneeded = () => o.result.createObjectStore('k'); o.onerror = () => no(o.error);
        o.onsuccess = () => { const d = o.result, t = d.transaction('k', mode), q = fn(t.objectStore('k')); t.oncomplete = () => { d.close(); ok(q.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; };
    });
    const local = () => db('readwrite', (s) => s.put(all, 'lists'));
    // ───── общее хранилище: сливаем по спискам, у каждого побеждает более свежая правка ─────
    const pipe = async (bytes, s) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer());
    function merge(a, b) { const m = new Map(); for (const x of [...a, ...b]) { const k = low(x.name), y = m.get(k); if (!y || x.at > y.at) m.set(k, x); } return [...m.values()]; }
    const print = (a) => JSON.stringify([...a].sort((x, y) => (low(x.name) < low(y.name) ? -1 : 1)));
    let chain = Promise.resolve();
    const sync = () => (chain = chain.then(async () => {
        await Keep.ready;
        if (Keep.state() !== 'open') { status = 'local'; tell(); return; }
        try {
            await Keep.fresh();
            const raw = await Keep.raw('wild'), far = raw ? JSON.parse(new TextDecoder().decode(await pipe(raw, new DecompressionStream('gzip')))) : [];
            const sum = merge(all, far), now = print(sum);
            if (now !== print(all)) { all = sum; await local().catch(() => {}); }
            if (now !== print(far)) await Keep.raw('wild', await pipe(new TextEncoder().encode(now), new CompressionStream('gzip')));
            status = 'ok'; why = '';
        } catch (e) { status = 'err'; why = e.message; }
        tell();
    }));
    // ───── переводы строк: английская строка → русский текст. Лежат так же, как списки: здесь и шифром в общем хранилище ─────
    let ru = {}, later = 0; const recent = new Set();      // recent: переведено только что, строка может быть ещё не сохранена
    const core = (l) => heavy(l.trim()).s.trim(), printRu = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
    const inUse = (o) => { const u = new Set(alive().flatMap(lines).map(core)), n = {}; for (const k of Object.keys(o)) if (u.has(k) || recent.has(k)) n[k] = o[k]; return n; };       // строки больше нет, и перевод не храним
    const syncRu = () => (chain = chain.then(async () => {
        const far0 = status === 'ok' && await Keep.raw('wildru').catch(() => undefined);
        if (far0 === undefined || status !== 'ok') { await db('readwrite', (s) => s.put(ru, 'ru')).catch(() => {}); return; }
        try {
            const far = far0 ? Object.fromEntries(JSON.parse(new TextDecoder().decode(await pipe(far0, new DecompressionStream('gzip'))))) : {};
            ru = inUse({ ...far, ...ru }); await db('readwrite', (s) => s.put(ru, 'ru')).catch(() => {});
            if (printRu(ru) !== printRu(far)) await Keep.raw('wildru', await pipe(new TextEncoder().encode(printRu(ru)), new CompressionStream('gzip')));
        } catch { /* перевод останется в этом браузере до следующего раза */ }
        tell();
    }));
    async function translate(texts, to, step, save = true) {                                    // step(сколько готово) → false = хватит
        const out = [];
        for (let i = 0; i < texts.length;) {
            let n = 0, size = 0; while (i + n < texts.length && n < 40 && (!n || size + texts[i + n].length < 8000)) size += texts[i + n++].length;
            const part = texts.slice(i, i + n); let r;
            try { r = await fetch('/sudkeep/translate', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Sud': '1' }, body: JSON.stringify({ texts: part, to }) }); } catch { throw new Error('переводчик не отвечает'); }
            const a = await r.json().catch(() => null); if (!r.ok || !a || !Array.isArray(a.texts)) throw new Error((a && a.error) || 'переводчик ответил ошибкой ' + r.status);
            a.texts.forEach((t, k) => {
                t = t.replace(/\s*\n\s*/g, ' ').trim(); if (/^\p{Ll}/u.test(part[k]) && !/^\p{Lu}{2}/u.test(t)) t = t.replace(/^./u, (c) => c.toLowerCase());      // «a red dress», а не «A red dress»
                if (save) { const en = to === 'RU' ? part[k] : t; ru[en] = to === 'RU' ? t : part[k]; recent.add(en); }
                out.push(t);
            });
            i += n; if (save) { clearTimeout(later); later = setTimeout(syncRu, 1500); } if (step && step(i) === false) break;
        }
        return out;
    }
    async function keep() {
        let bad = ''; try { await local(); } catch { bad = 'браузер не дал сохранить списки'; }
        tell(); sync(); if (bad) throw new Error(bad);
    }
    const stamp = (old) => Math.max(Date.now(), (old ? old.at : 0) + 1);
    function put(name, text) { const i = all.findIndex((x) => low(x.name) === low(name)), n = { name, text, at: stamp(all[i]) }; if (i < 0) all.push(n); else all[i] = n; }
    function bury(name) { const i = all.findIndex((x) => low(x.name) === low(name)); if (i >= 0) all[i] = { name: all[i].name, text: '', at: stamp(all[i]), gone: true }; }

    const ready = db('readonly', (s) => s.get('lists')).then((a) => { if (Array.isArray(a)) all = merge(all, a); }, () => {}).then(() => db('readonly', (s) => s.get('ru'))).then((o) => { if (o) ru = { ...o, ...ru }; }, () => {}).then(() => { tell(); sync(); return syncRu(); });
    let was = ''; Keep.onchange(() => { const s = Keep.state(); if (s !== was) { was = s; sync(); syncRu(); } });
    let last = Date.now(); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 20000) { last = Date.now(); sync(); syncRu(); } });     // вернулись на страницу: вдруг правили на телефоне

    async function read(file) {
        const b = new Uint8Array(await file.arrayBuffer());
        if (b.length > 3e6) throw new Error(`«${file.name}» слишком большой для списка`);
        if (b.includes(0)) throw new Error(`«${file.name}» не похож на текст`);
        let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { t = new TextDecoder('windows-1251').decode(b); }
        return t.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    }
    return {
        ready, onchange: (f) => { subs.add(f); return () => subs.delete(f); }, list: alive, core, retoken, translate, ru: (k) => (Object.hasOwn(ru, k) ? ru[k] : ''), find, lines, clean, expand, has, sync,
        state: () => status, why: () => why, token: (n) => `__${n}__`,
        async save(name, text, old) { if (old && low(old) !== low(name)) bury(old); put(name, text); await keep(); },
        async rename(old, to) {                                                    // имя меняется и там, где список вставлен в другие; отдаёт, в скольких поправили
            const x = find(old), hit = alive().filter((y) => y !== x && retoken(y.text, old, to) !== y.text);
            if (low(old) !== low(to)) bury(old); put(to, retoken(x.text, old, to)); for (const y of hit) put(y.name, retoken(y.text, old, to));
            await keep(); return hit.length;
        },
        async drop(name) { bury(name); await keep(); },
        async load(files) {                                                        // .txt = список, .json = наша копия всех списков; отдаёт итог и как вернуть
            const got = [], bad = [];
            for (const f of files) {
                try {
                    const t = await read(f);
                    if (/\.json$/i.test(f.name)) { const d = JSON.parse(t); if (!d || !Array.isArray(d.wildcards)) throw new Error(`«${f.name}» не наша копия списков`); for (const x of d.wildcards) if (clean(x.name)) got.push([clean(x.name), String(x.text)]); } else {
                        if (!/\.txt$/i.test(f.name)) throw new Error(`«${f.name}»: нужен .txt`);
                        const n = clean(f.name.replace(/\.txt$/i, '')); if (!n) throw new Error(`«${f.name}»: странное имя`);
                        got.push([n, t]);
                    }
                } catch (e) { bad.push(e instanceof SyntaxError ? `«${f.name}» не читается` : e.message); }
            }
            const before = got.map(([n]) => [n, find(n)]), fresh = before.filter(([, x]) => !x).length, upd = before.filter(([, x], i) => x && x.text !== got[i][1]).length;
            for (const [n, t] of got) put(n, t);
            if (got.length) await keep();
            return { fresh, upd, same: got.length - fresh - upd, bad, undo: async () => { for (const [n, x] of before) if (x) put(x.name, x.text); else bury(n); await keep(); } };
        },
        backup: () => JSON.stringify({ wildcards: alive().map(({ name, text }) => ({ name, text })) }, null, 1),
    };
})();
