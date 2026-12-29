// Пресеты промптов: целые, кусочки и папки. Живут в этом браузере, а с паролем от превью ещё и шифром в общем хранилище (keep.js), как вайлдкарды.
// Запись: { id, at, kind: 'full' | 'bit' | 'dir', name, text, neg, loras, size, dir, hue, old: [прошлые версии], gone }
window.Pre = (() => {
    'use strict';
    let all = [], status = 'local', why = '', chain = Promise.resolve();
    const subs = new Set(), tell = () => { for (const f of subs) f(); };
    const db = (mode, fn) => new Promise((ok, no) => {
        const o = indexedDB.open('sudpre', 1);
        o.onupgradeneeded = () => o.result.createObjectStore('k'); o.onerror = () => no(o.error);
        o.onsuccess = () => { const d = o.result, t = d.transaction('k', mode), q = fn(t.objectStore('k')); t.oncomplete = () => { d.close(); ok(q.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; };
    });
    const local = () => db('readwrite', (s) => s.put(all, 'all'));
    const pipe = async (bytes, s) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer());
    const merge = (a, b) => { const m = new Map(); for (const x of [...a, ...b]) { const y = m.get(x.id); if (!y || x.at > y.at) m.set(x.id, x); } return [...m.values()]; };      // у каждого пресета побеждает более свежая правка
    const print = (a) => JSON.stringify([...a].sort((x, y) => (x.id < y.id ? -1 : 1)));
    const sync = () => (chain = chain.then(async () => {
        await Keep.ready;
        if (Keep.state() !== 'open') { status = 'local'; tell(); return; }
        try {
            await Keep.fresh();
            const raw = await Keep.raw('presets'), far = raw ? JSON.parse(new TextDecoder().decode(await pipe(raw, new DecompressionStream('gzip')))) : [];
            const sum = merge(all, far), now = print(sum);
            if (now !== print(all)) { all = sum; await local().catch(() => {}); }
            if (now !== print(far)) await Keep.raw('presets', await pipe(new TextEncoder().encode(now), new CompressionStream('gzip')));
            status = 'ok'; why = '';
        } catch (e) { status = 'err'; why = e.message; }
        tell();
    }));
    async function put(...items) {
        for (const x of items) { const i = all.findIndex((y) => y.id === x.id), n = { ...x, at: Math.max(Date.now(), (i < 0 ? 0 : all[i].at) + 1) }; if (i < 0) all.push(n); else all[i] = n; }
        let bad = ''; try { await local(); } catch { bad = 'браузер не дал сохранить пресет'; }
        tell(); sync(); if (bad) throw new Error(bad);
    }
    const ready = db('readonly', (s) => s.get('all')).then((a) => { if (Array.isArray(a)) all = merge(all, a); }, () => {}).then(() => { tell(); return sync(); });
    let was = ''; Keep.onchange(() => { const s = Keep.state(); if (s !== was) { was = s; sync(); } });
    let last = Date.now(); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 20000) { last = Date.now(); sync(); } });
    return {
        ready, sync, put, onchange: (f) => { subs.add(f); return () => subs.delete(f); }, state: () => status, why: () => why,
        list: (kind) => all.filter((x) => !x.gone && x.kind === kind).sort((a, b) => a.name.localeCompare(b.name, 'ru', { numeric: true })),
        get: (id) => all.find((x) => x.id === id && !x.gone), id: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        drop: (id) => { const x = all.find((y) => y.id === id); return x ? put({ id, kind: x.kind, name: '', gone: true }) : Promise.resolve(); },
    };
})();
