// Вкладка «Мои коллекции»: личные коллекции civitai. Ключ живёт на сервере, сюда приходят только карточки.
// Один код на два места: обычный Neo и окно в /sud. Что делают кнопки «В промпт», «Выбрать»…, решает H (/sud даёт свой SudcolHost).
(function () {
    const LS = 'sudcol-';
    const mem = { get: (k, d) => { try { return localStorage.getItem(LS + k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(LS + k, v); } catch { /* приватный режим */ } } };
    const S = { cols: [], cur: null, items: [], state: { local: [], jobs: [], free_gb: 0 }, find: '', mine: false, sort: mem.get('sort', ''), hide: mem.get('hide', '0') === '1', pick: {}, busy: false, err: '' };
    let root, grid, timer = null, turn = 0;
    const cards = new Map();

    function el(tag, props, ...kids) {
        const e = document.createElement(tag);
        for (const [k, v] of Object.entries(props || {})) {
            if (k === 'on') for (const [n, f] of Object.entries(v)) e.addEventListener(n, f);
            else if (k in e) e[k] = v; else e.setAttribute(k, v);
        }
        e.append(...kids.filter((x) => x !== null && x !== undefined && x !== false));
        return e;
    }
    const svg = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const DIR = '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>';   // Lucide, ISC
    const ICON = { pic: svg('<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>'), x: svg('<path d="M18 6 6 18M6 6l12 12"/>'), left: svg('<path d="m15 18-6-6 6-6"/>'), right: svg('<path d="m9 18 6-6-6-6"/>'), folder: svg(DIR), minus: svg(DIR + '<path d="M9 13h6"/>') };
    async function call(path, body) {
        const r = await fetch(H.base + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Sudcol': '1' }, body: JSON.stringify(body) } : {});
        const d = await r.json().catch(() => null);
        if (!r.ok || d === null) throw new Error((d && d.error) || 'Neo не ответил, попробуй ещё раз');
        return d;
    }
    const size = (mb) => (mb >= 1024 ? (mb / 1024).toFixed(1) + ' ГБ' : Math.max(1, Math.round(mb)) + ' МБ');

    // ───── промпт ─────
    const area = () => gradioApp().querySelector('#txt2img_prompt textarea');
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const tagRe = (stem) => new RegExp('<lora:' + esc(stem) + ':[^>]*>', 'g');
    const inPrompt = (stem) => { const a = area(); return !!a && tagRe(stem).test(a.value); };
    function write(text) { const a = area(); a.value = text; updateInput(a); }
    function addText(t) { const a = area(), v = a.value.trimEnd(); write(v ? v + (/[,.]$/.test(v) ? ' ' : ', ') + t : t); }
    const led = new Set();                                                         // слова лор стоят в начале промпта, по порядку нажатий
    function front(t, w, known) {
        let i = 0;
        for (let hit = true; hit;) {
            const from = i + t.slice(i).match(/^[\s,]*/)[0].length;
            hit = known.find((k) => t.startsWith(k, from) && (/,\s*$/.test(k) || /^\s*(,|$)/.test(t.slice(from + k.length))));
            if (hit) i = from + hit.length;
        }
        const tail = t.slice(i).replace(/^[\s,]+/, '');
        return [t.slice(0, i).trimStart(), w, tail].filter(Boolean).reduce((a, b) => a + (/,\s*$/.test(a) ? ' ' : ', ') + b);
    }
    function addWord(w) { if (!w || area().value.includes(w)) return; write(front(area().value, w, [...led].sort((a, b) => b.length - a.length))); led.add(w); }
    function dropText(t) { write(area().value.replace(t, '').replace(/(,\s*){2,}/g, ', ').replace(/^[\s,]+|[\s,]+$/g, '')); }
    const weight = (id, ver) => String(H.weight(id, ver) ?? mem.get('w' + id, '1'));
    const H = window.SudcolHost || {                                               // обычный Neo: лоры живут тегами в промпте txt2img
        base: './sudcol/', label: 'В промпт', early: false,                        // early: можно ли брать лору, которой ещё нет на диске
        weight: () => null, word: addWord, has: (x) => !!x.stem && inPrompt(x.stem),
        weigh: (x, n) => { if (inPrompt(x.stem)) write(area().value.replace(tagRe(x.stem), `<lora:${x.stem}:${n}>`)); },
        drop: (x) => { write(area().value.replace(tagRe(x.stem), '')); dropText(x.words[0] || ''); return 'Убрал из промпта'; },
        add: (x, n) => { addWord(x.words[0]); addText(`<lora:${x.stem}:${n}>`); return 'Добавил в промпт txt2img с силой ' + n; },
        take(text, list) {                                                         // list нет: свои лоры в промпте остаются; есть: ставим скачанные лоры с картинки
            const old = area().value, got = (list || []).filter((i) => i.have), tags = list ? got.map((i) => `<lora:${i.have.stem}:${i.weight}>`) : old.match(/<lora:[^>]*>/g) || [];
            write([text, ...tags].join(tags.length ? ', ' : ''));
            return { say: !list ? 'Промпт заменён' : got.length < list.length ? `Взял промпт, лор: ${got.length} из ${list.length}, остальные сначала скачай` : 'Взял промпт и лоры: ' + got.length, undo: () => write(old) };
        },
        async choose(have) {
            gradioApp().getElementById('forge_refresh_checkpoint')?.click();       // Neo узнаёт о новом файле
            note('Переключаю модель…');
            await new Promise((r) => setTimeout(r, 2000));
            selectCheckpoint('civitai/' + have.file, []);                          // [] = энкодер и VAE не трогать
            const box = () => gradioApp().querySelector('#setting_sd_model_checkpoint input')?.value || '';
            for (let i = 0; i < 24 && !box().includes(have.stem); i++) await new Promise((r) => setTimeout(r, 500));
            return box().includes(have.stem) ? 'Модель выбрана: ' + have.title : 'Не переключилась сама: выбери её в поле Checkpoint сверху';
        },
    };
    const choose = async (have) => { try { note(await H.choose(have)); } catch (e) { note(e.message); } paint(); };

    // ───── данные ─────
    async function pull() {
        clearTimeout(timer);
        const before = S.state.local.length;
        try { S.state = await call('state'); } catch { /* повторим */ }
        const active = S.state.jobs.some((j) => j.state === 'run' || j.state === 'wait');
        if (S.state.local.length !== before) head();
        paint();
        if (active) timer = setTimeout(pull, 1200);
    }
    async function loadCols() {
        S.err = '';
        try {
            S.cols = await call('collections');
            const last = Number(mem.get('last', 0));
            if (!S.cols.some((c) => c.id === S.cur)) S.cur = (S.cols.find((c) => c.id === last) || S.cols[0] || {}).id || null;
        } catch (e) { S.err = e.message; }
    }
    async function open(id, fresh) {
        const my = ++turn;
        S.cur = id; mem.set('last', id); S.items = []; S.next = ''; S.busy = true; S.err = '';
        head(); build();
        try {
            const pics = colOf(id)?.type === 'Image';
            const d = !id ? [] : pics ? await call('images?id=' + id) : await call('items?id=' + id + (fresh ? '&fresh=true' : ''));
            if (my !== turn) return;
            S.items = pics ? d.items : d; S.next = pics ? d.next : '';
        } catch (e) { if (my !== turn) return; S.err = e.message; }
        S.busy = false;
        head(); build();
    }
    async function refresh() {
        S.busy = true; head(); H.edited?.();
        const old = S.cur;
        await loadCols();
        if (S.err) { S.busy = false; head(); build(); return; }
        await open(S.cur, true);
        if (old && old !== S.cur) note('Этой коллекции на civitai больше нет');
        pull();
    }
    function note(text, undo) {
        const n = root.querySelector('.sc-note');
        ([...root.querySelectorAll('dialog[open]')].pop() || root).append(n);      // поверх открытого окна
        n.replaceChildren(text); n.classList.add('on'); n.classList.toggle('act', !!undo);
        const off = () => n.classList.remove('on', 'act');
        if (undo) n.append(el('button', { type: 'button', textContent: 'Вернуть', on: { click: () => { off(); undo(); } } }));
        clearTimeout(note.t); note.t = setTimeout(off, undo ? 8000 : 4500);
    }
    const colOf = (id) => S.cols.find((c) => c.id === id);
    const colName = (id) => colOf(id)?.name || '';
    const isPics = () => !S.mine && colOf(S.cur)?.type === 'Image';
    async function morePics() {                                                    // следующая страница коллекции с картинками
        if (!S.next || S.more) return;
        const my = turn; S.more = true;
        try { const d = await call('images?' + new URLSearchParams({ id: S.cur, cursor: S.next })); if (my === turn) { S.items.push(...d.items); S.next = d.next; } } catch (e) { note(e.message); }
        S.more = false;
        if (my === turn) build();
    }
    const sortCols = () => S.cols.sort((a, b) => (a.type !== 'Model') - (b.type !== 'Model') || a.name.toLowerCase().localeCompare(b.name.toLowerCase()));

    // ───── правка коллекций на civitai ─────
    function dialog(title, ...kids) {
        const d = el('dialog', { className: 'sc-dlg', ariaLabel: title }, el('h3', { textContent: title }), ...kids);
        d.addEventListener('keydown', (e) => e.stopPropagation());                 // Esc в Neo останавливает рисование
        d.addEventListener('click', (e) => {                                      // мимо окна = закрыть; поля самого окна не считаются
            const r = d.getBoundingClientRect();
            if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
        });
        d.addEventListener('close', () => { if (d.querySelector('.sc-note')) root.append(d.querySelector('.sc-note')); d.remove(); });
        d.tabIndex = -1;
        root.append(d); d.showModal(); d.focus();
        return d;
    }
    // Большое окно: стоит по центру, тянется за края и углы, размер помнит браузер. Двойной щелчок по краю = как было.
    function resizable(d) {
        const put = (w, h) => { d.style.setProperty('--w', w ? w + 'px' : ''); d.style.setProperty('--h', h ? h + 'px' : ''); };
        const [w0, h0] = mem.get('win', '').split('x').map(Number);
        if (w0 && h0) put(w0, h0);
        for (const side of ['l', 'r', 't', 'b', 'bl', 'br']) {
            const g = el('div', { className: 'sc-rs ' + side, title: 'Потяни, чтобы изменить размер. Двойной щелчок: вернуть' });
            g.addEventListener('pointerdown', (e) => {
                e.preventDefault(); g.setPointerCapture(e.pointerId);
                const r = d.getBoundingClientRect(), x = e.clientX, y = e.clientY;
                const kx = side.includes('l') ? -2 : side.includes('r') ? 2 : 0, ky = side === 't' ? -2 : side.includes('b') ? 2 : 0;   // по центру: растёт в обе стороны
                let w = r.width, h = r.height, moved = false;
                const move = (n) => { moved = true; w = Math.round(Math.min(innerWidth - 16, Math.max(420, r.width + (n.clientX - x) * kx))); h = Math.round(Math.min(innerHeight - 16, Math.max(320, r.height + (n.clientY - y) * ky))); put(w, h); };
                const up = () => { g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up); if (moved) mem.set('win', w + 'x' + h); };
                g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
            });
            g.addEventListener('dblclick', () => { put(0, 0); mem.set('win', ''); });
            d.append(g);
        }
        const ro = new ResizeObserver(() => d.classList.toggle('two', d.clientWidth >= 860));
        ro.observe(d); d.addEventListener('close', () => ro.disconnect());
    }
    async function drop(m) {
        const cid = S.cur, at = S.items.indexOf(m);
        if (at < 0) return;
        S.items.splice(at, 1); build();
        const back = () => { if (S.cur === cid && !S.items.includes(m)) { S.items.splice(at, 0, m); build(); } };
        try { await call('save', { item: m.id, remove: [cid] }); H.edited?.(); } catch (e) { back(); note(e.message); return; }
        note(`Убрал из «${colName(cid)}»`, async () => {
            try { await call('save', { item: m.id, add: [cid] }); H.edited?.(); back(); note('Вернул в коллекцию'); } catch (e) { note(e.message); }
        });
    }
    async function folders(m, type = 'Model') {
        const cols = () => S.cols.filter((c) => c.type === type);
        const list = el('div', { className: 'sc-list', textContent: 'Смотрю, где лежит…' }), bad = el('small', { className: 'bad' });
        const name = el('input', { type: 'text', disabled: true, maxLength: 30, placeholder: 'Новая коллекция', ariaLabel: 'Новая коллекция', on: { keydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); add.click(); } } } });
        const add = el('button', { type: 'button', textContent: 'Создать', disabled: true }), save = el('button', { type: 'button', className: 'sc-btn main', textContent: 'Сохранить', disabled: true });
        const d = dialog(m.name, list, el('div', { className: 'sc-row' }, name, add), bad, el('div', { className: 'sc-row end' }, el('button', { type: 'button', textContent: 'Отмена', on: { click: () => d.close() } }), save));
        let had;
        try { had = new Set(await call('where?type=' + type + '&item=' + m.id)); } catch (e) { list.textContent = ''; bad.textContent = e.message; return; }
        const now = new Set(had);
        const draw = () => list.replaceChildren(...cols().map((c) => el('label', {}, el('input', { type: 'checkbox', checked: now.has(c.id), on: { change: (e) => { now[e.target.checked ? 'add' : 'delete'](c.id); } } }), c.name)));
        draw(); name.disabled = add.disabled = save.disabled = false;             // раньше нельзя: поле схватит фокус, и на телефоне вылезет клавиатура
        add.onclick = async () => {
            if (!name.value.trim()) { name.focus(); return; }
            add.disabled = true; bad.textContent = '';
            try { const c = await call('create', { name: name.value, type }); S.cols.push(c); H.edited?.(); sortCols(); now.add(c.id); name.value = ''; draw(); head(); } catch (e) { bad.textContent = e.message; }
            add.disabled = false;
        };
        save.onclick = async () => {
            const mine = new Set(cols().map((c) => c.id));                         // чужие и скрытые коллекции не трогаем
            const plus = [...now].filter((x) => !had.has(x)), minus = [...had].filter((x) => !now.has(x) && mine.has(x));
            if (!plus.length && !minus.length) { d.close(); return; }
            save.disabled = true; bad.textContent = '';
            try { await call('save', { item: m.id, type, add: plus, remove: minus }); H.edited?.(); } catch (e) { bad.textContent = e.message; save.disabled = false; return; }
            d.close();
            if (!S.mine && minus.includes(S.cur)) { S.items = S.items.filter((x) => x.id !== m.id); build(); }
            else if (!S.mine && plus.includes(S.cur)) open(S.cur, true);
            note('Сохранил на civitai');
        };
    }
    function naming(id) {
        const bad = el('small', { className: 'bad' }), inp = el('input', { type: 'text', maxLength: 30, value: id ? colName(id) : '', ariaLabel: 'Название коллекции', placeholder: 'Название, до 30 знаков' });
        const kind = el('select', { ariaLabel: 'Для чего', style: 'margin-top:8px;font-size:14px' }, el('option', { value: 'Model', textContent: 'Для моделей и лор' }), el('option', { value: 'Image', textContent: 'Для картинок' }));
        const ok = el('button', { type: 'submit', className: 'sc-btn main', textContent: id ? 'Переименовать' : 'Создать' });
        const d = dialog(id ? 'Переименовать коллекцию' : 'Новая коллекция', el('form', { on: { submit: async (e) => {
            e.preventDefault(); ok.disabled = true; bad.textContent = '';
            try {
                const c = await call(id ? 'rename' : 'create', id ? { id, name: inp.value, type: colOf(id).type } : { name: inp.value, type: kind.value });
                if (id) colOf(id).name = c.name; else S.cols.push(c);
                H.edited?.(); sortCols(); head(); d.close(); note(id ? 'Переименовал на civitai' : 'Создал: ' + c.name);
            } catch (x) { bad.textContent = x.message; ok.disabled = false; }
        } } }, inp, !id && kind, bad, el('div', { className: 'sc-row end' }, el('button', { type: 'button', textContent: 'Отмена', on: { click: () => d.close() } }), ok)));
        inp.focus(); inp.select();
    }
    const act = async (path, body) => { try { await call(path, body); } catch (e) { note(e.message); } pull(); H.changed?.(); };

    // ───── шапка ─────
    function head() {
        const h = root.querySelector('.sc-chips');
        h.replaceChildren(...S.cols.map((c) => el('button', { type: 'button', className: 'sc-chip' + (c.id === S.cur && !S.mine ? ' on' : ''), title: c.type === 'Image' ? 'Коллекция картинок' : '', innerHTML: c.type === 'Image' ? ICON.pic : '', on: { click: () => { S.mine = false; open(c.id); } } }, c.name)),
            el('button', { type: 'button', className: 'sc-chip add', textContent: '+ Новая', on: { click: () => naming(0) } }));
        root.querySelector('.sc-ren').disabled = !S.cur || S.mine;
        root.querySelector('.sc-sort').hidden = isPics();
        root.querySelector('.sc-top input').placeholder = isPics() ? 'Поиск по автору' : 'Поиск в коллекции';
        const m = root.querySelector('.sc-mine');
        m.textContent = 'Скачано: ' + S.state.local.length; m.classList.toggle('on', S.mine);
        root.querySelector('.sc-hide').classList.toggle('on', S.hide);
        root.querySelector('.sc-free').textContent = 'свободно ' + S.state.free_gb + ' ГБ';
        root.querySelector('.sc-refresh').disabled = S.busy;
        root.classList.toggle('sc-blur', S.hide);
    }

    // ───── карточки ─────
    const fromLocal = (x) => ({ id: x.model, name: x.title, type: x.kind === 'ckpt' ? 'Checkpoint' : 'LORA', kind: x.kind, best: x.version, versions: [{ id: x.version, name: x.vname, base: '', words: x.words, img: x.img, paid: '', files: [{ id: x.file_id, name: x.file, mb: x.mb }] }] });
    function build() {
        const q = S.find.toLowerCase(), more = root.querySelector('.sc-pmore');
        grid.className = isPics() ? 'sc-gal' : 'sc-grid';
        more.replaceChildren();
        if (isPics()) {
            const pics = S.items.filter((x) => !q || x.user.toLowerCase().includes(q));
            cards.clear();
            const say = S.err || (S.busy ? 'Читаю коллекцию с civitai…' : !pics.length ? (q ? 'Ничего не нашлось' : 'В этой коллекции пусто') : '');
            root.querySelector('.sc-msg').textContent = say;
            const G = q ? { items: pics, next: '' } : { get items() { return S.items; }, get next() { return S.next; } };
            grid.replaceChildren(...(S.err || S.busy ? [] : pics.map((x, i) => tile(x, i, () => view(G, i, morePics)))));
            if (S.next && !S.busy && !S.err) more.append(el('button', { type: 'button', textContent: 'Ещё картинки', on: { click: (e) => { e.target.disabled = true; morePics(); } } }));
            return;
        }
        const list = (S.mine ? S.state.local.map(fromLocal) : S.items).filter((m) => !q || m.name.toLowerCase().includes(q) || m.versions.some((v) => v.words.some((w) => w.toLowerCase().includes(q))));
        const mb = (m) => (m.versions.find((v) => v.id === m.best)?.files[0]?.mb) || 0;
        if (S.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
        if (S.sort === 'small') list.sort((a, b) => mb(a) - mb(b));
        if (S.sort === 'big') list.sort((a, b) => mb(b) - mb(a));
        cards.clear();
        let msg = '';
        if (S.err && !S.mine) msg = S.err;
        else if (S.busy && !S.mine) msg = 'Читаю коллекцию с civitai…';
        else if (!list.length) msg = q ? 'Ничего не нашлось' : S.mine ? 'Пока ничего не скачано' : 'В этой коллекции пусто';
        root.querySelector('.sc-msg').textContent = msg;
        grid.replaceChildren(...(msg ? [] : list.map(card)));
        if (win && !cards.has(win.key)) win.d.close();
        paint();
    }
    function card(m) {
        const c = el('article', { className: 'sc-card' });
        const key = (S.mine ? 'L' + m.versions[0].files[0].id : m.id);
        const v = () => m.versions.find((x) => x.id === (S.pick[key]?.v ?? m.best)) || m.versions[0];
        const f = () => { const x = v(); return x && (x.files.find((y) => y.id === S.pick[key]?.f) || x.files[0]); };
        function draw() {
            const cv = v(), cf = f();
            const own = m.kind === 'lora' && H.face;                               // в /sud: своё превью, если есть; размытие у него своё
            const pic = el('div', { className: 'sc-pic' + (!own && cv?.img?.adult ? ' adult' : '') });
            if (own) pic.append(own(m.id, cv?.img));
            else if (cv?.img) pic.append(el('img', { src: cv.img.url, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer', on: { error: (e) => e.target.remove() } }));
            if (cv?.paid) pic.append(el('span', { className: 'sc-paid', textContent: cv.paid }));
            pic.append(el('button', { type: 'button', className: 'sc-open', title: 'Подробности и галерея', ariaLabel: 'Подробности: ' + m.name, on: { click: () => details(key) } }));
            pic.append(el('span', { className: 'sc-kind', textContent: m.kind === 'ckpt' ? 'чекпоинт' : m.type || '?' }));
            const ic = (i, t, fn) => el('button', { type: 'button', title: t, ariaLabel: t, innerHTML: ICON[i], on: { click: fn } });
            pic.append(el('div', { className: 'sc-ic' }, ic('folder', 'Коллекции этой модели', () => folders(m)), !S.mine && ic('minus', 'Убрать из этой коллекции (файл на диске останется)', () => drop(m))));
            const body = el('div', { className: 'sc-body' }, el('a', { className: 'sc-name', href: 'https://civitai.red/models/' + Number(m.id) + (cv ? '?modelVersionId=' + Number(cv.id) : ''), target: '_blank', rel: 'noreferrer', textContent: m.name, title: m.name }));
            const sel = (label, opts, val, set) => el('select', { ariaLabel: label, title: label, on: { change: (e) => { set(Number(e.target.value)); draw(); one(key); } } }, ...opts.map(([i, t]) => el('option', { value: i, textContent: t, selected: i === val })));
            if (cv) {
                if (m.versions.length > 1) body.append(sel('Версия', m.versions.map((x) => [x.id, x.name + ' · ' + x.base]), cv.id, (i) => { S.pick[key] = { v: i }; }));
                else body.append(el('small', { textContent: [cv.name, cv.base].filter(Boolean).join(' · ') }));
                if (cv.files.length > 1) body.append(sel('Файл', cv.files.map((x) => [x.id, size(x.mb) + ' · ' + x.name]), cf.id, (i) => { S.pick[key] = { v: cv.id, f: i }; }));
                if (cv.words.length) body.append(el('div', { className: 'sc-words' }, ...cv.words.map((w) => el('button', { type: 'button', textContent: w, title: 'Добавить в промпт: ' + w, on: { click: () => { H.word(w); note('Слово добавлено в промпт'); } } }))));
            }
            const foot = el('div', { className: 'sc-foot' });
            c.replaceChildren(pic, body, foot);
            c._foot = foot;
        }
        c._draw = draw;
        draw();
        cards.set(key, { m, c, v, f });
        return c;
    }
    function one(key) {
        const e = cards.get(key);
        fill(e, e.c._foot);
        if (win && win.key === key) fill(e, win.foot);
    }
    function fill({ m, c, v, f }, foot) {
        const cv = v(), cf = f();
        if (foot.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;   // не сбиваем ввод силы
        const btn = (t, cls, fn, title) => el('button', { type: 'button', className: 'sc-btn ' + cls, textContent: t, title: title || t, on: { click: fn } });
        const have = cf && S.state.local.find((x) => x.file_id === cf.id);
        const job = cf && S.state.jobs.find((j) => j.file === cf.id && (j.state !== 'ok'));
        c.classList.toggle('have', !!have);
        if (!cf) return foot.replaceChildren(el('small', { textContent: 'Недоступна: удалена, скрыта или нет подходящего файла' }));
        if (have && m.kind === 'lora') {
            const on = H.has(have), x = { ...have, base: cv.base };
            const w = el('input', { type: 'number', step: 0.1, min: -2, max: 3, value: weight(m.id, have.version), ariaLabel: 'Сила LoRA', title: 'Сила LoRA', on: { change: (e) => {
                const n = Number(e.target.value); if (!Number.isFinite(n) || e.target.value === '') { e.target.value = weight(m.id, have.version); return; }
                mem.set('w' + m.id, n); if (H.has(have)) H.weigh(have, n);
            } } });
            const go = btn(on ? 'Убрать' : H.label, on ? 'on' : 'main', () => { note(H.has(have) ? H.drop(have) : H.add(x, Number(weight(m.id, have.version)))); paint(); });
            return foot.replaceChildren(go, w, del(btn, have));
        }
        if (have) return foot.replaceChildren(btn('Выбрать', 'main', () => choose({ ...have, base: cv.base }), 'Сделать основной моделью'), del(btn, have));
        if (job && job.state !== 'err') {
            const p = job.total ? Math.min(100, Math.round(job.done / job.total * 100)) : 0;
            return foot.replaceChildren(el('div', { className: 'sc-bar' }, el('i', { style: `width:${p}%` }), el('span', { textContent: job.state === 'wait' ? 'в очереди' : p + '%' })), btn('Стоп', '', () => act('cancel', { id: job.id })));
        }
        const soon = H.early && m.kind === 'lora' && !cv.paid && { model: m.id, version: cv.id, title: m.name, vname: cv.name, words: cv.words, img: cv.img, paid: '', base: cv.base };
        foot.replaceChildren(...(soon ? [btn(H.has(soon) ? 'Убрать' : H.label, H.has(soon) ? 'on' : 'main', () => { note(H.has(soon) ? H.drop(soon) : H.add(soon, Number(weight(m.id, soon.version)))); moved(); }, 'Скачается сама')] : []),
            btn('Скачать · ' + size(cf.mb), cv.paid || soon ? 'wide' : 'main', () => act('download', { version: cv.id, file: cf.id })),
            ...(job ? [el('small', { className: 'bad', textContent: job.error })] : cv.paid ? [el('small', { textContent: 'Скачается, только если купил на civitai' })] : []));
    }
    function del(btn, have) {
        const b = btn('Удалить', 'del', () => {
            if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Точно?'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Удалить'; }, 3000); return; }
            if (have.kind === 'lora' && H.has(have)) H.drop(have);
            call('delete', { file_id: have.file_id }).then(() => note('Удалил с диска'), (e) => note(e.message)).then(pull).then(() => { S.mine && build(); H.changed?.(); });
        }, 'Удалить файл с диска');
        return b;
    }

    // ───── окно модели: описание и галерея ─────
    let win = null, vpaint = null;                                                 // открытое окно модели; перерисовка кнопок в окне картинки
    const KEEP = new Set(['P', 'BR', 'UL', 'OL', 'LI', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'CODE', 'PRE', 'BLOCKQUOTE', 'HR', 'H1', 'H2', 'H3', 'H4']);
    function safe(html) {                                                          // чужой HTML: собираем заново только из простых тегов, без атрибутов
        const walk = (from, to) => {
            for (const n of from.childNodes) {
                if (n.nodeType === 3) { to.append(n.data); continue; }
                if (n.nodeType !== 1 || /^(SCRIPT|STYLE|TEMPLATE|IFRAME|OBJECT|SVG|MATH|IMG)$/i.test(n.nodeName)) continue;
                let t = to;
                if (KEEP.has(n.nodeName)) t = document.createElement(/^H\d$/.test(n.nodeName) ? 'h4' : n.nodeName);
                else if (n.nodeName === 'A' && /^https?:\/\//i.test(n.getAttribute('href') || '')) t = el('a', { href: n.getAttribute('href'), target: '_blank', rel: 'noopener noreferrer' });
                walk(n, t);
                if (t !== to) to.append(t);
            }
            return to;
        };
        return walk(new DOMParser().parseFromString(html, 'text/html').body, el('div', { className: 'sc-text' }));
    }
    const num = (n) => Number(n).toLocaleString('ru-RU');
    const tile = (x, i, fn) => el('button', { type: 'button', className: 'sc-g' + (x.adult ? ' adult' : ''), ariaLabel: 'Картинка ' + (i + 1) + (x.user ? ', ' + x.user : ''), on: { click: fn } },
        el('img', { src: x.thumb, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }), el('span', { textContent: [x.video && 'видео', (x.has || (x.meta && x.meta.prompt)) && 'промпт', x.likes && '♥ ' + num(x.likes)].filter(Boolean).join(' · ') }));
    const icon = (i, t, fn, cls) => el('button', { type: 'button', className: cls || '', title: t, ariaLabel: t, innerHTML: ICON[i], on: { click: fn } });
    function details(key) {
        const e = cards.get(key), { m } = e, foot = el('div', { className: 'sc-foot' });
        const mine = m.kind === 'lora' && H.album && H.album(m.id, m.name);         // в /sud: все свои превью этой лоры
        const top = el('div', { className: 'sc-ihead' }), facts = el('div', { className: 'sc-facts' }), about = el('div', { className: 'sc-about' }), gal = el('div', { className: 'sc-gal' }), more = el('div', { className: 'sc-more' });
        const G = { all: false, sort: '', who: '', prompts: false, items: [], next: '', turn: 0 };
        let inf = null;
        const opt = (t, list, val, fn) => el('select', { ariaLabel: t, title: t, on: { change: (x) => fn(x.target.value) } }, ...list.map(([v, n]) => el('option', { value: v, textContent: n, selected: String(v) === String(val) })));
        const bar = el('div', { className: 'sc-gbar' },
            opt('Чьи картинки', [['', 'Все картинки'], ['author', 'Только автора']], '', (v) => { G.who = v; load(); }),
            opt('Версия', [['', 'Эта версия'], ['all', 'Все версии']], '', (v) => { G.all = !!v; load(); }),
            opt('Порядок', [['', 'Популярные'], ['new', 'Новые']], '', (v) => { G.sort = v; load(); }),
            el('label', { className: 'sc-check' }, el('input', { type: 'checkbox', on: { change: (x) => { G.prompts = x.target.checked; load(); } } }), 'С промптом'));
        const d = dialog(m.name, icon('x', 'Закрыть', () => d.close(), 'sc-x'), el('div', { className: 'sc-cols' },
            el('div', { className: 'sc-l' }, mine, top, foot, facts, about), el('div', { className: 'sc-r' }, el('h4', { textContent: 'Галерея' }), bar, gal, more)));
        d.classList.add('wide'); resizable(d);
        d.addEventListener('close', () => { win = null; if (mine) mine.done(); paint(); });
        win = { key, foot, d };

        function head2() {
            const cv = e.v();
            top.replaceChildren(...(m.versions.length > 1 ? [opt('Версия модели', m.versions.map((x) => [x.id, x.name + ' · ' + x.base]), cv.id, (i) => { S.pick[key] = { v: Number(i) }; e.c._draw(); one(key); head2(); if (!G.all) load(); })] : []),
                ...(cv && cv.words.length ? [el('div', { className: 'sc-words' }, ...cv.words.map((w) => el('button', { type: 'button', textContent: w, title: 'Добавить в промпт', on: { click: () => { H.word(w); note('Слово добавлено в промпт'); } } })))] : []));
            if (!inf) return;
            const iv = (cv && inf.versions[cv.id]) || {};
            facts.replaceChildren(...[[inf.author && 'Автор', inf.author], [cv && 'База', cv && cv.base], [iv.date && 'Вышла', (iv.date || '').split('-').reverse().join('.')], ['Скачали', num(inf.downloads)], ['Лайков', num(inf.likes)]]
                .filter((x) => x[0] && x[1]).map(([k, t]) => el('span', {}, el('b', { textContent: k + ': ' }), t)),
            el('a', { href: 'https://civitai.red/models/' + Number(m.id) + (cv ? '?modelVersionId=' + Number(cv.id) : ''), target: '_blank', rel: 'noopener noreferrer', textContent: 'Открыть на civitai' }));
            const block = (t, html) => {
                const text = html ? safe(html) : null;
                if (!text || !text.textContent.trim()) return null;
                const b = el('section', {}, el('h4', { textContent: t }), text), long = text.textContent.length > 500;
                if (long) { text.classList.add('cut'); b.append(el('button', { type: 'button', textContent: 'Показать всё', on: { click: (x) => { x.target.textContent = text.classList.toggle('cut') ? 'Показать всё' : 'Свернуть'; } } })); }
                return b;
            };
            const parts = [block('Об этой версии', iv.about), block('Описание', inf.about)].filter(Boolean);
            about.replaceChildren(...parts, ...(inf.tags.length ? [el('small', { textContent: 'Теги: ' + inf.tags.join(', ') })] : []));
            if (H.ru && parts.length) about.prepend(H.ru(about));                  // в /sud: перевод описания
        }
        async function load(add) {
            const my = ++G.turn, cv = e.v();
            if (!add) { G.items = []; G.next = ''; gal.replaceChildren(); }
            more.replaceChildren(el('small', { textContent: 'Загружаю картинки…' }));
            const from = G.items.length;
            try {
                if (G.who && !inf) inf = await call('info?model=' + m.id);
                let hops = 0;
                do {                                                               // с фильтром страница может выйти пустой: листаем дальше, но не бесконечно
                    const r = await call('gallery?' + new URLSearchParams({ model: m.id, version: G.all || !cv ? 0 : cv.id, sort: G.sort, author: G.who ? inf.author : '', prompts: G.prompts, cursor: G.next }));
                    if (my !== G.turn) return;
                    G.items.push(...r.items); G.next = r.next;
                } while (G.next && G.items.length - from < 8 && ++hops < 4);
            } catch (x) { if (my === G.turn) more.replaceChildren(el('small', { className: 'bad', textContent: x.message }), el('button', { type: 'button', textContent: 'Ещё раз', on: { click: () => load(true) } })); return; }
            gal.append(...G.items.slice(from).map((x, i) => tile(x, from + i, () => view(G, from + i, () => load(true)))));
            more.replaceChildren(G.next ? el('button', { type: 'button', textContent: 'Ещё картинки', on: { click: () => load(true) } }) : el('small', { textContent: G.items.length ? 'Это все картинки' : 'Картинок пока нет' }));
        }
        one(key); head2(); load();
        call('info?model=' + m.id).then((r) => { inf = r; head2(); }, (x) => { facts.replaceChildren(el('small', { className: 'bad', textContent: x.message })); });
    }
    function takePrompt(text, list) {
        const clean = text.replace(/<lora:[^>]*>/g, '').replace(/(,\s*){2,}/g, ', ').replace(/^[\s,]+|[\s,]+$/g, '');
        const r = H.take(clean, list);
        note(r.say, () => { r.undo(); paint(); });
        moved();
    }
    function view(G, at, load) {
        const box = el('div', { className: 'sc-view' }), side = el('div', { className: 'sc-vside' });
        const d = dialog('Картинка', icon('x', 'Закрыть', () => d.close(), 'sc-x'), icon('folder', 'Сохранить в мою коллекцию картинок', () => folders({ id: G.items[at].id, name: 'Куда сохранить картинку' }, 'Image'), 'sc-x sc-x2'), el('div', { className: 'sc-cols' }, box, side));
        d.classList.add('wide', 'view'); resizable(d);
        d.addEventListener('close', () => { vpaint = null; });
        const go = (n) => { if (n < 0 || n >= G.items.length) return; at = n; draw(); if (at >= G.items.length - 3 && G.next && !G.busy) { G.busy = true; Promise.resolve(load()).finally(() => { G.busy = false; if (d.isConnected) nav(); }); } };
        d.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') go(at - 1); if (e.key === 'ArrowRight') go(at + 1); });
        const L = icon('left', 'Предыдущая', () => go(at - 1), 'sc-nav l'), R = icon('right', 'Следующая', () => go(at + 1), 'sc-nav r');
        const nav = () => { L.disabled = at === 0; R.disabled = at >= G.items.length - 1; };
        let sx = null;
        box.addEventListener('touchstart', (e) => { sx = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
        box.addEventListener('touchend', (e) => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 60) go(at + (dx < 0 ? 1 : -1)); });
        async function copy(t) { try { await navigator.clipboard.writeText(t); note('Скопировал'); } catch { note('Браузер не дал скопировать, выдели текст пальцем'); } }
        // Модель и лоры картинки: скачать прямо отсюда и вставить с той же силой
        const mineOf = (r) => S.state.local.find((l) => l.version === r.version);
        const power = (r) => (Number.isFinite(Number(r.strength ?? 1)) ? Math.round(Number(r.strength ?? 1) * 100) / 100 : 1);
        const soon = (r) => ({ model: r.model, version: r.version, title: r.name, vname: r.vname, words: r.words || [], img: r.img || null, paid: r.paid, base: r.base });
        function resRow(r) {
            const have = mineOf(r), job = S.state.jobs.find((j) => j.version === r.version && j.state !== 'ok'), acts = [];
            const btn = (t, cls, fn, title) => el('button', { type: 'button', className: 'sc-btn ' + cls, textContent: t, title: title || t, on: { click: fn } });
            if (have && r.kind === 'lora') {
                const on = H.has(have);
                acts.push(btn(on ? 'Убрать' : H.label, on ? 'on' : '', () => {
                    if (!on) mem.set('w' + r.model, power(r));
                    note(on ? H.drop(have) : H.add({ ...have, base: r.base }, power(r))); paint();
                }));
            } else if (have) acts.push(btn('Выбрать', '', () => choose({ ...have, base: r.base }), 'Сделать основной моделью'));
            else if (job && job.state !== 'err') acts.push(el('small', { textContent: job.state === 'wait' ? 'в очереди' : (job.total ? Math.round(job.done / job.total * 100) : 0) + '%' }), btn('Стоп', '', () => act('cancel', { id: job.id })));
            else if (r.file && H.early && r.kind === 'lora' && !r.paid) acts.push(btn(H.has(r) ? 'Убрать' : H.label + ' · ' + size(r.file.mb), H.has(r) ? 'on' : '', () => { note(H.has(r) ? H.drop(r) : H.add(soon(r), power(r))); moved(); }, 'Скачается сама'));
            else if (r.file) acts.push(btn('Скачать · ' + size(r.file.mb), '', () => act('download', { version: r.version, file: r.file.id })));
            const info = [r.kind === 'ckpt' ? 'модель' : r.kind === 'lora' ? '' : r.type, r.vname, r.paid].filter(Boolean).join(' · ');
            return el('li', {}, el('div', { className: 'sc-rn' }, el('a', { href: `https://civitai.red/models/${Number(r.model)}?modelVersionId=${Number(r.version)}`, target: '_blank', rel: 'noopener noreferrer', textContent: r.name || '№ ' + r.model }),
                r.kind === 'lora' && el('b', { textContent: ' сила ' + power(r) }), el('small', { textContent: info }), job && job.state === 'err' && el('small', { className: 'bad', textContent: job.error })), el('div', { className: 'sc-ra' }, ...acts));
        }
        let seen = 0;
        function draw() {
            const x = G.items[at], my = ++seen;
            box.className = 'sc-view' + (x.adult ? ' adult' : '');
            box.replaceChildren(x.video ? el('video', { src: x.big, poster: x.thumb, controls: true, loop: true, muted: true, playsInline: true }) : el('img', { src: x.big, alt: '', referrerPolicy: 'no-referrer' }), L, R);
            const text = (t, v, ...btns) => v && el('section', {}, el('h4', { textContent: t }), el('div', { className: 'sc-prompt', textContent: v }), el('div', { className: 'sc-row wrap' }, ...btns, el('button', { type: 'button', textContent: 'Копировать', on: { click: () => copy(v) } })));
            function show(p, state) {
                const list = el('ul', { className: 'sc-res' }), res = (p && p.resources) || [], loras = res.filter((r) => r.kind === 'lora');
                const all = loras.length > 0 && el('button', { type: 'button', textContent: 'Промпт и лоры', title: H.early ? 'Заменить промпт и поставить лоры с силой, как на картинке. Недостающие скачаются сами' : 'Заменить промпт и поставить скачанные лоры с силой, как на картинке', on: { click: () => {
                    takePrompt(p.prompt, loras.map((r) => ({ have: mineOf(r), soon: r.file && !r.paid ? soon(r) : null, base: r.base, weight: power(r) })));
                } } });
                vpaint = () => list.replaceChildren(...res.map(resRow)); vpaint();
                side.replaceChildren(...[el('div', { className: 'sc-facts' }, ...[x.user && 'Автор: ' + x.user, x.w + '×' + x.h, x.likes && '♥ ' + num(x.likes)].filter(Boolean).map((t) => el('span', { textContent: t })),
                    el('a', { href: 'https://civitai.red/images/' + Number(x.id), target: '_blank', rel: 'noopener noreferrer', textContent: 'На civitai' })),
                    p && p.prompt ? text('Промпт', p.prompt, el('button', { type: 'button', className: 'sc-btn main', textContent: 'Взять промпт', title: 'Заменить промпт, твои лоры останутся', on: { click: () => takePrompt(p.prompt) } }), all) : !state && el('small', { textContent: 'Автор картинки не показал промпт' }),
                    res.length > 0 && el('section', {}, el('h4', { textContent: 'Чем сделано' }), list),
                    p && p.loras && p.loras.some((l) => l.name) && !res.length && !state && el('section', {}, el('h4', { textContent: 'Лоры' }), el('div', { textContent: p.loras.filter((l) => l.name).map((l) => l.name + (l.weight && ' · ' + l.weight)).join(', ') })),
                    p && Object.keys(p.params).length > 0 && el('section', {}, el('h4', { textContent: 'Настройки' }), el('div', { className: 'sc-facts' }, ...Object.entries(p.params).map(([k, v]) => el('span', {}, el('b', { textContent: k + ': ' }), v))),
                        H.params && el('button', { type: 'button', style: 'margin-top:8px', textContent: 'Взять настройки', title: 'Поставить семплер, шаги, CFG, сид и размер, как у этой картинки', on: { click: () => { const r = H.params(p.params, x); note(r.say, r.undo && (() => { r.undo(); paint(); })); } } })),
                    p && text('Чего избегать (negative)', p.negative), state && el('small', { textContent: state })].filter(Boolean));
            }
            show(x.gen || x.meta, x.gen ? '' : 'Узнаю модель и лоры…');
            if (!x.gen) call('gen?image=' + x.id).then((g) => { x.gen = g; if (my === seen && d.isConnected) show(g, ''); }, (e) => { if (my === seen && d.isConnected) show(x.meta, e.message); });
            nav(); side.scrollTop = side.parentNode.scrollTop = 0;
        }
        draw();
    }
    const moved = () => { paint(); if (H.early) setTimeout(pull, 700); };           // /sud докачивает лору сам: подхватить ход загрузки
    const paint = () => { for (const k of cards.keys()) one(k); if (vpaint) vpaint(); head(); };

    // ───── запуск ─────
    let started = false;
    async function start() {
        if (started) return; started = true;
        await loadCols();
        pull(); open(S.cur);
    }
    function mount(box) {
        root = box;
        if (!root) return;
        const tool = (cls, text, fn, title) => el('button', { type: 'button', className: cls + ' sc-tool', textContent: text, title: title || text, on: { click: fn } });
        root.append(
            el('div', { className: 'sc-top' },
                el('input', { type: 'search', placeholder: 'Поиск в коллекции', ariaLabel: 'Поиск в коллекции', on: { input: (e) => { S.find = e.target.value.trim(); build(); } } }),
                el('select', { className: 'sc-sort', ariaLabel: 'Сортировка', title: 'Сортировка', on: { change: (e) => { S.sort = e.target.value; mem.set('sort', S.sort); build(); } } },
                    ...[['', 'Как на civitai'], ['name', 'По имени'], ['small', 'Сначала лёгкие'], ['big', 'Сначала тяжёлые']].map(([v, t]) => el('option', { value: v, textContent: t, selected: v === S.sort }))),
                tool('sc-ren', 'Переименовать', () => naming(S.cur), 'Переименовать открытую коллекцию'),
                tool('sc-refresh', 'Обновить', refresh, 'Перечитать коллекции с civitai'),
                tool('sc-mine', '', () => { S.mine = !S.mine; head(); build(); }, 'Показать всё, что скачано'),
                tool('sc-hide', 'Размыть 18+', () => { S.hide = !S.hide; mem.set('hide', S.hide ? '1' : '0'); head(); H.blur?.(S.hide); }),
                el('span', { className: 'sc-free' })),
            el('div', { className: 'sc-chips' }), el('div', { className: 'sc-msg' }), grid = el('div', { className: 'sc-grid' }), el('div', { className: 'sc-more sc-pmore' }), el('div', { className: 'sc-note', role: 'status' }));
        head();
        new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { S.hide = mem.get('hide', '0') === '1'; head(); if (started) pull(); else start(); } }).observe(root);
    }
    if (window.SudcolHost) window.SudcolHost.mount = mount; else onUiLoaded(() => mount(gradioApp().getElementById('sudcol')));
})();
