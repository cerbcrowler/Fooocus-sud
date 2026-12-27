(() => {
    'use strict';
    const $ = (id) => document.getElementById(id);
    const mem = {
        get: (k, d) => { try { return JSON.parse(localStorage.getItem('sudneo-' + k)) ?? d; } catch { return d; } },
        set: (k, v) => { try { localStorage.setItem('sudneo-' + k, JSON.stringify(v)); } catch { /* приватный режим */ } },
    };
    const el = (tag, props = {}, ...kids) => {
        const { on, ...rest } = props, n = Object.assign(document.createElement(tag), rest);
        for (const k in on || {}) n.addEventListener(k, on[k]);
        n.append(...kids.flat().filter((k) => k || k === 0));
        return n;
    };
    const ICONS = {                                                               // Lucide
        sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>',
        moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
        down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
        grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
        full: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
        left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>',
        dice: '<rect width="12" height="12" x="2" y="10" rx="2"/><path d="m17.9 14 3.5-3.5a2.2 2.2 0 0 0 0-3l-5-4.9a2.2 2.2 0 0 0-3 0L10 6M6 18h.01M10 14h.01M15 6h.01M18 9h.01"/>',
        again: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
        reload: '<path d="M3 12a9 9 0 0 1 9-9 9.8 9.8 0 0 1 6.7 2.7L21 8"/><path d="M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.8 9.8 0 0 1-6.7-2.7L3 16"/><path d="M8 16H3v5"/>',
        swap: '<path d="m16 3 4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16"/>',
        grip: '<circle cx="9" cy="5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="19" r="1"/>',
        gear: '<path d="M20 7h-9M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>', play: '<path d="m6 3 14 9-14 9z"/>',
        folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
        plus: '<path d="M5 12h14M12 5v14"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', check: '<path d="M20 6 9 17l-5-5"/>',
        cloud: '<path d="M12 13v8l-4-4M12 21l4-4"/><path d="M4.4 15.3A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.4 8.3"/>',
        eye: '<path d="M2 12.3a1 1 0 0 1 0-.7 10.8 10.8 0 0 1 20 0 1 1 0 0 1 0 .7 10.8 10.8 0 0 1-20 0"/><circle cx="12" cy="12" r="3"/>',
        info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
        chev: '<path d="m6 9 6 6 6-6"/>',
        pen: '<path d="M21.2 6.8a2.8 2.8 0 0 0-4-4L3.8 16.2a2 2 0 0 0-.5.8L2 21.4a.5.5 0 0 0 .6.6l4.4-1.3a2 2 0 0 0 .8-.5zM15 5l4 4"/>',
    };
    const svg = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
    const icon = (n, title, fn, cls = '') => el('button', { type: 'button', className: 'ic ' + cls, title, ariaLabel: title, innerHTML: svg(n), on: { click: fn } });

    // ───── настройки ─────
    const TURBO = { steps: 8, cfg: 1, shift: 1.15 }, RAW = { steps: 28, cfg: 4.5, shift: 1.15 };
    const SIZES = [[1024, 1024], [896, 1120], [864, 1152], [832, 1248], [864, 1536], [1120, 896], [1152, 864], [1248, 832], [1536, 864],
        [1536, 1536], [1344, 1792], [1280, 1920], [1152, 2048], [1792, 1344], [1920, 1280], [2048, 1152]];
    const START = {
        prompt: '', negative: '', model: '', te: '', vae: '', sampler: 'Euler', scheduler: 'Beta', ...TURBO, width: 1024, height: 1024, count: 1, seed: -1, loras: [],
        extra: { on: false, seed: -1, strength: 0, w: 0, h: 0 },
        hr: { on: false, upscaler: '', scale: 1.5, w: 0, h: 0, steps: 0, denoise: 0.35, ...{ cfg: 1, shift: 1.15 }, sampler: '', scheduler: '' },
    };
    const was = mem.get('set', {});
    const U = { ...START, ...was, extra: { ...START.extra, ...was.extra }, hr: { ...START.hr, ...was.hr } };
    let sizes = mem.get('sizes', null) || SIZES, edit = false;
    const save = () => { mem.set('set', U); summary(); };
    if (!Array.isArray(U.loras)) U.loras = [];
    let S = null;                                                                 // что есть в Neo
    let halted = false, live = [], runs = [], timer = 0;                           // очередь запусков (первый рисуется) и готовые, новые сверху
    let open = null, preview = '', part = 0, doing = '', paneShut = mem.get('paneshut', false), shutRuns = mem.get('shutruns', []);     // что открыто крупно; живое превью

    async function call(path, body, base = 'api/') {
        let r;
        try { r = await fetch(base + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Sud': '1', 'X-Sudcol': '1' }, body: JSON.stringify(body) } : {}); } catch { throw Object.assign(new Error('Neo не отвечает'), { net: true }); }
        const d = await r.json().catch(() => null);
        if (!r.ok) throw Object.assign(new Error((d && typeof d.error === 'string' && d.error) || 'Neo ответил ошибкой ' + r.status), { code: r.status });
        return d;
    }
    const oops = (t) => { $('error').textContent = t || ''; $('error').hidden = !t; };

    // ───── кирпичики панели ─────
    // Карточка панели: сворачивается щелчком по шапке, браузер помнит. Новая карточка = функция в DRAW + строка в SUM (что видно свёрнутой).
    const fold = mem.get('fold', {});
    function setFold(name, shut) { fold[name] = shut; mem.set('fold', fold); const c = cards[name]; if (c) { c.classList.toggle('shut', shut); const b = c.querySelector('.fold'); if (b) b.ariaExpanded = !shut; } }
    function card(name, title, tools, ...body) {
        const has = body.some(Boolean), kids = [el('h2', { textContent: title }), el('span', { className: 'sub', textContent: SUM[name]() }), has && el('span', { className: 'chev', innerHTML: svg('chev') })];
        const head = has ? el('button', { type: 'button', className: 'fold', ariaExpanded: !fold[name], title: 'Свернуть или развернуть', on: { click: () => setFold(name, !fold[name]) } }, ...kids) : el('div', { className: 'fold' }, ...kids);
        return el('section', { className: 'card' + (has && fold[name] ? ' shut' : '') }, el('div', { className: 'ch' }, head, ...tools), has && el('div', { className: 'body' }, ...body));
    }
    const summary = () => { for (const n in cards) cards[n].querySelector('.sub').textContent = SUM[n](); };
    const field = (label, node) => el('label', { className: 'f' }, el('span', { textContent: label }), node);
    const short = (n) => String(n).split(/[\\/]/).pop().replace(/\.(safetensors|sft|ckpt|pth?|bin|gguf)$/i, '');
    function choose(o, key, list, label = (x) => x, first) {
        const s = el('select', { on: { change: () => { o[key] = s.value; save(); } } }, first && el('option', { value: '', textContent: first }), list.map((x) => el('option', { value: x, textContent: label(x) })));
        s.value = o[key];
        return s;
    }
    const fit = (v, lo, hi, step) => { const k = Math.round(1 / Math.min(step, 1)); return Math.min(hi, Math.max(lo, Math.round(Math.round(v / step) * step * k) / k)); };
    function slide(o, key, label, lo, hi, step, then) {                            // ползунок и поле для точного числа
        const id = 'f-' + (o === U ? '' : o === U.hr ? 'hr-' : 'ex-') + key;
        const set = (v, keep) => { o[key] = v; a.value = v; if (!keep) b.value = v; save(); if (then) then(); };
        const a = el('input', { type: 'range', min: lo, max: hi, step, id, on: { input: () => set(Number(a.value)) } });
        const b = el('input', { type: 'number', min: lo, max: hi, step, inputMode: 'decimal', ariaLabel: label, on: {
            input: () => { const v = parseFloat(b.value); if (Number.isFinite(v) && v >= lo && v <= hi) set(fit(v, lo, hi, step), true); },
            change: () => { const v = parseFloat(b.value); set(Number.isFinite(v) ? fit(v, lo, hi, step) : o[key]); } } });
        a.value = b.value = o[key];
        if (step < 0.05) a.dataset.wheel = 0.05;                                   // по сотой крутить слишком долго
        return el('div', { className: 'r' }, el('label', { htmlFor: id, textContent: label }), a, b);
    }
    function whole(o, key, label, lo, hi, step = 1, then) {                        // просто число
        const b = el('input', { type: 'number', min: lo, max: hi, step, inputMode: lo < 0 ? 'text' : 'numeric', on: { change: () => { const v = parseFloat(b.value); if (Number.isFinite(v)) o[key] = fit(v, lo, hi, step); b.value = o[key]; save(); if (then) then(); } } });
        b.value = o[key];
        return field(label, b);
    }

    // ───── карточки ─────
    const cards = {};
    function total() {                                                            // размер после Hires Fix
        const H = U.hr, rnd = (v) => Math.floor(v / S.round + 0.5) * S.round;
        let w = U.width * H.scale, h = U.height * H.scale;
        if (H.w || H.h) { w = H.w || H.h * U.width / U.height; h = H.h || H.w * U.height / U.width; }
        return `${rnd(w)}×${rnd(h)}`;
    }
    const SUM = {
        model: () => short(U.model),
        loras: () => (U.loras.length ? `${U.loras.filter((l) => l.on).length} из ${U.loras.length} вкл` : 'нет'),
        sampling: () => `${U.sampler} · ${U.scheduler} · ${U.steps} · CFG ${U.cfg}`,
        size: () => `${U.width}×${U.height}`,
        seed: () => `×${U.count} · ${U.seed === -1 ? 'случайный' : U.seed}`,
        disk: () => (stock ? `${stock.items.length} · ${size(stock.items.reduce((a, x) => a + x.mb, 0))} · свободно ${stock.free_gb} ГБ` : ''),
        hires: () => (U.hr.on ? 'итог ' + total() : 'выключен'),
    };
    const DRAW = {
        model() {
            const re = icon('reload', 'Обновить список: после скачивания новой модели', async () => {
                re.disabled = true;
                try { S = await call('refresh', {}); settle(); put('model', 'sampling', 'hires'); oops(); } catch (e) { oops(e.message); re.disabled = false; }
            });
            return card('model', 'Модель', [icon('plus', 'Чекпоинты из моих папок', () => picker('ckpt')), re],
                S.models.length ? field('Чекпоинт', choose(U, 'model', S.models, short)) : el('div', { className: 'hint', textContent: 'Моделей пока нет. Нажми плюсик и скачай чекпоинт из своих папок.' }), loadBox,
                field('Текстовый энкодер', choose(U, 'te', S.te, (n) => short(n) + (S.far[n] ? ` · скачается, ${size(S.far[n])}` : ''))), S.vae.length > 1 && field('VAE', choose(U, 'vae', S.vae, short)));
        },
        loras() {
            rows.clear();
            return card('loras', 'Лоры', [icon('plus', 'Добавить лору из моих папок', () => picker())],
                ...U.loras.map(loraRow), !U.loras.length && el('button', { type: 'button', className: 'btn', textContent: 'Выбрать из моих папок', on: { click: () => picker() } }));
        },
        sampling() {
            const same = (p) => ['steps', 'cfg', 'shift'].every((k) => U[k] === p[k]);
            const kits = [['Turbo', TURBO], ['Обычная Krea 2', RAW]].map(([t, p]) => [p, el('button', { type: 'button', className: 'pill', textContent: t, on: { click: () => { Object.assign(U, p); save(); put('sampling'); negative(); } } })]);
            const mark = () => { for (const [p, b] of kits) { b.classList.toggle('on', same(p)); b.ariaPressed = same(p); } };
            mark();
            return card('sampling', 'Семплирование', [], el('div', { className: 'two' }, field('Семплер', choose(U, 'sampler', S.samplers)), field('Шедулер', choose(U, 'scheduler', S.schedulers))),
                slide(U, 'steps', 'Шаги', 1, 60, 1, mark), slide(U, 'cfg', 'CFG', 1, 15, 0.1, () => { mark(); negative(); }), slide(U, 'shift', 'Shift', 0.5, 6, 0.05, mark),
                el('div', { className: 'pills' }, el('span', { className: 'hint', textContent: 'Подставить для' }), ...kits.map((k) => k[1])));
        },
        size() {
            const gcd = (a, b) => (b ? gcd(b, a % b) : a), again = () => { save(); put('size', 'hires'); };
            const NICE = [[1, 1], [5, 4], [4, 3], [3, 2], [16, 9], [21, 9], [2, 1]];
            const ratio = (w, h) => {
                const g = gcd(w, h); let a = w / g, b = h / g;
                if (Math.max(a, b) > 21) { const r = Math.max(w, h) / Math.min(w, h), n = NICE.find(([x, y]) => Math.abs(r - x / y) < 0.02); if (!n) return '≈' + (w > h ? r.toFixed(1) + ':1' : '1:' + r.toFixed(1)); [a, b] = w >= h ? n : [n[1], n[0]]; }
                return a + ':' + b;
            };
            const tile = ([w, h]) => {
                const k = 24 / Math.max(w, h), on = w === U.width && h === U.height;
                return el('button', { type: 'button', className: 'ar' + (edit ? ' del' : on ? ' on' : ''), ariaPressed: on, title: edit ? 'Убрать из списка' : `${w}×${h}`, on: { click: () => {
                    if (edit) { sizes = sizes.filter((s) => s[0] !== w || s[1] !== h); mem.set('sizes', sizes); } else { U.width = w; U.height = h; }
                    again();
                } } }, el('span', { className: 'box', innerHTML: `<i style="width:${Math.round(w * k)}px;height:${Math.round(h * k)}px"></i>` }), ratio(w, h), el('small', { textContent: `${w}×${h}` }));
            };
            const big = ([w, h]) => w * h > 1.5e6, group = (t, list) => list.length > 0 && el('div', {}, el('div', { className: 'hint', textContent: t, style: 'margin-bottom:5px' }), el('div', { className: 'ars' }, list.map(tile)));
            const known = sizes.some((s) => s[0] === U.width && s[1] === U.height);
            return card('size', 'Размер', [icon('pen', edit ? 'Закончить правку' : 'Править список размеров', () => { edit = !edit; if (edit) setFold('size', false); put('size'); }, edit ? 'on' : '')],
                group('Быстрые', sizes.filter((s) => !big(s))), group('Крупные, рисуются дольше', sizes.filter(big)),
                edit && el('div', { className: 'pills' }, el('span', { className: 'hint', textContent: 'Нажми на размер, чтобы убрать' }), el('button', { type: 'button', className: 'pill', textContent: 'Вернуть исходные', on: { click: () => { sizes = SIZES; mem.set('sizes', null); put('size'); } } })),
                el('div', { className: 'line' }, whole(U, 'width', 'Ширина', 256, 4096, 16, again), icon('swap', 'Поменять местами', () => { [U.width, U.height] = [U.height, U.width]; again(); }), whole(U, 'height', 'Высота', 256, 4096, 16, again)),
                !known && el('button', { type: 'button', className: 'btn', textContent: `Добавить ${U.width}×${U.height} в список`, on: { click: () => { sizes = [...sizes, [U.width, U.height]]; mem.set('sizes', sizes); put('size'); } } }));
        },
        seed() {
            const X = U.extra, shown = () => opened() || pics()[0];
            const row = (o, key, label, get) => el('div', { className: 'line' }, whole(o, key, label, -1, 4294967295), icon('dice', 'Случайный каждый раз (−1)', () => { o[key] = -1; save(); put('seed'); }),
                icon('again', 'Взять у картинки на экране', () => { const s = shown(); if (!s) { oops('Сначала нарисуй картинку: сид возьму у неё'); return; } o[key] = get(s); save(); put('seed'); }));
            return card('seed', 'Количество и сид', [], slide(U, 'count', 'Картинок', 1, 16, 1), row(U, 'seed', 'Сид, −1 = случайный', (s) => s.seed),
                el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: X.on, on: { change: (e) => { X.on = e.target.checked; save(); put('seed'); } } }), 'Дополнительно'),
                X.on && row(X, 'seed', 'Сид вариации', (s) => s.subseed ?? s.seed), X.on && slide(X, 'strength', 'Сила', 0, 1, 0.01),
                X.on && el('div', { className: 'two' }, whole(X, 'w', 'Сид от ширины', 0, 4096, 8), whole(X, 'h', 'Сид от высоты', 0, 4096, 8)));
        },
        hires() {
            const H = U.hr;
            const c = card('hires', 'Hires Fix', [], ...(H.on ? [
                field('Чем увеличивать', choose(H, 'upscaler', S.upscalers)), slide(H, 'scale', 'Во сколько', 1, 4, 0.05), slide(H, 'denoise', 'Denoise', 0, 1, 0.01), slide(H, 'steps', 'Шаги', 0, 60, 1),
                el('div', { className: 'hint', textContent: 'Шаги 0 = столько же, сколько в семплировании. Denoise: насколько перерисовать при увеличении.' }),
                slide(H, 'cfg', 'CFG', 1, 15, 0.1), slide(H, 'shift', 'Shift', 0.5, 6, 0.05),
                el('div', { className: 'two' }, field('Семплер', choose(H, 'sampler', S.samplers, undefined, 'Тот же')), field('Шедулер', choose(H, 'scheduler', S.schedulers, undefined, 'Тот же'))),
                el('div', { className: 'two' }, whole(H, 'w', 'Точная ширина, 0 = нет', 0, 4096, 16), whole(H, 'h', 'Точная высота, 0 = нет', 0, 4096, 16))] : []));
            c.querySelector('.ch').prepend(el('input', { type: 'checkbox', id: 'hr-on', checked: H.on, ariaLabel: 'Включить Hires Fix', style: 'width:18px;height:18px;margin:0;accent-color:var(--acc)', on: { change: (e) => { H.on = e.target.checked; if (H.on) setFold('hires', false); save(); put('hires'); $('hr-on').focus(); } } }));
            return c;
        },
    };
    function put(...names) { for (const n of names) { const c = DRAW[n](); if (cards[n]) cards[n].replaceWith(c); else $('right').append(c); cards[n] = c; } }
    function negative() { $('neg').hidden = U.cfg <= 1; }                          // при CFG 1 негатив не работает
    function settle() {                                                           // сохранённый выбор мог пропасть вместе с прошлым подом
        const ok = (o, key, list, d) => { if (!list.includes(o[key])) o[key] = list.includes(d) ? d : list[0] || ''; };
        if (!mem.get('te2', false)) { U.te = ''; mem.set('te2', true); }             // 27.12: основным стал Heretic, раньше сам собой запоминался штатный
        ok(U, 'model', S.models, S.current.model); ok(U, 'te', S.te, S.current.te); ok(U, 'vae', S.vae, S.current.vae);
        ok(U, 'sampler', S.samplers, 'Euler'); ok(U, 'scheduler', S.schedulers, 'Beta'); ok(U.hr, 'upscaler', S.upscalers, 'Lanczos');
        if (U.hr.sampler) ok(U.hr, 'sampler', ['', ...S.samplers], ''); if (U.hr.scheduler) ok(U.hr, 'scheduler', ['', ...S.schedulers], '');
        save();
    }

    // ───── лоры: списки и файлы даёт расширение «Мои коллекции», в промпт теги допишет сервер ─────
    const col = (path, body) => call(path, body, '../sudcol/');
    const rows = new Map();                                                        // версия → перерисовать метку
    let disk = { local: [], jobs: [] }, diskTimer = 0, inPicker = null;
    const krea = (v) => /krea/i.test(v.base), fileOf = (id) => disk.local.find((x) => x.version === id), jobOf = (id) => disk.jobs.filter((j) => j.version === id).pop();
    async function pull() {
        later.clear(diskTimer);
        try { disk = await col('state'); } catch { /* следующий раз */ }
        for (const f of rows.values()) f();
        await ckptNews();
        if (inPicker) inPicker.marks();
        if (inCkpt) inCkpt();
        if (disk.jobs.some((j) => !j.end)) diskTimer = later.set(pull, 1000);
    }
    async function want(l) { try { await col('want', { model: l.model, version: l.version }); } catch (e) { oops(`Лора «${l.name}»: ${e.message}`); if (inPicker) inPicker.say(e.message); } pull(); }

    // триггер-слова живут в самом промпте: видно и можно поправить руками
    const area = () => $('prompt'), hasWord = (w) => area().value.includes(w);
    const write = (t) => { area().value = t; U.prompt = t; save(); words(); };
    // слово лоры встаёт в начало промпта, но после слов, которые там уже стоят: порядок = порядок нажатий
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
    const addWord = (w) => { if (!hasWord(w)) write(front(area().value, w, U.loras.flatMap(wordsOf).filter(Boolean).sort((a, b) => b.length - a.length))); };
    function dropWord(w) {
        const t = area().value, i = t.indexOf(w);
        if (i >= 0) write((t.slice(0, i).replace(/[\s,]+$/, '') + ', ' + t.slice(i + w.length).replace(/^[\s,]+/, '')).replace(/^, |, $/g, ''));
    }
    const words = () => { for (const b of document.querySelectorAll('.word')) { const on = hasWord(b.dataset.w); b.classList.toggle('on', on); b.ariaPressed = on; } };
    const wordBtn = (w) => { const b = el('button', { type: 'button', className: 'pill word' + (hasWord(w) ? ' on' : ''), title: w, textContent: w, ariaPressed: hasWord(w), on: { click: () => (hasWord(w) ? dropWord(w) : addWord(w)) } }); b.dataset.w = w; return b; };
    const own = mem.get('words', {}), wordsOf = (l) => [...new Set([...l.words, ...(own[l.model] || [])])];
    const busy = (w, not) => U.loras.some((o) => o !== not && o.on && wordsOf(o).includes(w));     // слово нужно и другой включённой лоре
    function turn(l, on) {                                                         // выключили лору — её слова уходят из промпта, включили — возвращаются
        if (on) { l.on = true; for (const w of l.used || []) addWord(w); l.used = []; } else { l.used = wordsOf(l).filter(hasWord); l.on = false; for (const w of l.used) if (!busy(w, l)) dropWord(w); }
        save();
    }
    function addLora(m, v) {
        U.loras.push({ model: m.id, version: v.id, name: m.name, vname: v.name, img: v.img, words: v.words, paid: v.paid, weight: 1, on: true, used: [] });
        save(); put('loras'); want(U.loras.at(-1));
    }
    function dropLora(l) { turn(l, false); U.loras = U.loras.filter((x) => x !== l); save(); put('loras'); }
    const pic = (img, cls) => (img ? el('img', { className: cls + (img.adult ? ' adult' : ''), src: img.url, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }) : el('span', { className: cls }));
    function loraRow(l) {
        const mark = el('span', { className: 'mark' });
        const draw = () => {
            const j = jobOf(l.version), say = (cls, t, body) => { mark.className = 'mark ' + cls; mark.title = t; mark.replaceChildren(body); };
            if (fileOf(l.version)) say('ok', 'Скачана', el('span', { innerHTML: svg('check') }));
            else if (j && !j.end) say('', j.state === 'wait' ? 'Ждёт очереди' : 'Качается', j.state === 'wait' ? 'ждёт' : (j.total ? Math.round(100 * j.done / j.total) : 0) + '%');
            else say(j && j.error ? 'err' : '', '', icon('cloud', j && j.error ? 'Не скачалась: ' + j.error + '. Попробовать снова' : 'Ещё не на поде. Скачается сама перед рисованием, или нажми сейчас', () => want(l), 'mini'));
        };
        rows.set(l, draw); draw();
        const at = () => SPANS.find((s) => s[0] === spanOf(l));
        const set = (v, keep) => { l.weight = v; a.value = v; if (!keep) b.value = v; save(); };
        const a = el('input', { type: 'range', ariaLabel: 'Сила ' + l.name, on: { input: () => set(Number(a.value)) } });
        const b = el('input', { type: 'number', min: -100, max: 100, step: 'any', inputMode: 'text', ariaLabel: 'Сила ' + l.name + ', точно', on: { change: () => { const v = parseFloat(b.value); l.weight = Number.isFinite(v) ? fit(v, -100, 100, 0.01) : l.weight; range(); save(); } } });
        const c = el('button', { type: 'button', className: 'span', on: { click: () => {     // следующий диапазон; меньше нынешней силы не предлагаем
            const w = Math.abs(l.weight), ok = SPANS.filter((s) => s[0] >= w && (s[0] <= 30 || w > 30)), i = ok.findIndex((s) => s[0] === spanOf(l));
            spans[l.model] = (ok[(i + 1) % ok.length] || SPANS.at(-1))[0]; mem.set('spans', spans); range();
        } } });
        const range = () => {
            const need = SPANS.find((s) => s[0] >= Math.abs(l.weight)) || SPANS.at(-1);
            if (need[0] > spanOf(l)) { spans[l.model] = need[0]; mem.set('spans', spans); }     // вписали больше, чем влезает: расширяем сами
            const [m, step] = at(); a.min = -m; a.max = m; a.step = step; a.value = b.value = l.weight;
            c.textContent = '±' + m; c.title = `Ход ползунка от −${m} до ${m}, шаг ${step}. Нажми, чтобы сменить`;
        };
        range();
        const grip = el('button', { type: 'button', className: 'grip', innerHTML: svg('grip'), title: 'Перетащи, чтобы поменять порядок', ariaLabel: 'Порядок: ' + l.name + '. Стрелки вверх и вниз', on: {
            pointerdown: (e) => drag(e, box), keydown: (e) => {
                const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!d) return;
                e.preventDefault(); const o = d < 0 ? box.previousElementSibling : box.nextElementSibling;
                if (o) { if (d < 0) box.after(o); else box.before(o); order(box.parentNode); }
            } } });
        const box = el('div', { className: 'lora' + (l.on ? '' : ' off') },
            el('div', { className: 'lt' }, grip, el('input', { type: 'checkbox', checked: l.on, ariaLabel: 'Включить ' + l.name, on: { change: (e) => { turn(l, e.target.checked); box.classList.toggle('off', !l.on); } } }),
                el('button', { type: 'button', className: 'lname', title: 'Описание и триггер-слова', on: { click: () => about(l) } }, pic(l.img, 'th'), el('span', {}, l.name, el('small', { textContent: [l.vname, l.paid].filter(Boolean).join(' · ') }))),
                mark, icon('x', 'Убрать из списка', () => dropLora(l), 'mini')),
            el('div', { className: 'lw' }, a, c, b), wordsOf(l).length > 0 && el('div', { className: 'pills' }, wordsOf(l).map(wordBtn)));
        box.lora = l;
        return box;
    }
    const SPANS = [[2, 0.05], [5, 0.1], [15, 0.5], [30, 1], [100, 5]];             // ход ползунка и шаг; выбор помним за моделью
    const spans = mem.get('spans', {}), spanOf = (l) => spans[l.model] || (/slider/i.test(l.name) ? 5 : 2);
    function order(body) { U.loras = [...body.children].map((x) => x.lora).filter(Boolean); save(); }
    function drag(e, box) {                                                        // двигаем соседей, а не саму строку: иначе палец «теряет» её
        if (e.button) return;
        const g = e.currentTarget, body = box.parentNode, pane = $('right'); let y = e.clientY;
        g.setPointerCapture(e.pointerId); box.classList.add('drag');
        const mid = (n) => { const r = n.getBoundingClientRect(); return r.top + r.height / 2; };
        const step = () => {
            for (let o; (o = box.nextElementSibling) && o.lora && y > mid(o);) box.before(o);
            for (let o; (o = box.previousElementSibling) && o.lora && y < mid(o);) box.after(o);
        };
        const move = (x) => { y = x.clientY; step(); };
        const timer = setInterval(() => {                                          // у края список едет сам
            const flat = getComputedStyle(pane).overflowY === 'visible', r = flat ? { top: 90, bottom: innerHeight - 70 } : pane.getBoundingClientRect(), d = y < r.top + 36 ? -9 : y > r.bottom - 36 ? 9 : 0;
            const b = box.getBoundingClientRect();
            if (d && (d < 0 ? box.previousElementSibling || b.top < r.top : box.nextElementSibling || b.bottom > r.bottom)) { (flat ? document.scrollingElement : pane).scrollTop += d; step(); }
        }, 16);
        const end = () => { clearInterval(timer); box.classList.remove('drag'); for (const n of ['pointerup', 'pointercancel']) g.removeEventListener(n, end); g.removeEventListener('pointermove', move); order(body); };
        g.addEventListener('pointermove', move); g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
    }

    // ───── колёсико: крутит ползунок, только если курсор на нём задержался, иначе это прокрутка панели ─────
    let over = null, since = 0, spun = -1e4;
    const slider = (t) => { const r = t.closest && t.closest('.r, .lw'); return r && t.matches('input') ? r.querySelector('input[type=range]') : null; };
    document.addEventListener('pointerover', (e) => { const r = slider(e.target); if (r !== over) { over = r; since = performance.now(); } });
    document.addEventListener('wheel', (e) => {
        const r = slider(e.target), now = performance.now();
        if (!r || e.ctrlKey || r !== over || (now - since < 250 && now - spun > 400)) return;
        e.preventDefault(); spun = now;
        const step = Number(r.dataset.wheel || r.step), real = parseFloat(r.parentNode.querySelector('input[type=number]').value), d = (e.deltaY || e.deltaX) < 0 ? 1 : -1;
        r.value = fit((Number.isFinite(real) ? real : Number(r.value)) + d * step, Number(r.min), Number(r.max), step);
        r.dispatchEvent(new Event('input', { bubbles: true }));
    }, { passive: false });

    // ───── ширина панели настроек ─────
    const side = (w, keep) => { const v = w ? Math.round(Math.max(290, Math.min(w, innerWidth - 380, 900))) : 0; document.documentElement.style.setProperty('--side', (v || 350) + 'px'); if (keep) mem.set('side', v); return v || 350; };
    side(mem.get('side', 0));
    addEventListener('resize', () => side(mem.get('side', 0)));
    {
        const s = $('split');
        s.addEventListener('pointerdown', (e) => {
            if (e.button) return;
            e.preventDefault(); s.setPointerCapture(e.pointerId); s.classList.add('on');
            const x0 = e.clientX, w0 = $('right').offsetWidth; let w = 0;
            const move = (x) => { if (x.clientX !== x0 || w) w = side(w0 + x0 - x.clientX); };
            const end = () => { s.classList.remove('on'); s.removeEventListener('pointermove', move); s.removeEventListener('pointerup', end); s.removeEventListener('pointercancel', end); if (w) side(w, true); };
            s.addEventListener('pointermove', move); s.addEventListener('pointerup', end); s.addEventListener('pointercancel', end);
        });
        s.addEventListener('dblclick', () => side(0, true));
        s.addEventListener('keydown', (e) => { const d = { ArrowLeft: 20, ArrowRight: -20 }[e.key]; if (d) { e.preventDefault(); side($('right').offsetWidth + d, true); } });
    }

    // ───── окна ─────
    function dialog(title, cls, ...kids) {
        const d = el('dialog', { className: cls, ariaLabel: title }, el('div', { className: 'dh' }, el('h2', { textContent: title }), icon('x', 'Закрыть', () => d.close())), ...kids);
        d.addEventListener('click', (e) => { const r = d.getBoundingClientRect(); if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close(); });
        d.addEventListener('close', () => d.remove());
        d.tabIndex = -1; document.body.append(d); d.showModal(); d.focus();
        return d;
    }
    const blurred = () => { try { return localStorage.getItem('sudcol-hide') === '1'; } catch { return false; } };       // общая настройка с «Моими коллекциями»
    const blur = (on) => { try { localStorage.setItem('sudcol-hide', on ? '1' : '0'); } catch { /* приватный режим */ } document.body.classList.toggle('blur', on); };
    const shelf = { cols: [], items: new Map(), at: 0 };                          // папки civitai, пока открыта страница
    // ───── чекпоинты: качаем только по кнопке, они по 12 ГБ ─────
    const loadBox = el('div', { className: 'loads' });
    let inCkpt = null, seenJobs = new Map(), fresh = null;                         // открытое окно чекпоинта · чьи загрузки уже видели · только что скачанный
    const gotFile = (id) => disk.local.find((x) => x.file_id === id), loading = (id) => disk.jobs.find((j) => j.file === id && !j.end);
    const nameOf = (x) => S.models.find((m) => m.replace(/\\/g, '/').endsWith('civitai/' + x.file)) || S.models.find((m) => m === x.file) || '';       // скачанный файл → имя в списке Neo
    const pct = (j) => (j.state === 'wait' ? 'ждёт очереди' : j.total ? Math.floor(100 * j.done / j.total) + '%' : '0%');
    const isCkpt = (j) => { const m = [...shelf.items.values()].flat().find((x) => x.id === j.model); return m ? m.kind === 'ckpt' : j.total > 3e9 || (prior && prior.file === j.file); };
    let prior = mem.get('ckpt', null);                                              // на чём рисовали: на новом поде предложим скачать снова
    function useModel(x) {
        const n = nameOf(x); if (!n) { oops('Neo ещё не видит эту модель: нажми «Обновить список» в карточке «Модель»'); return false; }
        U.model = n; fresh = null; save(); put('model'); ckptNews(); if (inPicker) inPicker.marks(); return true;
    }
    async function ckptNews() {
        for (const j of disk.jobs) {
            const was = seenJobs.get(j.id); seenJobs.set(j.id, j.state);
            if (was === undefined && j.end) continue;
            const x = j.state === 'ok' && was !== 'ok' && gotFile(j.file);
            if (x && x.kind === 'ckpt') { try { S = await call('state'); fresh = x; put('model'); if (P.sound && P.ckpt) chime(); } catch { /* список обновится по кнопке */ } }
        }
        const x = S && disk.local.find((l) => l.kind === 'ckpt' && nameOf(l) === U.model && nameOf(l));
        if (x && (!prior || prior.file !== x.file_id)) { prior = { model: x.model, version: x.version, file: x.file_id, name: x.title, stem: x.stem }; mem.set('ckpt', prior); }
        loads();
    }
    function loads() {                                                             // строки загрузки в карточке «Модель»
        const out = disk.jobs.filter((j) => isCkpt(j) && (!j.end || j.state === 'err') && !gotFile(j.file)).map((j) => el('div', { className: 'load' + (j.end ? ' err' : '') },
            el('div', { className: 'lt' }, el('span', { className: 'ln', textContent: j.title }), el('span', { className: 'lp', textContent: j.end ? j.error : pct(j) + (j.total ? ' из ' + size(j.total / 1048576) : '') }), !j.end && icon('x', 'Остановить загрузку', () => stopLoad(j), 'mini')),
            !j.end && el('div', { className: 'bar' }, el('b', { style: `width:${j.total ? 100 * j.done / j.total : 0}%` }))));
        if (fresh && gotFile(fresh.file_id) && nameOf(fresh) !== U.model) { const x = fresh; out.push(el('div', { className: 'load' }, el('div', { className: 'lt' }, el('span', { className: 'ln', textContent: 'Скачан: ' + short(x.file) }), el('button', { type: 'button', className: 'btn', textContent: 'Выбрать', on: { click: () => useModel(x) } })))); }
        if (prior && !gotFile(prior.file) && !disk.jobs.some((j) => j.file === prior.file)) out.push(el('div', { className: 'load' }, el('div', { className: 'lt' }, el('span', { className: 'ln', textContent: 'В прошлый раз: ' + prior.stem }),
            el('button', { type: 'button', className: 'btn', textContent: 'Скачать', on: { click: () => getCkpt(prior.model, prior.version, prior.file) } }), icon('x', 'Больше не предлагать', () => { prior = null; mem.set('ckpt', null); loads(); }, 'mini'))));
        loadBox.replaceChildren(...out); loadBox.hidden = !out.length;
    }
    const stopLoad = async (j) => { try { await col('cancel', { id: j.id }); } catch (e) { oops(e.message); } pull(); };
    async function getCkpt(model, version, file) { try { await col('want', { model, version, file }); oops(); } catch (e) { oops('Чекпоинт: ' + e.message); if (inPicker) inPicker.say(e.message); } await pull(); }
    const note = (n) => { n = n.toLowerCase(); return /raw/.test(n) ? 'не Turbo, рисует дольше' : /\.gguf$|nvfp4|int4|svdq/.test(n) ? 'для слабых карт' : /int8.?convrot/.test(n) ? 'лучший для A40' : /bf16|fp16|f16|f32/.test(n) && !/f8/.test(n) ? 'полный, медленнее' : /int8|f8/.test(n) ? 'запасной' : ''; };
    function ckpt(m) {
        const vs = m.versions.filter((v) => krea(v) && v.files.length); let v = vs.find((x) => x.id === m.best) || vs[0], f = v.files[0], sure = 0;
        const fileBox = el('div'), act = el('div', { className: 'act' }), tip = el('div', { className: 'hint' }), text = el('div'), shots = el('div', { className: 'shots' });
        const files = () => { const s = el('select', { on: { change: () => { f = v.files.find((x) => x.id === Number(s.value)); draw(); } } }, v.files.map((x) => el('option', { value: x.id, textContent: [size(x.mb), note(x.name), short(x.name)].filter(Boolean).join(' · ') }))); s.value = f.id; fileBox.replaceChildren(field('Файл', s)); };
        const vsel = el('select', { on: { change: () => { v = vs.find((x) => x.id === Number(vsel.value)); f = v.files[0]; files(); draw(); story(m.id, v.id, text, shots); } } }, vs.map((x) => el('option', { value: x.id, textContent: [x.name, x.base, x.paid].filter(Boolean).join(' · ') })));
        vsel.value = v.id;
        const draw = () => {
            const have = gotFile(f.id), j = loading(f.id), bad = disk.jobs.filter((x) => x.file === f.id && x.error).pop(), no = f.mb / 1024 > disk.free_gb && !(S && S.demo);
            const turbo = /turbo/i.test([v.base, v.name, m.name, f.name].join(' ')) && !/raw/i.test(f.name);
            tip.textContent = turbo ? 'Это Turbo: 8 шагов, CFG 1.' : 'Автор не пометил файл как Turbo. Шаги и CFG посмотри в описании ниже.';
            const kids = [];
            if (have) {
                const on = nameOf(have) === U.model;
                kids.push(el('button', { type: 'button', className: 'btn main1', textContent: on ? 'Выбрана' : 'Выбрать', disabled: on, on: { click: () => { if (useModel(have)) d.close(); } } }));
                if (!on) kids.push(el('button', { type: 'button', className: 'btn', textContent: sure ? 'Точно удалить?' : 'Удалить с диска', on: { click: async () => { if (!sure) { sure = setTimeout(() => { sure = 0; draw(); }, 4000); draw(); return; } clearTimeout(sure); sure = 0; if (prior && prior.file === f.id) { prior = null; mem.set('ckpt', null); } try { await col('delete', { file_id: f.id }); S = await call('state'); put('model'); } catch (e) { oops(e.message); } pull(); } } }));
            } else if (j) kids.push(el('span', { className: 'lp', textContent: 'Качается: ' + pct(j) }), el('button', { type: 'button', className: 'btn', textContent: 'Стоп', on: { click: () => stopLoad(j) } }));
            else kids.push(el('button', { type: 'button', className: 'btn main1', textContent: 'Скачать ' + size(f.mb), disabled: no, on: { click: () => getCkpt(m.id, v.id, f.id) } }), (no || v.paid || bad) && el('span', { className: 'lp', textContent: no ? `Не влезет: свободно ${disk.free_gb} ГБ` : bad ? bad.error : v.paid + ': без покупки не скачается' }));
            act.replaceChildren(...kids.filter(Boolean));
        };
        const d = dialog(m.name, 'about', el('div', { className: 'dbody' }, field('Версия', vsel), fileBox, tip, act, shots, el('h3', { textContent: 'Описание' }), text,
            el('a', { className: 'btn', href: `https://civitai.red/models/${Number(m.id)}`, target: '_blank', rel: 'noopener noreferrer', textContent: 'Открыть на civitai' })));
        inCkpt = draw; d.addEventListener('close', () => { inCkpt = null; clearTimeout(sure); });
        files(); draw(); story(m.id, v.id, text, shots);
    }

    // что лежит на диске: видно, чем занято место, и можно удалить любой чекпоинт, в том числе оригинал
    let stock = null;
    function shelfBox() {
        const box = el('div', { className: 'stock' }); let sure = '', timer = 0, bad = '';
        const row = (x) => {
            const on = x.name === U.model, note = [size(x.mb), x.own && 'ставится при старте пода'].filter(Boolean).join(' · ');
            const kill = async () => {
                clearTimeout(timer); bad = '';
                if (sure !== x.name) { sure = x.name; timer = setTimeout(() => { sure = ''; draw(); }, 4000); draw(); return; }
                sure = '';
                try {
                    stock = await call('disk/delete', { name: x.name });
                    if (prior && short(prior.stem) === short(x.name)) { prior = null; mem.set('ckpt', null); }
                    S = await call('state'); settle(); put('model');
                } catch (e) { bad = e.message; }
                draw(); pull();
            };
            return el('div', { className: 'sr' }, el('div', { className: 'sn', title: x.name }, el('span', { textContent: short(x.name) }), el('span', { className: 'lp', textContent: note })),
                on ? el('span', { className: 'now1', textContent: 'выбрана' }) : [
                    el('button', { type: 'button', className: 'btn', textContent: 'Выбрать', on: { click: () => { U.model = x.name; fresh = null; save(); put('model'); ckptNews(); if (inPicker) inPicker.marks(); draw(); } } }),
                    el('button', { type: 'button', className: 'btn' + (sure === x.name ? ' sure' : ''), textContent: sure === x.name ? 'Точно?' : 'Удалить', ariaLabel: 'Удалить с диска: ' + short(x.name), on: { click: kill } })]);
        };
        function draw() {
            if (!stock) return;
            cards.disk = card('disk', 'На диске', [], el('div', { className: 'srs' }, stock.items.map(row)), bad && el('div', { className: 'error', role: 'alert', textContent: bad }));
            box.replaceChildren(cards.disk);
        }
        const read = async () => { try { stock = await call('disk'); draw(); } catch { /* окно работает и без этого списка */ } };
        draw(); read();
        return { box, draw, read };
    }

    function picker(kind = 'lora') {
        const big = kind === 'ckpt', DIR = big ? 'cdir' : 'dir', NO = big ? 'cnodirs' : 'nodirs';
        let cur = mem.get(DIR, 0), find = '', edit = false, hidden = new Set(mem.get(NO, [])), live = true;
        const chips = el('div', { className: 'pills dirs' }), grid = el('div', { className: 'lgrid' }), msg = el('div', { className: 'hint', role: 'status' });
        const held = big && shelfBox();
        const inp = el('input', { type: 'search', placeholder: 'Поиск по названию и словам', ariaLabel: big ? 'Поиск чекпоинта' : 'Поиск лоры', on: { input: () => { find = inp.value.trim().toLowerCase(); fill(); } } });
        const re = icon('reload', 'Перечитать папки с civitai', () => load(true)), eye = icon('eye', 'Показать или спрятать папки', () => { edit = !edit; eye.classList.toggle('on', edit); tabs(); });
        const bl = el('button', { type: 'button', className: 'pill', textContent: 'Размыть 18+', on: { click: () => { blur(!blurred()); bl.classList.toggle('on', blurred()); } } });
        bl.classList.toggle('on', blurred());
        const d = dialog(big ? 'Мои чекпоинты' : 'Мои лоры', 'pick', el('div', { className: 'bar2' }, inp, re, eye, bl), held && held.box, chips, msg, grid);
        const marks = new Map();
        let count = disk.local.length;
        inPicker = { marks: () => { marks.forEach((f) => f()); if (held) { held.draw(); if (count !== disk.local.length) { count = disk.local.length; held.read(); } } }, say: (t) => { msg.textContent = t; } };
        d.addEventListener('close', () => { live = false; inPicker = null; delete cards.disk; });
        const good = (m) => m.kind === kind && m.versions.some((v) => krea(v) && v.files.length);
        const list = (id) => (shelf.items.get(id) || []).filter(good);
        const dirs = () => shelf.cols.filter((c) => list(c.id).length);
        const tabs = () => {
            const shown = dirs().filter((c) => edit || !hidden.has(c.id));
            if (cur && !shown.some((c) => c.id === cur) && shelf.done) cur = 0;
            const one = (id, name, n) => el('button', { type: 'button', className: 'pill' + (edit && id ? (hidden.has(id) ? ' gone' : ' on') : !edit && id === cur ? ' on' : ''), title: edit ? 'Нажми, чтобы спрятать или вернуть' : '', on: { click: () => {
                if (edit && id) { if (!hidden.delete(id)) hidden.add(id); mem.set(NO, [...hidden]); tabs(); fill(); } else { cur = id; mem.set(DIR, id); tabs(); fill(); grid.scrollTop = 0; }
            } } }, name, el('small', { textContent: ' ' + n }));
            const all = new Set(dirs().filter((c) => !hidden.has(c.id)).flatMap((c) => list(c.id).map((m) => m.id)));
            chips.replaceChildren(one(0, 'Все', all.size), ...shown.map((c) => one(c.id, c.name, list(c.id).length)));
            const now = chips.querySelector('.on');
            if (now && !edit) chips.scrollLeft = now.offsetLeft - chips.offsetLeft - 60;
        };
        const ctile = (m) => {
            const v = m.versions.find((x) => x.id === m.best && krea(x) && x.files.length) || m.versions.find((x) => krea(x) && x.files.length), st = el('span', { className: 'tst' });
            const b = el('button', { type: 'button', className: 'tpick', title: 'Версии, файлы и описание', on: { click: () => ckpt(m) } }, pic(v.img, 'big'), el('span', { className: 'tn', textContent: m.name }), st);
            const f = () => {
                const have = disk.local.filter((x) => x.model === m.id), j = disk.jobs.find((x) => x.model === m.id && !x.end), on = have.some((x) => nameOf(x) === U.model);
                b.classList.toggle('on', on);
                st.textContent = on ? 'выбрана' : j ? pct(j) : have.length ? 'скачана' : [size(v.files[0].mb), v.paid].filter(Boolean).join(' · ');
            };
            marks.set(m.id, f); f();
            return el('div', { className: 'tile' }, b);
        };
        const tile = (m) => {
            if (big) return ctile(m);
            const v = m.versions.find((x) => x.id === m.best && krea(x) && x.files.length) || m.versions.find((x) => krea(x) && x.files.length);
            const st = el('span', { className: 'tst' }), b = el('button', { type: 'button', className: 'tpick', on: { click: () => { const l = U.loras.find((x) => x.model === m.id); if (l) dropLora(l); else addLora(m, v); f(); } } },
                pic(v.img, 'big'), el('span', { className: 'tn', textContent: m.name }), st);
            const f = () => {
                const l = U.loras.find((x) => x.model === m.id), id = l ? l.version : v.id, j = jobOf(id);
                b.classList.toggle('on', !!l); b.ariaPressed = !!l; b.title = l ? 'Убрать из списка' : 'Добавить в список';
                st.textContent = [l && 'в списке', fileOf(id) ? 'скачана' : j && !j.end ? (j.total ? Math.round(100 * j.done / j.total) + '%' : 'ждёт') : j && j.error ? 'не скачалась' : size(v.files[0].mb), v.paid].filter(Boolean).join(' · ');
            };
            marks.set(m.id, f); f();
            return el('div', { className: 'tile' }, b, icon('info', 'Описание: ' + m.name, () => about(U.loras.find((x) => x.model === m.id) || { model: m.id, version: v.id, name: m.name, words: v.words }, m), 'ti'));
        };
        const fill = () => {
            const src = cur ? list(cur) : dirs().filter((c) => !hidden.has(c.id)).flatMap((c) => list(c.id));
            const uniq = [...new Map(src.map((m) => [m.id, m])).values()].filter((m) => !find || m.name.toLowerCase().includes(find) || m.versions.some((v) => v.words.some((w) => w.toLowerCase().includes(find))));
            marks.clear(); grid.replaceChildren(...uniq.map(tile));
            if (shelf.done) msg.textContent = uniq.length ? '' : find ? 'Ничего не нашлось' : (big ? 'Чекпоинтов' : 'Лор') + ' под Krea 2 в папках нет';
        };
        async function load(fresh) {
            re.disabled = true; shelf.done = false;
            try {
                if (fresh || !shelf.cols.length) shelf.cols = (await col('collections')).filter((c) => c.type === 'Model');
                const q = [...shelf.cols].sort((a, b) => (b.id === cur) - (a.id === cur)); let n = 0;
                const go = async () => { for (let c; live && (c = q.shift());) { if (fresh || !shelf.items.has(c.id)) shelf.items.set(c.id, await col(`items?id=${c.id}${fresh ? '&fresh=true' : ''}`)); n++; msg.textContent = `Читаю папки с civitai: ${n} из ${shelf.cols.length}`; tabs(); if (!cur || c.id === cur) fill(); } };
                await Promise.all([go(), go()]);
                shelf.done = true; msg.textContent = '';
                if (live) { tabs(); fill(); }
            } catch (e) { msg.textContent = e.message; }
            re.disabled = false;
        }
        load(false); pull();
    }
    const size = (mb) => (mb >= 1024 ? (mb / 1024).toFixed(1) + ' ГБ' : mb < 1 ? 'до 1 МБ' : Math.round(mb) + ' МБ');

    // чужой HTML собираем заново: только простые теги, без атрибутов
    const KEEP = new Set(['P', 'BR', 'UL', 'OL', 'LI', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'CODE', 'PRE', 'BLOCKQUOTE', 'HR', 'H1', 'H2', 'H3', 'H4']);
    function safe(html) {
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
        return walk(new DOMParser().parseFromString(html, 'text/html').body, el('div', { className: 'text' }));
    }
    async function about(l, m) {                                                   // описание, версии, слова; выделил слово в тексте → запомнил
        const text = el('div', { className: 'hint', textContent: 'Читаю описание…' }), chips = el('div', { className: 'pills' }), ver = el('div'), shots = el('div', { className: 'shots' });
        const inp = el('input', { type: 'text', placeholder: 'Выдели слово в описании или впиши', ariaLabel: 'Своё триггер-слово', on: { keydown: (e) => { if (e.key === 'Enter') keep(); } } });
        const keep = () => { const w = inp.value.trim().replace(/^[\s,]+|[\s,]+$/g, ''); if (!w) { inp.focus(); return; } own[l.model] = [...new Set([...(own[l.model] || []), w])]; mem.set('words', own); inp.value = ''; draw(); if (U.loras.includes(l)) put('loras'); };
        const draw = () => {
            const mine = new Set(own[l.model] || []);
            chips.replaceChildren(...wordsOf(l).map((w) => (mine.has(w) ? el('span', { className: 'ownw' }, wordBtn(w), icon('x', 'Забыть слово «' + w + '»', () => { own[l.model] = own[l.model].filter((x) => x !== w); mem.set('words', own); draw(); if (U.loras.includes(l)) put('loras'); }, 'mini')) : wordBtn(w))));
            if (!chips.children.length) chips.append(el('span', { className: 'hint', textContent: 'Автор слов не указал. Поищи в описании ниже.' }));
        };
        const sel = () => { const s = getSelection(), t = String(s).trim(); if (t && t.length < 300 && s.anchorNode && text.contains(s.anchorNode)) inp.value = t.replace(/\s+/g, ' '); };
        document.addEventListener('selectionchange', sel);
        const d = dialog(l.name, 'about', el('div', { className: 'dbody' }, ver, el('h3', { textContent: 'Триггер-слова' }), el('div', { className: 'hint', textContent: 'Нажми, и слово встанет в промпт. Нажми ещё раз, и уйдёт.' }), chips,
            el('div', { className: 'bar2' }, inp, el('button', { type: 'button', className: 'btn', textContent: 'Запомнить', on: { click: keep } })), shots, el('h3', { textContent: 'Описание' }), text,
            el('a', { className: 'btn', href: `https://civitai.red/models/${Number(l.model)}?modelVersionId=${Number(l.version)}`, target: '_blank', rel: 'noopener noreferrer', textContent: 'Открыть на civitai' })));
        d.addEventListener('close', () => document.removeEventListener('selectionchange', sel));
        draw();
        m = m || [...shelf.items.values()].flat().find((x) => x.id === l.model);
        const vs = m ? m.versions.filter((v) => krea(v) && v.files.length) : [];
        if (vs.length > 1 && U.loras.includes(l)) {
            const s = el('select', { on: { change: () => { const v = vs.find((x) => x.id === Number(s.value)); Object.assign(l, { version: v.id, vname: v.name, words: v.words, img: v.img, paid: v.paid }); save(); put('loras'); draw(); want(l); } } }, vs.map((v) => el('option', { value: v.id, textContent: `${v.name} · ${v.base}` })));
            s.value = l.version; ver.append(field('Версия', s));
        }
        story(l.model, l.version, text, shots);
    }
    function story(model, version, text, shots) {                                  // описание и примеры картинок
        const mine = text.turn = (text.turn || 0) + 1, ok = () => text.turn === mine;
        text.className = 'hint'; text.textContent = 'Читаю описание…'; shots.replaceChildren();
        col('info?model=' + model).then((i) => { if (!ok()) return; const v = i.versions[version]; text.className = ''; text.replaceChildren(...(v && v.about ? [el('h4', { textContent: 'Об этой версии' }), safe(v.about)] : []), i.about ? safe(i.about) : 'Автор ничего не написал.'); }, (e) => { text.textContent = e.message; });
        col(`gallery?model=${model}&version=${version}`).then((g) => { if (ok()) shots.replaceChildren(...g.items.slice(0, 12).map((x) => el('a', { href: x.big, target: '_blank', rel: 'noopener noreferrer', title: 'Открыть крупно' }, pic({ url: x.thumb, adult: x.adult }, 'shot')))); }, () => { /* без примеров */ });
    }

    // ───── картинка ─────
    // Как в Fooocus: пока рисуется, слева живое превью, рядом плитка всей очереди; закончили, и на весь экран сетка. Прошлые запуски лежат ниже группами.
    const flow = () => [...live, ...runs], pics = () => flow().flatMap((r) => r.images), opened = () => pics().find((x) => x.key === open);
    const tiles = new Map();                                                       // готовые плитки не пересоздаём, чтобы картинки не мигали
    let sig = '', box0 = null, now = null;                                        // box0: группа, которую вписываем в окно; now: плитка, что рисуется
    function tile(x) {
        let n = tiles.get(x.key);
        if (!n) {
            const im = el('img', { src: 'api/thumb/' + x.key, alt: 'Картинка, сид ' + x.seed, draggable: false, on: { error: () => { if (!im.dataset.full) { im.dataset.full = 1; im.src = 'api/image/' + x.key; } } } });
            n = el('div', { className: 'tile' }, el('button', { type: 'button', className: 'tpic', title: `Открыть крупно · сид ${x.seed} · ${x.seconds} с`, on: { click: () => look(x.key) } }, im),
                el('a', { className: 'ic over save', href: 'api/image/' + x.key, download: x.file, title: 'Сохранить эту картинку', ariaLabel: 'Сохранить эту картинку', innerHTML: svg('down') }));
            n.style.aspectRatio = `${x.w || 1} / ${x.h || 1}`;
            tiles.set(x.key, n);
        }
        n.classList.toggle('on', x.key === open);
        return n;
    }
    function group(r, i) {
        const run = live.includes(r), shut = shutRuns.includes(r.id), left = run ? r.count - r.n - 1 : 0;
        const blank = (cls, text, hint) => { const n = el('div', { className: 'tile blank ' + cls, textContent: text, title: hint }); n.style.aspectRatio = `${r.w || 1} / ${r.h || 1}`; return n; };
        const time = new Date(r.at * 1000).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });
        const state = !run ? pictures(r.images.length) : i ? 'ждёт: ' + pictures(r.count) : `готово ${r.images.length} из ${r.count}`;
        const box = el('div', { className: 'tiles' }, r.images.map(tile));
        if (run && !i) { now = blank('now', '…', 'Рисуется сейчас'); box.append(now); }
        for (let k = 0; k < (i ? r.count : left) && run; k++) box.append(blank('', String((i ? 0 : r.n + 1) + k + 1), 'Ждёт очереди'));
        const g = el('section', { className: 'run' + (shut ? ' shut' : '') },
            el('button', { type: 'button', className: 'rh', ariaExpanded: !shut, title: 'Свернуть или развернуть' + (r.prompt ? '\n' + r.prompt : ''), on: { click: () => { shutRuns = shut ? shutRuns.filter((x) => x !== r.id) : [...shutRuns, r.id].slice(-100); mem.set('shutruns', shutRuns); show(); } } },
                el('b', { textContent: time }), el('span', { className: 'rs', textContent: state }), el('span', { className: 'rp', textContent: r.prompt || '' }), el('span', { className: 'chev', innerHTML: svg('chev') })),
            box);
        if (!i) box0 = { box, n: box.childElementCount, a: r.images[0] ? r.images[0].w / r.images[0].h : (r.w || 1) / (r.h || 1) };
        return g;
    }
    const pictures = (n) => n + (n % 10 === 1 && n % 100 !== 11 ? ' картинка' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? ' картинки' : ' картинок');
    function look(key) { open = key; show(); }
    function layout() {                                                               // подбираем число столбцов, чтобы вся сетка влезла без прокрутки
        if (!box0) return;
        const st = box0.box.style;
        if (!$('view').classList.contains('grid')) { st.gridTemplateColumns = ''; return; }
        const gap = 8, W = $('pane').clientWidth - 20, H = $('pane').clientHeight - 58 - (flow().length > 1 ? 34 : 0);
        let best = 0, cols = 1;
        for (let c = 1; c <= box0.n; c++) { const w = Math.min((W - gap * (c - 1)) / c, (H - gap * (Math.ceil(box0.n / c) - 1)) / Math.ceil(box0.n / c) * box0.a); if (w > best + .5) { best = w; cols = c; } }
        if (best < 130) { st.gridTemplateColumns = 'repeat(auto-fill, minmax(130px, 1fr))'; return; }
        st.gridTemplateColumns = `repeat(${cols}, ${Math.floor(best)}px)`;
    }
    function show() {
        const all = pics(), s = opened(), run = live.length > 0;
        if (open && !s) open = null;
        const mode = !run && !s && all.length ? 'grid' : !paneShut && (all.length > 1 || run) ? 'two' : 'one';
        const next = JSON.stringify([mode, open, shutRuns, live.map((r) => [r.id, r.n]), flow().map((r) => [r.id, r.images.length])]);
        if (next !== sig) {
            sig = next; now = box0 = null;
            $('view').className = 'view ' + mode;
            const top = $('pane').scrollTop;
            $('pane').replaceChildren(...flow().map(group)); $('pane').scrollTop = top;
            for (const k of tiles.keys()) if (!all.some((x) => x.key === k)) tiles.delete(k);
            layout();
            if (now && run && !$('pane').matches(':hover')) { const p = $('pane').getBoundingClientRect(), t = now.getBoundingClientRect(); if (t.bottom > p.bottom) $('pane').scrollTop += t.bottom - p.bottom + 10; }
        }
        const src = s ? 'api/image/' + s.key : run ? preview : '';
        $('img').hidden = !src; $('empty').hidden = !!src;
        if (src && $('img').getAttribute('src') !== src) $('img').src = src;
        $('empty').firstChild.textContent = run ? doing || 'Готовлю…' : 'Здесь появится картинка'; $('empty').lastElementChild.hidden = run;
        if (now) now.textContent = part ? part + '%' : '…';
        $('dl').hidden = $('full').hidden = $('info').hidden = $('prev').hidden = $('next').hidden = !s;
        $('back').hidden = !s || (!run && all.length < 2); $('back').textContent = run ? 'К превью' : 'К сетке';
        $('tiles').hidden = mode === 'grid' || !(all.length > 1 || run);
        $('tiles').title = $('tiles').ariaLabel = paneShut ? 'Показать плитку' : 'Спрятать плитку'; $('tiles').classList.toggle('on', !paneShut);
        if (!s) { if ($('lb').open) $('lb').close(); return; }
        const i = all.indexOf(s), r = flow().find((x) => x.images.includes(s)), m = r.images.indexOf(s) + 1;
        $('prev').disabled = i <= 0; $('next').disabled = i >= all.length - 1;
        $('dl').href = src; $('dl').download = s.file;
        $('info').textContent = [r.images.length > 1 && `${m} из ${r.images.length}`, 'сид ' + s.seed, s.seconds + ' с'].filter(Boolean).join(' · ');
        if ($('lb').open) zoomShow();
    }
    const step = (d) => { const all = pics(), n = all.indexOf(opened()); if (n >= 0 && all[n + d]) look(all[n + d].key); };

    // ───── окно «Мои коллекции»: сама вкладка из sudden-collections, здесь только то, куда ведут её кнопки ─────
    const alien = (x) => !!x.base && !krea(x), inList = (x) => U.loras.find((l) => l.version === x.version);
    const redraw = () => { $('prompt').value = U.prompt; $('negative').value = U.negative; put('model', 'loras', 'sampling', 'size', 'seed', 'hires'); negative(); words(); save(); };
    const undoer = () => { const old = JSON.stringify(U); return () => { Object.assign(U, JSON.parse(old)); redraw(); }; };
    const lora = (x, weight) => ({ model: x.model, version: x.version, name: x.title, vname: x.vname, img: x.img, words: x.words || [], paid: x.paid || '', weight, on: true, used: [] });
    const flat = (s) => String(s).toLowerCase().replace(/\+/g, 'p').replace(/[^a-z0-9]/g, '');
    window.SudcolHost = {
        base: '../sudcol/', label: 'В лоры', early: true, word: addWord, changed: async () => { await pull(); try { S = await call('refresh', {}); settle(); put('model'); } catch { /* покажет следующий опрос */ } }, blur, edited: () => { shelf.cols = []; shelf.items.clear(); },
        weight: (id) => U.loras.find((l) => l.model === id)?.weight, has: (x) => !!inList(x)?.on,
        weigh: (x, n) => { inList(x).weight = fit(n, -100, 100, 0.01); save(); put('loras'); },
        drop: (x) => { dropLora(inList(x)); return 'Убрал из карточки «Лоры»'; },
        add(x, n) {
            if (alien(x)) return `Это лора под ${x.base}, с Krea 2 она не заработает`;
            const old = U.loras.findIndex((l) => l.model === x.model), l = lora(x, n);
            if (old >= 0) { turn(U.loras[old], false); U.loras[old] = l; } else U.loras.push(l);
            if (l.words[0]) addWord(l.words[0]);
            save(); put('loras'); want(l);
            return `Добавил в «Лоры» с силой ${n}`;
        },
        take(text, list) {                                                         // свои прежние лоры не удаляем, а выключаем
            const undo = undoer(), got = (list || []).filter((i) => !alien(i) && (i.have || i.soon)).map((i) => lora(i.have || i.soon, i.weight));
            U.prompt = text;
            if (list) { for (const l of U.loras) { l.on = false; l.used = []; } U.loras = [...got, ...U.loras.filter((l) => !got.some((g) => g.model === l.model))]; }
            redraw(); if (list) for (const l of got) want(l);
            return { say: !list ? 'Промпт заменён' : got.length < list.length ? `Взял промпт, лор: ${got.length} из ${list.length}. Остальные платные, удалены или не под Krea 2` : 'Взял промпт и лоры: ' + got.length, undo };
        },
        params(p, x) {
            const undo = undoer(), did = [], no = [], n = (k) => (p[k] === undefined ? NaN : Number(p[k]));
            if (n('Шаги') >= 1 && n('Шаги') <= 150) { U.steps = Math.min(60, Math.round(n('Шаги'))); did.push('шаги'); }
            if (n('CFG') >= 1 && n('CFG') <= 15) { U.cfg = fit(n('CFG'), 1, 15, 0.1); did.push('CFG'); }
            if (Number.isInteger(n('Seed')) && n('Seed') >= 0 && n('Seed') <= 4294967295) { U.seed = n('Seed'); did.push('сид'); } else if (n('Seed') > 0) no.push('Сид слишком длинный, он из ComfyUI: точной копии не будет');
            if (p['Семплер']) {                                                    // «Euler Beta», «dpmpp_2m»: семплер, а за ним, бывает, шедулер
                const t = flat(p['Семплер']), s = [...S.samplers].sort((a, b) => flat(b).length - flat(a).length).find((s) => t.startsWith(flat(s)) && (t === flat(s) || S.schedulers.some((c) => flat(c) === t.slice(flat(s).length))));
                if (s) { U.sampler = s; did.push('семплер'); const c = S.schedulers.find((c) => flat(c) === t.slice(flat(s).length)); if (c) U.scheduler = c; } else no.push('Семплера «' + p['Семплер'] + '» у нас нет');
            }
            if (Math.min(x.w, x.h) >= 512 && x.w * x.h <= 2.6e6) { U.width = Math.round(x.w / 16) * 16; U.height = Math.round(x.h / 16) * 16; did.push(`размер ${U.width}×${U.height}`); } else no.push(`Размер ${x.w}×${x.h} не взял: похоже, картинку увеличивали`);
            if (!did.length) return { say: 'Подходящих настроек нет. ' + no.join('. ') };
            redraw();
            return { say: 'Поставил: ' + did.join(', ') + (no.length ? '. ' + no.join('. ') : ''), undo };
        },
        async choose(have) {
            if (alien(have)) return `Это модель под ${have.base}, наш энкодер с ней не заработает`;
            await pull(); S = await call('refresh', {});
            return useModel(have) ? 'Модель выбрана: ' + have.title : 'Neo ещё не видит эту модель, нажми «Обновить список» в карточке «Модель»';
        },
    };
    let colWin = null;
    function collections() {
        if (!window.SudcolHost.mount) { oops('«Мои коллекции» не загрузились: обнови страницу'); return; }
        if (!colWin) {                                                             // окно одно на всё время: папка и прокрутка остаются на месте
            const box = el('div', { id: 'sudcol' });
            colWin = el('dialog', { className: 'colwin', ariaLabel: 'Мои коллекции' }, el('div', { className: 'dh' }, el('h2', { textContent: 'Мои коллекции' }), icon('x', 'Закрыть', () => colWin.close())), box);
            colWin.addEventListener('keydown', (e) => e.stopPropagation());
            colWin.tabIndex = -1; document.body.append(colWin); window.SudcolHost.mount(box);
        }
        colWin.showModal(); colWin.focus();
    }

    // ───── настройки и звук ─────
    const P = { sound: true, volume: 60, ckpt: true, ...mem.get('prefs', {}) }, keepP = () => mem.set('prefs', P);
    let ears = null;
    const audio = () => { const A = window.AudioContext || window.webkitAudioContext; if (!ears && A) ears = new A(); if (ears && ears.state !== 'running') ears.resume().catch(() => { /* ждём первого нажатия */ }); return ears; };
    for (const n of ['pointerup', 'keydown']) document.addEventListener(n, () => { if (P.sound) audio(); }, { capture: true });     // браузер разрешает звук только после нажатия
    function chime(bad) {                                                          // та же мелодия, что в старом /sud; ошибка звучит вниз
        const a = audio(); if (!a || !P.volume) return;
        const t0 = a.currentTime + 0.02, main = a.createGain(); main.gain.value = 0.004 * P.volume; main.connect(a.destination);
        (bad ? [[523.25, 0], [392, 0.2]] : [[659.25, 0], [880, 0.16]]).forEach(([f, dt]) => [[1, 1], [2.01, 0.25], [3.02, 0.08]].forEach(([k, vol]) => {
            const o = a.createOscillator(), g = a.createGain(), t = t0 + dt;
            o.frequency.value = f * k; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
            o.connect(g); g.connect(main); o.start(t); o.stop(t + 1.5);
        }));
    }
    // ───── приложение (PWA) ─────
    let ask = null;                                                                // приглашение Chrome: приходит, только если ещё не установлено
    const isApp = () => ['window-controls-overlay', 'standalone', 'minimal-ui'].some((m) => matchMedia(`(display-mode: ${m})`).matches);
    addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; const b = $('inst'); if (b) b.replaceChildren(...install()); });
    addEventListener('appinstalled', () => { ask = null; const b = $('inst'); if (b) b.replaceChildren(el('div', { className: 'hint', textContent: 'Установлено. Ищи значок sud среди приложений.' })); });
    function install() {
        const hint = (t) => el('div', { className: 'hint', textContent: t });
        if (isApp()) return [hint(matchMedia('(pointer: fine)').matches && !matchMedia('(display-mode: window-controls-overlay)').matches ? 'Открыто приложением. Стрелочка ⌃ в заголовке окна убирает и сам заголовок.' : 'Открыто приложением.')];
        if (!ask) return [hint('В меню браузера ⋮ выбери «Установить» или «Добавить на главный экран». Если уже установлено, открой по значку.')];
        return [el('button', { className: 'btn', type: 'button', textContent: 'Установить', on: { click: async () => { const e = ask; ask = null; e.prompt(); await e.userChoice; const b = $('inst'); if (b) b.replaceChildren(...install()); } } }), hint('Своё окно и значок, без адресной строки и вкладок.')];
    }
    function settings() {
        const check = (t, on, fn) => el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: on, on: { change: (e) => fn(e.target.checked) } }), t);
        const vol = el('input', { type: 'range', min: 5, max: 100, step: 5, id: 'vol', on: { input: () => { P.volume = Number(vol.value); out.textContent = P.volume + '%'; keepP(); }, change: () => chime() } });
        vol.value = P.volume;
        const out = el('span', { className: 'lp', textContent: P.volume + '%' }), more = el('div', { className: 'more', hidden: !P.sound },
            el('div', { className: 'volr' }, el('label', { htmlFor: 'vol', textContent: 'Громкость' }), vol, out, icon('play', 'Послушать', () => chime())),
            check('Звук, когда скачался чекпоинт', P.ckpt, (v) => { P.ckpt = v; keepP(); }));
        dialog('Настройки', 'about', el('div', { className: 'dbody' },
            el('h3', { textContent: 'Звук' }), check('Звук, когда вся очередь нарисована', P.sound, (v) => { P.sound = v; more.hidden = !v; keepP(); if (v) chime(); }), more,
            el('h3', { textContent: 'Вид' }), check('Размыть 18+ в папках и примерах', blurred(), blur),
            el('h3', { textContent: 'Приложение' }), el('div', { id: 'inst', className: 'inst' }, ...install()),
            el('div', { className: 'hint', textContent: 'Настройки помнит этот браузер.' })));
    }
    // в свёрнутой вкладке Chrome тормозит обычные таймеры до раза в минуту, и звук бы опаздывал; у воркера таймеры живые
    const later = (() => {
        const jobs = new Map(); let w = null, n = 0;
        try { w = new Worker(URL.createObjectURL(new Blob(['onmessage=(e)=>setTimeout(()=>postMessage(e.data[0]),e.data[1])'], { type: 'text/javascript' }))); w.onmessage = (e) => { const f = jobs.get(e.data); jobs.delete(e.data); if (f) f(); }; w.onerror = () => { w = null; for (const [k, f] of jobs) { jobs.delete(k); f(); } }; } catch { w = null; }
        return { set: (f, ms) => { if (!w) return -setTimeout(f, ms); jobs.set(++n, f); w.postMessage([n, ms]); return n; }, clear: (id) => { if (id < 0) clearTimeout(-id); else jobs.delete(id); } };
    })();

    // ───── рисование ─────
    function buttons() {
        const run = live.length > 0;
        $('stop').hidden = !run; $('progress').hidden = !run; $('gen').textContent = run ? 'Ещё в очередь' : 'Создать';
        $('skip').hidden = !run || live[0].count < 2;
        $('wait').textContent = live.length > 1 ? 'в очереди ещё ' + (live.length - 1) : '';
    }
    async function generate() {
        oops(); U.prompt = $('prompt').value; U.negative = $('negative').value; save();
        $('gen').disabled = true;
        try {
            const r = await call('generate', U);
            if (U.loras.some((l) => l.on && !fileOf(l.version))) setTimeout(pull, 700);
            halted = false; live.push({ ...r, seen: -1 });
            if (live.length === 1) { open = null; begin(); }
            buttons(); show();
        } catch (e) { oops('Не запустилось: ' + e.message); }
        $('gen').disabled = false;
    }
    function begin() { preview = ''; part = 0; doing = ''; $('bar').style.width = '0'; $('ptext').textContent = ''; later.clear(timer); poll(); }
    async function poll() {
        const t = live[0];
        if (!t) return;
        try {
            const r = await call(`task/${t.id}?seen=${t.seen}`);
            link(true);
            if (r.preview_no != null) t.seen = r.preview_no;
            if (r.preview) preview = r.preview;
            t.images = r.images; t.n = r.n; t.count = r.count; part = r.part || 0; doing = r.title; show();
            $('bar').style.width = r.percent + '%';
            $('ptext').textContent = [r.count > 1 && `${Math.min(r.n + 1, r.count)} из ${r.count}`, r.title].filter(Boolean).join(' · ');
            if (r.done) {
                if (S.far[U.te]) call('state').then((d) => { S = d; settle(); put('model'); }, () => {});      // энкодер мог докачаться
                if (r.error || r.warn) oops(r.error ? 'Не получилось: ' + r.error : 'Нарисовал, но ' + r.warn);
                live.shift(); buttons();
                if (t.images.length) runs.unshift(t);
                if (!live.length && !open && t.images.length === 1) open = t.images[0].key;      // одна картинка: сразу крупно, сетка ни к чему
                if (live.length) begin(); else if (P.sound && !halted) chime(!!r.error);
                show();
                if (!live.length) halted = false;
                return;
            }
        } catch (e) {
            if (e.code === 404) { oops(e.message); live = []; preview = ''; await past(); show(); buttons(); return; }
            link(false);
        }
        timer = later.set(poll, 500);
    }
    async function halt(skip) {
        const list = skip ? live.slice(0, 1) : [...live].reverse();                 // сначала снимаем ожидающих, чтобы следующая не успела начаться
        for (const t of list) { try { await call('stop', { id: t.id, skip }); } catch (e) { oops(e.message); } }
    }
    function link(ok, text) { $('conn').className = 'st ' + (ok ? 'ok' : 'bad'); $('conn').lastElementChild.textContent = text || (ok ? (S && S.demo ? 'тренажёр: картинки понарошку' : 'на связи') : 'нет связи, пробую снова…'); }
    function theme(t) {
        if (t) { document.documentElement.dataset.theme = t; try { localStorage.setItem('sudden-neo-theme', t); } catch { /* приватный режим */ } }
        const dark = document.documentElement.dataset.theme !== 'light', n = dark ? 'Светлая тема' : 'Тёмная тема';
        document.querySelector('meta[name=theme-color]').content = dark ? '#282828' : '#fbf1c7';      // полоска окна у приложения
        $('theme').innerHTML = svg(dark ? 'sun' : 'moon'); $('theme').title = $('theme').ariaLabel = n;
    }

    // ───── память и диск пода ─────
    async function sys() {
        if (!document.hidden) {
            try {
                const d = await call('sys'), gb = (v) => (v < 10 ? v.toFixed(1) : Math.round(v));
                const one = (label, v, warn, bad, text, hint) => {
                    if (!v) return null;
                    const p = Math.min(100, Math.round(100 * v[0] / v[1]));
                    return el('div', { className: 'res' + (p >= bad ? ' bad' : p >= warn ? ' warn' : ''), title: `${hint}: занято ${gb(v[0])} из ${gb(v[1])} ГБ (${p}%)` }, el('span', {}, el('b', { textContent: label }), text), el('i', { innerHTML: `<u style="width:${p}%"></u>` }));
                };
                const of = (v) => v && `${gb(v[0])} / ${gb(v[1])} ГБ`;
                $('sys').replaceChildren(...[one('Диск', d.disk, 80, 92, `ещё ${gb(d.disk[1] - d.disk[0])} ГБ`, 'Диск'), one('VRAM', d.vram, 92, 98, of(d.vram), S && S.demo ? 'Видеопамять, в тренажёре понарошку' : 'Видеопамять'), one('RAM', d.ram, 88, 96, of(d.ram), 'Оперативная память')].filter(Boolean));
                $('sys').hidden = false;
            } catch { /* связь покажет зелёная точка */ }
        }
        setTimeout(sys, 4000);
    }

    // ───── на весь экран: колёсико или щипок масштабируют к точке, тянуть двигает, ← → листают ─────
    const Z = { key: '', w: 1, h: 1, k: 1, x: 0, y: 0 };                           // k: точек экрана CSS на точку картинки
    const zTop = () => $('lb').querySelector('.lbar').offsetHeight, zFit = () => Math.min(innerWidth / Z.w, (innerHeight - zTop()) / Z.h);
    const zoomed = () => Z.k > zFit() * 1.01;
    function zPut() {
        const W = innerWidth, top = zTop(), H = innerHeight - top, w = Z.w * Z.k, h = Z.h * Z.k;
        Z.x = w <= W ? (W - w) / 2 : Math.min(0, Math.max(W - w, Z.x));
        Z.y = h <= H ? top + (H - h) / 2 : Math.min(top, Math.max(innerHeight - h, Z.y));      // край картинки не уезжает за край экрана
        $('lbimg').style.transform = `translate(${Z.x}px, ${Z.y}px) scale(${Z.k})`;
        $('lbzoom').textContent = Math.round(Z.k * devicePixelRatio * 100) + '%';
        $('lb').classList.toggle('pixel', Z.k * devicePixelRatio >= 3); $('lb').classList.toggle('zoomed', zoomed());
    }
    function zTo(x, y, k) {
        k = Math.min(Math.max(8 / devicePixelRatio, zFit()), Math.max(Math.min(zFit(), 1 / devicePixelRatio), k));
        Z.x = x - (x - Z.x) * k / Z.k; Z.y = y - (y - Z.y) * k / Z.k; Z.k = k; zPut();
    }
    const zAll = () => { Z.k = zFit(); zPut(); }, zOne = (x = innerWidth / 2, y = innerHeight / 2) => zTo(x, y, 1 / devicePixelRatio);
    function zoomShow() {
        const s = opened(), im = $('lbimg');
        $('lbinfo').textContent = $('info').textContent; $('lbprev').disabled = $('prev').disabled; $('lbnext').disabled = $('next').disabled;
        if (Z.key === s.key) return;
        Object.assign(Z, { key: s.key, w: s.w || 1024, h: s.h || 1024 });
        im.width = Z.w; im.height = Z.h; im.style.backgroundImage = `url(api/thumb/${s.key})`; im.src = 'api/image/' + s.key;      // пока грузится большая, видна миниатюра
        $('lbdl').href = im.src; $('lbdl').download = s.file;
        zAll();
    }
    function zoom() {
        const lb = $('lb'), touch = new Map(); let from = null, moved = false;
        const start = () => { if (!opened()) return; Z.key = ''; lb.showModal(); lb.focus(); zoomShow(); };
        $('img').onclick = $('full').onclick = start; $('full').innerHTML = svg('full');
        $('lbx').innerHTML = svg('x'); $('lbdl').innerHTML = svg('down'); $('lbprev').innerHTML = svg('left'); $('lbnext').innerHTML = svg('right');
        $('lbx').onclick = () => lb.close(); $('lbfit').onclick = zAll; $('lbone').onclick = () => zOne(); $('lbprev').onclick = () => step(-1); $('lbnext').onclick = () => step(1);
        addEventListener('resize', () => { if (lb.open) { if (lb.classList.contains('zoomed')) zPut(); else zAll(); } });
        lb.addEventListener('wheel', (e) => { e.preventDefault(); const d = e.deltaY * (e.deltaMode === 1 ? 33 : 1) * (e.ctrlKey ? 5 : 1); zTo(e.clientX, e.clientY, Z.k * Math.exp(-Math.max(-120, Math.min(120, d)) * 0.0017)); }, { passive: false });
        const mid = () => { const [a, b] = [...touch.values()]; return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) } : { x: a.x, y: a.y, d: 0 }; };
        lb.addEventListener('pointerdown', (e) => {
            if (e.button || e.target.closest('button, a')) return;
            touch.set(e.pointerId, { x: e.clientX, y: e.clientY }); lb.setPointerCapture(e.pointerId);
            if (touch.size === 1) { moved = false; from = { x: e.clientX, y: e.clientY, swipe: e.pointerType !== 'mouse' && !zoomed() }; } else { from.swipe = false; moved = true; }
        });
        lb.addEventListener('pointermove', (e) => {
            if (!touch.has(e.pointerId) || touch.size > 2) return;
            const a = mid(); touch.set(e.pointerId, { x: e.clientX, y: e.clientY }); const b = mid();
            if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 5) moved = true;
            if (!from.swipe) { Z.x += b.x - a.x; Z.y += b.y - a.y; if (a.d > 0 && b.d > 0) zTo(b.x, b.y, Z.k * b.d / a.d); else zPut(); }
        });
        const end = (e) => {
            if (!touch.delete(e.pointerId) || touch.size) return;
            const d = e.clientX - from.x;
            if (e.type === 'pointerup' && from.swipe && Math.abs(d) > 60 && Math.abs(d) > Math.abs(e.clientY - from.y)) step(d < 0 ? 1 : -1);
        };
        lb.addEventListener('pointerup', end); lb.addEventListener('pointercancel', end);
        lb.addEventListener('close', () => touch.clear());
        lb.addEventListener('dblclick', (e) => { if (e.target.closest('button, a')) return; if (zoomed()) zAll(); else if (zFit() * devicePixelRatio < 0.95) zOne(e.clientX, e.clientY); else zTo(e.clientX, e.clientY, Z.k * 2.5); });
        lb.addEventListener('keydown', (e) => {
            const f = { ArrowLeft: () => step(-1), ArrowRight: () => step(1), 0: zAll, 1: () => zOne(), '+': () => zTo(innerWidth / 2, innerHeight / 2, Z.k * 1.25), '=': () => zTo(innerWidth / 2, innerHeight / 2, Z.k * 1.25), '-': () => zTo(innerWidth / 2, innerHeight / 2, Z.k / 1.25) }[e.key];
            if (f && !e.ctrlKey && !e.metaKey) { e.preventDefault(); f(); }
        });
    }
    async function past() {
        try { const all = (await call('runs')).runs; live = all.filter((r) => !r.done).map((r) => ({ ...r, seen: -1 })); runs = all.filter((r) => r.done).reverse(); } catch { runs = []; }
    }
    async function boot() {
        try { S = await call('state'); } catch (e) { link(false); setTimeout(boot, 3000); return; }
        link(true); settle(); put('model', 'loras', 'sampling', 'size', 'seed', 'hires'); negative(); blur(blurred()); pull();
await past(); buttons(); show();                                           // страницу перезагрузили: запуски помнит Neo
        if (live.length) begin();
    }
    $('dl').innerHTML = svg('down'); $('prev').innerHTML = svg('left'); $('next').innerHTML = svg('right'); theme();
    $('prompt').value = U.prompt; $('negative').value = U.negative;
    for (const k of ['prompt', 'negative']) {
        $(k).addEventListener('input', () => { U[k] = $(k).value; save(); if (k === 'prompt') words(); });
        $(k).addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!$('gen').disabled) generate(); } });
    }
    $('theme').onclick = () => theme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
    $('cols').innerHTML = svg('folder') + '<span>Коллекции</span>'; $('cols').onclick = collections;
    $('gear').innerHTML = svg('gear'); $('gear').onclick = settings;
    $('gen').onclick = generate; $('stop').onclick = () => { halted = true; halt(false); }; $('skip').onclick = () => halt(true);
    $('tiles').innerHTML = svg('grid'); $('tiles').onclick = () => { paneShut = !paneShut; mem.set('paneshut', paneShut); show(); }; $('back').onclick = () => look(null);
    new ResizeObserver(layout).observe($('pane'));
    $('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
    document.addEventListener('keydown', (e) => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (document.querySelector('dialog[open]')) return; if (e.key === 'Escape' && !$('back').hidden) look(null); if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });
    zoom();
    let sx = null;
    $('big').addEventListener('touchstart', (e) => { sx = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
    $('big').addEventListener('touchend', (e) => { if (sx === null) return; const d = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(d) > 60) step(d < 0 ? 1 : -1); });
    boot(); sys();
})();
