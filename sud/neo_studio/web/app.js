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
        into: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/><path d="M12 10v6M9 13.500l3 3 3-3"/>',
        plus: '<path d="M5 12h14M12 5v14"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', check: '<path d="M20 6 9 17l-5-5"/>',
        cloud: '<path d="M12 13v8l-4-4M12 21l4-4"/><path d="M4.4 15.3A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.4 8.3"/>',
        eye: '<path d="M2 12.3a1 1 0 0 1 0-.7 10.8 10.8 0 0 1 20 0 1 1 0 0 1 0 .7 10.8 10.8 0 0 1-20 0"/><circle cx="12" cy="12" r="3"/>',
        info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
        face: '<path d="M16 5h6M19 2v6"/><path d="M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5"/><circle cx="12" cy="10" r="3"/><path d="M6.5 21a5.5 5.5 0 0 1 11 0"/>',
        star: '<path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5-5.9-3.1-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"/>',
        wand: '<path d="m21.6 3.6-1.2-1.2a1.2 1.2 0 0 0-1.8 0L2.4 18.6a1.2 1.2 0 0 0 0 1.8l1.2 1.2a1.2 1.2 0 0 0 1.8 0L21.6 5.4a1.2 1.2 0 0 0 0-1.8M14 7l3 3M5 6v4M19 14v4M10 2v2M7 8H3M21 16h-4M11 3H9"/>', cmp: '<path d="M12 3v18M8 8l-4 4 4 4M16 8l4 4-4 4"/>',
        brush: '<path d="m14.6 17.9-10.7-2.9M18.4 2.6a1 1 0 0 1 3 3l-5 5-3-3zM9 8c-1.8 2.7-4 3.500-6.600 4a.5.5 0 0 0-.3.8l7.300 8.900a1 1 0 0 0 1.200.2C12.200 20.700 15 17 15 14"/>', undo: '<path d="M9 14 4 9l5-5M4 9h10.500a5.500 5.500 0 0 1 0 11H11"/>',
        dice3: '<rect width="18" height="18" x="3" y="3" rx="3"/><path d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01"/>', file: '<path d="M12 13V3M7 8l5-5 5 5M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
        chev: '<path d="m6 9 6 6 6-6"/>',
        eyeoff: '<path d="M10.7 5.1a10.7 10.7 0 0 1 11.2 6.6 1 1 0 0 1 0 .7 10.8 10.8 0 0 1-1.4 2.5M14.1 14.2a3 3 0 0 1-4.3-4.3"/><path d="M17.5 17.5a10.8 10.8 0 0 1-15.4-5.2 1 1 0 0 1 0-.7 10.8 10.8 0 0 1 4.4-5.1M2 2l20 20"/>',
        power: '<path d="M12 2v10M18.4 6.6a9 9 0 1 1-12.8 0"/>',
        layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 12 10 5 6-3M2 17l10 5 3-1.5M19 16v6M22 19h-6"/>',
        up: '<path d="m18 15-6-6-6 6"/>',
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
    const save = () => { mem.set('set', U); summary(); preMarks(); capture(); lost(); };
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
    const VAES = { 'qwen_image_vae.safetensors': 'Штатный', 'qwen_image_hdr_vae-BF16.safetensors': 'HDR · сочнее', 'qwen_image_HDR_vae_fp32_comfy.safetensors': 'HDR яркий · сочнее всего', 'Krea2-HD-vae.safetensors': 'HD · контрастнее' };
    const vaeName = (n) => VAES[n] || short(n), extra = (n) => (S.far[n] ? ` · скачается, ${size(S.far[n])}` : '');
    function choose(o, key, list, label = (x) => x, first) {
        const s = el('select', { on: { change: () => { o[key] = s.value; save(); } } }, first && el('option', { value: '', textContent: first }), list.map((x) => el('option', { value: x, textContent: label(x) })));
        s.value = o[key];
        return s;
    }
    const fit = (v, lo, hi, step) => { const k = Math.round(1 / Math.min(step, 1)); return Math.min(hi, Math.max(lo, Math.round(Math.round(v / step) * step * k) / k)); };
    function slide(o, key, label, lo, hi, step, then) {                            // ползунок и поле для точного числа
        const id = 'f-' + (o === U ? '' : o === U.hr ? 'hr-' : o === upSet ? 'up-' : 'ex-') + key;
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
        up: () => (up.src ? `${up.src.w}×${up.src.h} → ${upTo().join('×')}` : 'старая картинка → чище и крупнее'),
        pre: () => { const p = preRef(), n = Pre.list('full').length; return p ? p.name + (preChanged(p) ? ' · изменён' : '') : n || 'нет'; },
        wild: () => { const n = Wild.list().length, k = Wild.list().filter(inPrompt).length; return n ? `${n}${k ? ` · ${k} вкл` : ''}` : 'нет'; },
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
                field('Текстовый энкодер', choose(U, 'te', S.te, (n) => short(n) + extra(n))), S.vae.length > 1 && field('VAE: цвет и детали', choose(U, 'vae', S.vae, (n) => vaeName(n) + extra(n))));
        },
        loras() {
            rows.clear();
            const hid = icon(hideOff ? 'eyeoff' : 'eye', hideOff ? 'Показать выключенные лоры' : 'Скрыть выключенные лоры', () => { hideOff = !hideOff; mem.set('hideoff', hideOff); peek.clear(); put('loras'); }, hideOff ? 'on' : '');
            hid.ariaPressed = hideOff;
            lst = U.loras.length ? el('div', { className: 'lst' }, groups.flatMap((g) => [groupHead(g), ...U.loras.filter((l) => groupOf(l.model) === g).map(loraRow), groupMore(g)])) : null;
            if (lst) arrange();
            return card('loras', 'Лоры', [U.loras.length > 0 && hid, U.loras.length > 0 && icon('layers', 'Новая группа', () => groupBox(newGroup())), icon('plus', 'Добавить лору из моих папок', () => picker())].filter(Boolean),
                shareHint(), lst, !U.loras.length && el('button', { type: 'button', className: 'btn', textContent: 'Выбрать из моих папок', on: { click: () => picker() } }));
        },
        pre: () => preCard(),
        wild() {
            const list = Wild.list(), st = Wild.state();
            const say = wildSay && el('div', { className: 'hint wsay', role: 'status' }, wildSay.text, wildSay.undo && el('button', { type: 'button', className: 'btn', textContent: 'Вернуть', on: { click: wildSay.undo } }));
            return card('wild', 'Вайлдкарды', [icon('file', 'Загрузить файлы .txt', wildFiles), icon('plus', 'Новый список', () => wildRoom('', true))],
                say, list.length ? el('div', { className: 'wl' }, list.map(wildRow)) : el('div', { className: 'hint', textContent: 'Список вариантов в файле .txt, по одному на строке. Загрузи файлы стрелкой сверху или перетащи их сюда. В промпте имя файла пишется так: __outfit__. Без файла тоже можно: {red|blue|green} dress.' }),
                el('div', { className: 'bar2' }, el('button', { type: 'button', className: 'btn', innerHTML: svg('dice3') + 'Примерить', title: 'Показать, что получится, не рисуя', on: { click: wildTry } }), el('button', { type: 'button', className: 'btn', innerHTML: svg('pen') + 'Редактор', title: 'Все списки на весь экран, с переводом', on: { click: () => wildRoom() } }), list.length > 0 && el('button', { type: 'button', className: 'btn', textContent: 'Скачать все', title: 'Одним файлом, про запас. Загружается той же стрелкой', on: { click: () => giveFile(`wildcards-${new Date().toLocaleDateString('sv')}.json`, Wild.backup()) } })),
                wildSeen && el('div', { className: 'wtry', textContent: wildSeen }),
                list.length > 0 && st !== 'ok' && el('div', { className: 'hint' }, st === 'err' ? 'Общее хранилище не ответило: ' + Wild.why() + '. Списки пока только в этом браузере. ' : 'Списки только в этом браузере. С паролем от превью они появятся на всех устройствах. ', el('button', { type: 'button', className: 'btn', textContent: st === 'err' ? 'Ещё раз' : 'Ввести пароль', on: { click: () => (st === 'err' ? Wild.sync() : settings()) } })));
        },
        up() {
            const s = up.src, u = upSet;
            const pickFile = () => { const i = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', on: { change: () => i.files[0] && upTake(i.files[0], i.files[0].name) } }); i.click(); };
            const say = up.say && el('div', { className: 'hint wsay', role: 'status', textContent: up.say });
            if (!s) return card('up', 'Улучшить картинку', [], el('button', { type: 'button', className: 'upin', innerHTML: svg('file'), on: { click: pickFile } }, el('span', { textContent: 'Перетащи сюда старую картинку или нажми' })), say);
            const how = up.mask ? 'paint' : 'denoise', again = () => { upKeep(); put('up'); };
            const mark = () => { for (const [v, b] of kits) { b.classList.toggle('on', u[how] === v); b.ariaPressed = u[how] === v; } };
            const kits = (up.mask ? [['Бережно', 0.4], ['Заметно', 0.6], ['Сильно', 0.8]] : [['Бережно', 0.2], ['Заметно', 0.4], ['Сильно', 0.6]]).map(([t, v]) => [v, el('button', { type: 'button', className: 'pill', textContent: t, on: { click: () => { u[how] = v; again(); } } })]);
            const big = [1, 1.5, 2].map((v) => el('button', { type: 'button', className: 'pill' + (u.scale === v ? ' on' : ''), ariaPressed: u.scale === v, textContent: '×' + String(v).replace('.', ','), on: { click: () => { u.scale = v; again(); } } }));
            const fits = [['x', 'В X раз'], ['in', 'Вписать'], ['crop', 'Обрезать'], ['pad', 'Дорисовать края']].map(([v, t]) => el('button', { type: 'button', className: 'pill' + (u.fit === v ? ' on' : ''), ariaPressed: u.fit === v, textContent: t, on: { click: () => { u.fit = v; again(); } } }));
            const list = sizes.map((x) => x.join('×')), cur = `${u.w}×${u.h}`, pickSize = el('select', { ariaLabel: 'Размер из списка', on: { change: () => { [u.w, u.h] = pickSize.value.split('×').map(Number); again(); } } }, (list.includes(cur) ? list : [cur, ...list]).map((x) => el('option', { value: x, textContent: x }))); pickSize.value = cur;
            const text = el('textarea', { rows: 4, value: up.text, placeholder: 'Что на картинке? Можно пусто, но с описанием выходит точнее', on: { input: () => { up.text = text.value; } } });
            const [w, h] = upTo(), on = U.loras.filter((l) => l.on && l.weight);
            mark();
            return card('up', 'Улучшить картинку', [icon('x', 'Убрать картинку', () => { up.src = null; up.say = ''; up.no++; put('up'); })],
                el('div', { className: 'upsrc' }, el('button', { type: 'button', className: 'upth', title: 'Закрасить место', on: { click: paint } }, el('img', { src: s.url, alt: 'Исходная картинка' }), up.mask && el('img', { src: up.mask, alt: '', className: 'tint' })), el('div', {}, el('b', { textContent: s.name }), el('small', { textContent: `${s.w}×${s.h} → ${w}×${h}` }), el('button', { type: 'button', className: 'btn', textContent: 'Другая', on: { click: pickFile } }))),
                say,
                el('div', { className: 'bar2' }, el('button', { type: 'button', className: 'btn' + (up.mask ? ' go1' : ''), innerHTML: svg('brush') + (up.mask ? 'Изменить закрашенное' : 'Закрасить место'), title: 'Перерисуется только закрашенное: рука, лицо, фон', on: { click: paint } }), up.mask && el('button', { type: 'button', className: 'btn', textContent: 'Стереть', on: { click: () => { up.strokes = []; up.mask = ''; put('up'); } } })),
                field(up.mask ? 'Что должно быть на закрашенном месте' : 'Что на картинке', text),
                el('div', { className: 'bar2' }, el('button', { type: 'button', className: 'btn', innerHTML: svg('face') + (up.ask ? 'Стоп' : 'Описать картинку'), title: 'Krea 2 посмотрит на картинку и сама напишет промпт', on: { click: upAsk } }), s.old && s.old !== up.text && el('button', { type: 'button', className: 'btn', textContent: 'Промпт из файла', on: { click: () => { up.text = s.old; up.say = ''; put('up'); } } })),
                el('div', { className: 'pills' }, el('span', { className: 'hint', textContent: 'Сколько менять' }), kits.map((k) => k[1])), slide(u, how, 'Denoise', 0.05, 1, 0.01, () => { mark(); upKeep(); }),
                up.mask && el('div', { className: 'hint', textContent: 'Перерисуется только закрашенное, остальное останется как есть.' }),
                el('div', { className: 'pills' }, el('span', { className: 'hint', textContent: 'Размер' }), fits),
                ...(u.fit === 'x' ? [el('div', { className: 'pills' }, big), slide(u, 'scale', 'Во сколько', 0.5, 4, 0.05, () => { upKeep(); const n = cards.up.querySelector('.upsrc small'); if (n) n.textContent = `${s.w}×${s.h} → ${upTo().join('×')}`; })]
                    : [field('Из списка', pickSize), el('div', { className: 'line' }, whole(u, 'w', 'Ширина', 256, 4096, 16, again), icon('swap', 'Поменять местами', () => { [u.w, u.h] = [u.h, u.w]; again(); }), whole(u, 'h', 'Высота', 256, 4096, 16, again)),
                        el('div', { className: 'hint', textContent: { in: 'Картинка целиком, пропорции свои. Размер это предел.', crop: 'Заполнит размер целиком, лишнее по краям срежет поровну.', pad: 'Картинка целиком, а пустые поля вокруг дорисует. Идёт в два захода, дольше обычного.' }[u.fit] })]),
                w * h > 4.2e6 && el('div', { className: 'hint', textContent: 'Размер большой: может рисовать долго или не хватить видеопамяти.' }),
                el('div', { className: 'hint', textContent: 'Модель, VAE и шаги те же, что выбраны выше. ' + (on.length ? 'Включённые лоры участвуют: ' + on.map((l) => l.name).join(', ') + '.' : 'Лоры не включены.') }),
                el('button', { type: 'button', className: 'gen upgo', textContent: 'Улучшить', on: { click: (e) => upGo(e.currentTarget) } }));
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
        if (!mem.get('te3', false)) { U.te = ''; mem.set('te3', true); }             // 27.12: основным снова стал штатный, запомненный Heretic один раз сбрасываем
        if (!mem.get('vae2', false)) { U.vae = ''; mem.set('vae2', true); }           // и так же основным стал VAE «HDR»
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
    async function want(l) { try { await col('want', { model: l.model, version: l.version, repo: U.hf || '' }); } catch (e) { oops(`Лора «${l.name}»: ${e.message}`); if (inPicker) inPicker.say(e.message); } pull(); }

    // триггер-слова живут в самом промпте: видно и можно поправить руками
    let areaNow = $('prompt'); const area = () => areaNow, inPrompt = (x) => area().value.toLowerCase().includes(Wild.token(x.name).toLowerCase()), hasWord = (w) => area().value.includes(w);
    const write = (t) => { area().value = t; if (area() === $('prompt')) { U.prompt = t; save(); } words(); wildMarks(); };      // пока открыт пресет, area() это он, а не промпт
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
    const words = () => { for (const b of document.querySelectorAll('.word')) { const on = hasWord(b.dataset.w); b.classList.toggle('on', on); b.ariaPressed = on; } lost(); };
    const wordBtn = (w, l) => { const b = el('button', { type: 'button', className: 'pill word' + (hasWord(w) ? ' on' : ''), title: w, textContent: w, ariaPressed: hasWord(w), on: { click: () => { if (hasWord(w)) dropWord(w); else { addWord(w); if (l && area() === $('prompt')) enlist(l); } } } }); b.dataset.w = w; return b; };      // слово без самой лоры ничего не даёт: включаем и её
    const own = mem.get('words', {}), wordsOf = (l) => [...new Set([...l.words, ...(own[l.model] || [])])];
    const busy = (w, not) => U.loras.some((o) => o !== not && o.on && wordsOf(o).includes(w));     // слово нужно и другой включённой лоре
    function turn(l, on) {                                                         // выключили лору — её слова уходят из промпта, включили — возвращаются
        if (on) { l.on = true; for (const w of l.used || []) addWord(w); l.used = []; } else { l.used = wordsOf(l).filter(hasWord); l.on = false; for (const w of l.used) if (!busy(w, l)) dropWord(w); }
        save();
    }
    function enlist(l) {                                                           // лора точно рисует: нет в списке — встаёт, выключена — включается
        const have = U.loras.find((x) => x.version === l.version);
        if (have && have.on) return;
        if (have) turn(have, true); else { U.loras.push(Object.assign(l, { weight: l.weight || 1, on: true, used: [] })); save(); want(l); }
        unfold(l.model); put('loras'); lost();
    }
    // слово лоры в промпте есть, а сама лора выключена: без подсказки это не заметить, лицо просто выходит чужое
    const lostNow = () => {
        const t = U.prompt.toLowerCase(), says = (w) => { const k = w.toLowerCase().replace(/^[\s,]+|[\s,]+$/g, ''), i = k.length > 2 ? t.indexOf(k) : -1; return i >= 0 && !/[\p{L}\p{N}]/u.test((t[i - 1] || ' ') + (t[i + k.length] || ' ')); };
        const live = new Set(U.loras.filter((l) => l.on && l.weight).flatMap(wordsOf));
        return U.loras.filter((l) => !(l.on && l.weight) && wordsOf(l).some((w) => !live.has(w) && says(w)));
    };
    function lost() {
        const ls = lostNow(), n = $('lost'); n.hidden = !ls.length; tintPrompt();
        if (ls.length) n.replaceChildren(el('span', { textContent: (ls.length > 1 ? 'Слова в промпте есть, а лоры выключены:' : 'Слово в промпте есть, а лора выключена:') }), ...ls.slice(0, 4).map((l) => el('button', { type: 'button', className: 'btn', textContent: 'Включить ' + l.name, on: { click: () => { if (!l.weight) l.weight = 1; if (l.on) { save(); put('loras'); lost(); } else enlist(l); } } })));
    }
    function addLora(m, v) {
        U.loras.push({ model: m.id, version: v.id, name: m.name, vname: v.name, img: v.img, words: v.words, paid: v.paid, weight: 1, on: true, used: [] });
        unfold(m.id); save(); put('loras'); want(U.loras.at(-1));
    }
    function dropLora(l) { turn(l, false); U.loras = U.loras.filter((x) => x !== l); save(); put('loras'); }
    const pic = (img, cls) => (img ? el('img', { className: cls + (img.adult ? ' adult' : ''), src: img.url, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }) : el('span', { className: cls }));
    // лицо лоры: своё превью, если есть, иначе картинка с civitai
    function face(model, img, cls) {
        const n = el('img', { className: cls, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' });
        const theirs = () => { n.classList.remove('mine'); n.classList.toggle('adult', !!(img && img.adult)); if (img) n.src = img.url; else n.removeAttribute('src'); };
        n.dataset.face = model;
        n.fill = async () => { const f = await Keep.face(model); if (f) { n.classList.add('mine'); n.classList.toggle('adult', f.adult); n.src = f.url; } else theirs(); };
        n.addEventListener('error', () => { if (n.classList.contains('mine')) theirs(); });
        if (Keep.state() === 'open') n.fill(); else theirs();
        return n;
    }
    Keep.onchange(() => { for (const n of document.querySelectorAll('[data-face]')) n.fill(); if (S) show(); });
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
                e.preventDefault(); const h = hop(box, d); if (!h) return;
                h.go(); order(box); const n = [...lst.children].find((x) => x.lora === l);
                if (n && !n.hidden) { n.querySelector('.grip').focus(); n.scrollIntoView({ block: 'nearest' }); }
            } } });
        const box = el('div', { className: 'lora' + (l.on ? '' : ' off') },
            el('div', { className: 'lt' }, grip, el('input', { type: 'checkbox', checked: l.on, ariaLabel: 'Включить ' + l.name, on: { change: (e) => { turn(l, e.target.checked); arrange(); } } }),
                el('button', { type: 'button', className: 'lname', title: 'Описание и триггер-слова', on: { click: () => about(l) } }, face(l.model, l.img, 'th'), el('span', {}, el('span', { className: 'lnm', textContent: l.name }), el('small', { textContent: [l.vname, l.paid].filter(Boolean).join(' · ') }))),
                mark, icon('x', 'Убрать из списка', () => dropLora(l), 'mini')),
            el('div', { className: 'lw' }, a, c, b), wordsOf(l).length > 0 && el('div', { className: 'pills' }, wordsOf(l).map((w) => wordBtn(w, l))));
        box.lora = l;
        return box;
    }
    const SPANS = [[2, 0.05], [5, 0.1], [15, 0.5], [30, 1], [100, 5]];             // ход ползунка и шаг; выбор помним за моделью
    const spans = mem.get('spans', {}), spanOf = (l) => spans[l.model] || (/slider/i.test(l.name) ? 5 : 2);
    // ───── группы лор: только порядок на экране, на рисование не влияют ─────
    // Заголовки и лоры лежат в одном плоском списке: группа лоры = ближайший заголовок над ней.
    const HUES = { yellow: 'Жёлтый', orange: 'Оранжевый', red: 'Красный', pink: 'Розовый', lilac: 'Сиреневый', blue: 'Синий', aqua: 'Бирюзовый', green: 'Зелёный', sand: 'Песочный' };
    let groups = mem.get('groups', null), lst = null, hideOff = mem.get('hideoff', false) === true;
    if (!Array.isArray(groups)) groups = [['g1', 'Персонажи', 'yellow'], ['g2', 'Цвет', 'orange'], ['g3', 'Комплексные', 'aqua'], ['g4', 'Одежда', 'blue'], ['g5', 'Эмоции', 'pink']].map(([id, name, hue]) => ({ id, name, hue, shut: false, muted: [] }));
    if (!groups.some((g) => g.id === '')) groups.push({ id: '', name: 'Без группы', hue: '', shut: false, muted: [] });     // всегда последняя
    const place = mem.get('place', {}), peek = new Set();                          // модель → группа (помним и после удаления из списка); где подсмотрели выключенные
    const keepGroups = () => { mem.set('groups', groups); mem.set('place', place); capture(); };
    const groupOf = (model) => groups.find((g) => g.id === place[model]) || groups.at(-1);
    const membersOf = (g) => U.loras.filter((l) => groupOf(l.model) === g);
    const assign = (model, id) => { if (id) place[model] = id; else delete place[model]; keepGroups(); };
    const unfold = (model) => { const g = groupOf(model); if (g.shut) { g.shut = false; keepGroups(); } };
    function newGroup() {
        const used = groups.map((g) => g.hue), g = { id: 'g' + Date.now().toString(36), name: 'Новая группа', hue: Object.keys(HUES).find((h) => !used.includes(h)) || 'sand', shut: false, muted: [] };
        groups.splice(-1, 0, g); keepGroups(); put('loras');
        return g;
    }
    const wasOn = (g, l) => g.muted.includes(l.version) || g.muted.includes(l.model);   // раньше помнили по карточке
    function mute(g) {                                                             // как Mute на дорожке: выключить все, потом вернуть те же
        const all = membersOf(g), on = all.filter((l) => l.on);
        if (on.length) { g.muted = on.map((l) => l.version); for (const l of on) turn(l, false); } else { const back = all.filter((l) => wasOn(g, l)); g.muted = []; for (const l of back) turn(l, true); }
        keepGroups(); arrange();
    }
    function groupHead(g) {
        const dot = g.id ? el('button', { type: 'button', className: 'gdot', title: 'Цвет, название и состав группы', ariaLabel: 'Настроить группу ' + g.name, on: { click: () => groupBox(g) } }, el('i')) : el('span', { className: 'gdot' }, el('i'));
        const n = el('div', { className: 'lgh' }, dot,
            el('button', { type: 'button', className: 'gfold', title: 'Свернуть или развернуть', on: { click: () => { g.shut = !g.shut; keepGroups(); arrange(); } } }, el('b', { textContent: g.name }), el('span', { className: 'gn' }), el('span', { className: 'chev', innerHTML: svg('chev') })),
            icon('power', '', () => mute(g), 'mini gpow'));
        n.grp = g; return n;
    }
    function groupMore(g) { const n = el('button', { type: 'button', className: 'gmore', on: { click: () => { if (!peek.delete(g.id)) peek.add(g.id); arrange(); } } }); n.more = g; return n; }
    function arrange() {                                                           // что видно, счётчики и цвета
        if (!lst) return;
        const lone = groups.length === 1; let g = groups[0], on = 0, all = 0;
        for (const n of lst.children) {
            if (n.grp) {
                g = n.grp; const m = membersOf(g), p = n.querySelector('.gpow'), f = n.querySelector('.gfold'); all = m.length; on = m.filter((l) => l.on).length;
                n.className = `lgh g-${g.hue || 'none'}` + (g.shut ? ' shut' : '') + (on ? ' live' : '');
                n.hidden = lone || (!all && (hideOff || !g.id));
                n.querySelector('.gn').textContent = all ? `${on} из ${all}` : 'пусто'; f.ariaExpanded = !g.shut;
                p.disabled = !on && !m.some((l) => wasOn(g, l)); p.style.visibility = all ? '' : 'hidden';
                p.title = p.ariaLabel = on ? `Выключить всю группу «${g.name}»` : p.disabled ? 'Включи лоры галочками' : `Вернуть, что было включено в «${g.name}»`;
            } else if (n.lora) {
                n.className = `lora g-${lone ? 'none' : g.hue || 'none'}` + (n.lora.on ? '' : ' off'); n.querySelector('.lt > input').checked = n.lora.on;
                n.hidden = (g.shut && !lone) || (hideOff && !n.lora.on && !peek.has(g.id));
            } else {
                const off = all - on, seen = peek.has(g.id);
                n.className = `gmore g-${g.hue || 'none'}`; n.hidden = !hideOff || !off || (g.shut && !lone);
                n.textContent = seen ? 'спрятать выключенные' : off % 10 === 1 && off % 100 !== 11 ? `ещё ${off} выключена` : `ещё ${off} выключены`;
            }
        }
    }
    function groupBox(g) {                                                         // название, цвет, место, состав
        const again = () => { keepGroups(); put('loras'); };
        const name = el('input', { type: 'text', value: g.name, maxLength: 40, ariaLabel: 'Название группы', on: { change: () => { g.name = name.value.trim() || g.name; name.value = g.name; again(); }, keydown: (e) => { if (e.key === 'Enter') { name.blur(); d.close(); } } } });
        const hues = el('div', { className: 'hues' }), drawHues = () => hues.replaceChildren(...Object.entries(HUES).map(([h, t]) => el('button', { type: 'button', className: `hue g-${h}` + (g.hue === h ? ' on' : ''), title: t, ariaLabel: t, ariaPressed: g.hue === h, on: { click: () => { g.hue = h; again(); drawHues(); } } }, el('i'))));
        const up = icon('up', 'Выше', () => shift(-1)), down = icon('chev', 'Ниже', () => shift(1));
        const ends = () => { const i = groups.indexOf(g); up.disabled = i === 0; down.disabled = i >= groups.length - 2; };
        const shift = (k) => { const i = groups.indexOf(g); groups.splice(i, 1); groups.splice(i + k, 0, g); again(); ends(); };
        let sure = false;
        const del = el('button', { type: 'button', className: 'btn', textContent: 'Удалить группу', on: { click: () => {
            if (!sure) { sure = true; del.textContent = 'Точно? Лоры останутся'; setTimeout(() => { sure = false; del.textContent = 'Удалить группу'; }, 4000); return; }
            groups = groups.filter((x) => x !== g); for (const k in place) if (place[k] === g.id) delete place[k];
            again(); d.close();
        } } });
        const list = [...new Map(U.loras.map((l) => [l.model, l])).values()].map((l) => { const was = groupOf(l.model); return el('label', { className: 'check gl' }, el('input', { type: 'checkbox', checked: was === g, on: { change: (e) => { assign(l.model, e.target.checked ? g.id : was === g ? '' : was.id); put('loras'); } } }), face(l.model, l.img, 'th'), el('span', {}, l.name, was !== g && was.id && el('small', { textContent: 'сейчас: ' + was.name }))); });
        const d = dialog('Группа лор', 'about', el('div', { className: 'dbody' }, field('Название', name), el('h3', { textContent: 'Цвет' }), hues,
            list.length > 0 && el('h3', { textContent: 'Какие лоры здесь' }), ...list, el('div', { className: 'bar2 gend' }, up, down, el('span', { className: 'sp' }), del)));
        drawHues(); ends();
        if (g.name === 'Новая группа') { name.focus(); name.select(); }
    }
    function groupPick(l) {                                                        // выбор группы в описании лоры
        const s = el('select', { on: { change: () => {
            if (s.value === '+') { const g = newGroup(); assign(l.model, g.id); put('loras'); fill(); groupBox(g); return; }
            assign(l.model, s.value); put('loras');
        } } });
        const fill = () => { s.replaceChildren(...groups.map((g) => el('option', { value: g.id, textContent: g.name })), el('option', { value: '+', textContent: '+ Новая группа' })); s.value = groupOf(l.model).id; };
        fill(); s.addEventListener('focus', fill);
        return field('Группа', s);
    }
    function hop(box, dir) {                                                       // видимый сосед и перенос его (со всем спрятанным между) на другую сторону
        const next = (n) => (dir > 0 ? n.nextElementSibling : n.previousElementSibling), list = []; let o = next(box);
        for (; o && (o.hidden || o.more); o = next(o)) list.push(o);
        if (!o) return null;
        list.push(o);
        if (dir < 0 && o.grp) {
            let p = next(o); while (p && !(p.grp && !p.hidden)) p = next(p);
            if (!p) return null;                                                   // выше первой группы некуда
            for (p = next(o); p && p.more && next(p).grp && next(p).hidden; p = next(next(p))) list.push(p, next(p));     // пустые спрятанные группы (заголовок + «ещё») пропускаем
        }
        return { o, go() { if (dir > 0) box.before(...list); else box.after(...list.reverse()); } };
    }
    const under = (box) => { let n = box.previousElementSibling; while (n && !n.grp) n = n.previousElementSibling; return n ? n.grp : groups.at(-1); };
    function order(box) {                                                          // порядок и группы со страницы
        const was = groupOf(box.lora.model), now = under(box);
        U.loras = [...lst.children].map((x) => x.lora).filter(Boolean); save();
        if (was === now) { arrange(); return; }
        assign(box.lora.model, now.id); put('loras');
    }
    function drag(e, box) {                                                        // двигаем соседей, а не саму строку: иначе палец «теряет» её
        if (e.button) return;
        const g = e.currentTarget, pane = $('right'); let y = e.clientY;
        g.setPointerCapture(e.pointerId); box.classList.add('drag');
        const mid = (n) => { const r = n.getBoundingClientRect(); return r.top + r.height / 2; };
        const step = () => {
            for (let h; (h = hop(box, 1)) && y > mid(h.o);) h.go();
            for (let h; (h = hop(box, -1)) && y < mid(h.o);) h.go();
            box.className = `lora drag g-${under(box).hue || 'none'}` + (box.lora.on ? '' : ' off');     // цвет группы, куда попадёт
        };
        const move = (x) => { y = x.clientY; step(); };
        const timer = setInterval(() => {                                          // у края список едет сам
            const flat = getComputedStyle(pane).overflowY === 'visible', r = flat ? { top: 90, bottom: innerHeight - 70 } : pane.getBoundingClientRect(), d = y < r.top + 36 ? -9 : y > r.bottom - 36 ? 9 : 0;
            const b = box.getBoundingClientRect();
            if (d && (d < 0 ? hop(box, -1) || b.top < r.top : hop(box, 1) || b.bottom > r.bottom)) { (flat ? document.scrollingElement : pane).scrollTop += d; step(); }
        }, 16);
        const end = () => { clearInterval(timer); box.classList.remove('drag'); for (const n of ['pointerup', 'pointercancel']) g.removeEventListener(n, end); g.removeEventListener('pointermove', move); order(box); };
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
    const shelf = { cols: [], items: new Map(), at: 0, hf: null };                // папки civitai и HF, пока открыта страница
    // лоры из своего репо на Hugging Face: номера у них от 2^52, у civitai меньше
    const fromHF = (l) => (l.model || l.id) >= 2 ** 52, hfClear = () => { for (const c of shelf.hf || []) shelf.items.delete(c.id); shelf.hf = null; };
    async function hfLoad(fresh) {
        if (!U.hf) { hfClear(); return null; }
        if (shelf.hf && !fresh) return null;
        const repo = U.hf, r = await col(`hf?repo=${encodeURIComponent(repo)}${fresh ? '&fresh=true' : ''}`);
        if (repo !== U.hf) return null;
        hfClear(); shelf.hf = r.folders.map((f) => ({ id: f.id, name: f.name, hf: true })); for (const f of r.folders) shelf.items.set(f.id, f.items);
        return r;
    }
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

    const chosen = new Map();                                                      // карточка → версия, выбранная в окне лор
    function picker(kind = 'lora') {
        const big = kind === 'ckpt', DIR = big ? 'cdir' : 'dir', NO = big ? 'cnodirs' : 'nodirs';
        let cur = mem.get(DIR, 0), find = '', edit = false, hidden = new Set(mem.get(NO, [])), live = true;
        const chips = el('div', { className: 'pills dirs' }), grid = el('div', { className: 'lgrid' }), msg = el('div', { className: 'hint', role: 'status' });
        const held = big && shelfBox();
        const inp = el('input', { type: 'search', placeholder: 'Поиск по названию и словам', ariaLabel: big ? 'Поиск чекпоинта' : 'Поиск лоры', on: { input: () => { find = inp.value.trim().toLowerCase(); fill(); } } });
        const re = icon('reload', 'Перечитать папки', () => load(true)), eye = icon('eye', 'Показать или спрятать папки', () => { edit = !edit; eye.classList.toggle('on', edit); tabs(); });
        const bl = el('button', { type: 'button', className: 'pill', textContent: 'Размыть 18+', on: { click: () => { blur(!blurred()); bl.classList.toggle('on', blurred()); } } });
        bl.classList.toggle('on', blurred());
        const d = dialog(big ? 'Мои чекпоинты' : 'Мои лоры', 'pick', el('div', { className: 'bar2' }, inp, re, eye, bl), held && held.box, chips, msg, grid);
        const marks = new Map();
        let count = disk.local.length;
        inPicker = { marks: () => { marks.forEach((f) => f()); if (held) { held.draw(); if (count !== disk.local.length) { count = disk.local.length; held.read(); } } }, say: (t) => { msg.textContent = t; } };
        d.addEventListener('close', () => { live = false; inPicker = null; delete cards.disk; });
        const good = (m) => m.kind === kind && (m.hf || m.versions.some((v) => krea(v) && v.files.length));
        const list = (id) => (shelf.items.get(id) || []).filter(good);
        const dirs = () => [...(shelf.hf || []), ...shelf.cols].filter((c) => list(c.id).length);
        const tabs = () => {
            const shown = dirs().filter((c) => edit || !hidden.has(c.id));
            if (cur && !shown.some((c) => c.id === cur) && shelf.done) cur = 0;
            const one = (id, name, n) => el('button', { type: 'button', className: 'pill' + (edit && id ? (hidden.has(id) ? ' gone' : ' on') : !edit && id === cur ? ' on' : ''), title: edit ? 'Нажми, чтобы спрятать или вернуть' : '', on: { click: () => {
                if (edit && id) { if (!hidden.delete(id)) hidden.add(id); mem.set(NO, [...hidden]); tabs(); fill(); } else { cur = id; mem.set(DIR, id); tabs(); fill(); grid.scrollTop = 0; }
            } } }, name, el('small', { textContent: (String(id).startsWith('hf:') ? ' HF ' : ' ') + n }));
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
            if (m.hf && alien(m.versions[0])) {                                    // под другую модель: видно, но в список не встанет
                const v = m.versions[0], say = () => { msg.textContent = `«${m.name}» под ${v.base}, с Krea 2 она не заработает`; };
                return el('div', { className: 'tile alien' }, el('button', { type: 'button', className: 'tpick', title: 'Не под Krea 2', on: { click: say } }, pic(v.img, 'big'), el('span', { className: 'tn', textContent: m.name }), el('span', { className: 'tst', textContent: 'под ' + v.base })));
            }
            const vs = m.versions.filter((x) => (m.hf || krea(x)) && x.files.length), at = (id) => vs.find((x) => x.id === id), mine = () => U.loras.filter((l) => l.model === m.id);
            let v = at(chosen.get(m.id)) || at((mine()[0] || {}).version) || at(m.best) || vs[0], img = face(m.id, v.img, 'big');
            const now = () => U.loras.find((l) => l.version === v.id);
            const st = el('span', { className: 'tst' }), b = el('button', { type: 'button', className: 'tpick', on: { click: () => { const l = now(); chosen.set(m.id, v.id); if (l) dropLora(l); else addLora(m, v); f(); } } }, img, el('span', { className: 'tn', textContent: m.name }), st);
            const sel = vs.length > 1 && el('select', { className: 'tver', ariaLabel: 'Версия: ' + m.name, on: { change: () => { v = at(Number(sel.value)); chosen.set(m.id, v.id); const n = face(m.id, v.img, 'big'); img.replaceWith(n); img = n; f(); } } }, vs.map((x) => el('option', { value: x.id })));
            const f = () => {
                const l = now(), j = jobOf(v.id), more = mine().length - (l ? 1 : 0);
                b.classList.toggle('on', !!l); b.ariaPressed = !!l; b.title = (l ? 'Убрать из списка' : 'Добавить в список') + (sel ? ': ' + v.name : '');
                st.textContent = [l && 'в списке', more > 0 && (l ? 'и ещё ' + more : 'в списке другая'), fileOf(v.id) ? 'скачана' : j && !j.end ? (j.total ? Math.round(100 * j.done / j.total) + '%' : 'ждёт') : j && j.error ? 'не скачалась' : size(v.files[0].mb), v.paid, m.hf && !v.base && 'модель не узнал'].filter(Boolean).join(' · ');
                if (sel) { vs.forEach((x, i) => { const t = (U.loras.some((q) => q.version === x.id) ? '✓ ' : '') + x.name + ' · ' + x.base; if (sel.options[i].textContent !== t) sel.options[i].textContent = t; }); sel.value = v.id; }
            };
            marks.set(m.id, f); f();
            return el('div', { className: 'tile' + (sel ? ' many' : '') }, b, sel, icon('info', 'Описание: ' + m.name, () => about(now() || { model: m.id, version: v.id, name: m.name, vname: v.name, words: v.words, img: v.img }, m), 'ti'));
        };
        const fill = () => {
            const src = cur ? list(cur) : dirs().filter((c) => !hidden.has(c.id)).flatMap((c) => list(c.id));
            const uniq = [...new Map(src.map((m) => [m.id, m])).values()].filter((m) => !find || m.name.toLowerCase().includes(find) || m.versions.some((v) => v.name.toLowerCase().includes(find) || v.words.some((w) => w.toLowerCase().includes(find))));
            uniq.sort((a, b) => (a.hf && alien(a.versions[0]) ? 1 : 0) - (b.hf && alien(b.versions[0]) ? 1 : 0));
            marks.clear(); grid.replaceChildren(...uniq.map(tile));
            if (shelf.done) msg.textContent = uniq.length ? '' : find ? 'Ничего не нашлось' : (big ? 'Чекпоинтов' : 'Лор') + ' под Krea 2 в папках нет';
        };
        async function load(fresh) {
            re.disabled = true; shelf.done = false; let bad = '';
            const hug = big ? null : hfLoad(fresh).then((r) => { if (r && live) { tabs(); if (!cur || String(cur).startsWith('hf:')) fill(); } }, (e) => { bad = e.message; });      // civitai и HF друг друга не ждут
            try {
                if (fresh || !shelf.cols.length) shelf.cols = (await col('collections')).filter((c) => c.type === 'Model');
                const q = [...shelf.cols].sort((a, b) => (b.id === cur) - (a.id === cur)); let n = 0;
                const go = async () => { for (let c; live && (c = q.shift());) { if (fresh || !shelf.items.has(c.id)) shelf.items.set(c.id, await col(`items?id=${c.id}${fresh ? '&fresh=true' : ''}`)); n++; msg.textContent = `Читаю папки с civitai: ${n} из ${shelf.cols.length}`; tabs(); if (!cur || c.id === cur) fill(); } };
                await Promise.all([go(), go()]);
                await hug; shelf.done = true; msg.textContent = '';
                if (live) { tabs(); fill(); }
                if (bad) msg.textContent = 'Папки с Hugging Face: ' + bad;
            } catch (e) { await hug; msg.textContent = [e.message, bad && 'Hugging Face: ' + bad].filter(Boolean).join('. '); }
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
        const keep = () => { const w = inp.value.trim().replace(/^[\s,]+|[\s,]+$/g, ''); if (!w) { inp.focus(); return; } own[l.model] = [...new Set([...(own[l.model] || []), w])]; mem.set('words', own); capture(); inp.value = ''; draw(); if (U.loras.includes(l)) put('loras'); };
        const draw = () => {
            const mine = new Set(own[l.model] || []);
            chips.replaceChildren(...wordsOf(l).map((w) => (mine.has(w) ? el('span', { className: 'ownw' }, wordBtn(w, l), icon('x', 'Забыть слово «' + w + '»', () => { own[l.model] = own[l.model].filter((x) => x !== w); mem.set('words', own); capture(); draw(); if (U.loras.includes(l)) put('loras'); }, 'mini')) : wordBtn(w, l))));
            if (!chips.children.length) chips.append(el('span', { className: 'hint', textContent: 'Автор слов не указал. Поищи в описании ниже.' }));
        };
        const sel = () => { const s = getSelection(), t = String(s).trim(); if (t && t.length < 300 && s.anchorNode && text.contains(s.anchorNode) && !text.querySelector('.rub.on')) inp.value = t.replace(/\s+/g, ' '); };
        document.addEventListener('selectionchange', sel);
        const d = dialog(l.name, 'about', el('div', { className: 'dbody' }, ver, groupPick(l), faceBox(l), el('h3', { textContent: 'Триггер-слова' }), el('div', { className: 'hint', textContent: 'Нажми, и слово встанет в промпт. Нажми ещё раз, и уйдёт.' }), chips,
            el('div', { className: 'bar2' }, inp, el('button', { type: 'button', className: 'btn', textContent: 'Запомнить', on: { click: keep } })), shots, el('h3', { textContent: 'Описание' }), text,
            el('a', fromHF(l) ? { className: 'btn', href: 'https://huggingface.co/' + (U.hf || ''), target: '_blank', rel: 'noopener noreferrer', textContent: 'Открыть репо на Hugging Face' }
                : { className: 'btn', href: `https://civitai.red/models/${Number(l.model)}?modelVersionId=${Number(l.version)}`, target: '_blank', rel: 'noopener noreferrer', textContent: 'Открыть на civitai' })));
        d.addEventListener('close', () => document.removeEventListener('selectionchange', sel));
        draw();
        m = m || [...shelf.items.values()].flat().find((x) => x.id === l.model);
        const vs = m ? m.versions.filter((v) => krea(v) && v.files.length) : [];
        if (vs.length > 1 && U.loras.includes(l)) {
            const s = el('select', { on: { change: () => { const v = vs.find((x) => x.id === Number(s.value)); Object.assign(l, { version: v.id, vname: v.name, words: v.words, img: v.img, paid: v.paid }); save(); put('loras'); draw(); want(l); } } }, vs.map((v) => el('option', { value: v.id, textContent: `${v.name} · ${v.base}` + (v.id !== l.version && U.loras.some((x) => x.version === v.id) ? ' · уже в списке' : ''), disabled: v.id !== l.version && U.loras.some((x) => x.version === v.id) })));
            s.value = l.version; ver.append(field('Версия', s));
        } else if (vs.length > 1) ver.append(el('div', { className: 'hint', textContent: `Версия: ${(vs.find((v) => v.id === l.version) || {}).name || '?'}. Всего их ${vs.length}, выбрать можно в окне «Мои лоры» под картинкой.` }));
        story(l.model, l.version, text, shots);
    }
    // ───── свои превью лоры: три картинки и промпт, всё зашифровано (keep.js) ─────
    const TEMPLATE = 'portrait, looking at the viewer, simple background, soft natural light, highly detailed';
    const drafts = new Map();                                                      // модель → { run, keys, off }: нарисованное, но ещё не сохранённое
    const draftOf = (id) => { if (!drafts.has(id)) drafts.set(id, { run: '', keys: [], off: new Set() }); return drafts.get(id); };
    function faceBox(l) {
        const box = el('div', { className: 'faces' }), D = draftOf(l.model), t = el('textarea', { rows: 2, ariaLabel: 'Промпт для превью' });
        let set = null, bad = '', busy = '', sure = -1, sureT = 0, seen = '';
        const nice = () => { const w = wordsOf(l).filter(hasWord), one = (w.length ? w : wordsOf(l).slice(0, 1)).map((x) => x.replace(/[,\s]+$/, '')); return (base) => [...one.filter((x) => !base.includes(x)), base].join(', '); };
        const job = () => flow().find((r) => r.id === D.run), shotKeys = () => [...new Set([...D.keys, ...((job() || {}).images || []).map((x) => x.key)])].filter((k) => pics().some((x) => x.key === k));
        const act = async (label, fn) => { busy = label; bad = ''; draw(); try { await fn(); } catch (e) { bad = e.message; } busy = ''; draw(); };
        const store = (next) => act('Шифрую и сохраняю…', async () => { await Keep.write(l.model, next); set = next; });
        const button = (text, fn, cls = '') => el('button', { type: 'button', className: 'btn ' + cls, textContent: text, disabled: !!busy, on: { click: fn } });
        const shot = (src, tag, title, fn, x, cls = '') => el('div', { className: 'fs ' + cls }, el('button', { type: 'button', className: 'fp', title, ariaLabel: title, on: { click: fn } }, el('img', { src, alt: '', className: set && set.adult ? 'adult' : '' })), tag && el('span', { className: 'ftag', textContent: tag }), x);
        const mates = () => U.loras.filter((x) => x.on && x.version !== l.version);
        const crew = () => {                                                       // порядок как в списке; самой лоры в списке может и не быть
            const me = { model: l.model, version: l.version, name: l.name, weight: l.weight || 1, on: true }, all = U.loras.filter((x) => x.on || x.version === l.version).map((x) => (x.version === l.version ? me : { ...x }));
            return all.includes(me) ? all : [me, ...all];
        };
        const mateWords = () => [...new Set(mates().flatMap((x) => { const w = wordsOf(x), used = w.filter(hasWord); return used.length ? used : w.slice(0, 1); }))].filter((w) => !t.value.includes(w.replace(/[,\s]+$/, '')));
        const helpers = () => {                                                    // кто ещё рисует, и их слова одним нажатием
            const who = mates(), words = mateWords(); if (!who.length) return [];
            return [el('div', { className: 'hint', textContent: 'Вместе с ней рисуют включённые: ' + who.map((x) => x.name + ' ' + String(x.weight).replace('.', ',')).join(' · ') + (words.length ? '. Их слова, нажми, чтобы добавить в промпт:' : '') }),
                words.length ? el('div', { className: 'pills' }, words.map((w) => el('button', { type: 'button', className: 'pill', textContent: w, on: { click: () => { t.value = [t.value.trim().replace(/[,\s]+$/, ''), w.replace(/[,\s]+$/, '')].filter(Boolean).join(', '); draw(); } } }))) : ''];
        };
        async function paint() {                                                   // три варианта: эта лора (даже выключенная) и все с галочкой
            const text = t.value.trim();
            if (!text) { t.focus(); return; }
            await act('Ставлю в очередь…', async () => {
                const W = dice(text, 3);
                const r = await call('generate', { ...U, ...(W && { prompts: W.prompts, picks: W.picks }), prompt: text, negative: '', count: 3, seed: -1, width: 896, height: 1120, hr: { ...U.hr, on: false }, extra: { ...U.extra, on: false },
                    loras: crew() });
                if (W) moveOn(W.pos);
                D.run = r.id; D.keys = []; D.off.clear(); D.prompt = text;
                if (crew().some((x) => !fileOf(x.version))) setTimeout(pull, 700);
                halted = false; live.push({ ...r, seen: -1 }); if (live.length === 1) { open = null; begin(); } buttons(); show();
            });
        }
        const keep = () => act('Шифрую и сохраняю…', async () => {
            const parts = [];
            for (const k of shotKeys().filter((k) => !D.off.has(k)).slice(0, 3)) { const r = await fetch('api/image/' + k); if (!r.ok) throw new Error('картинка уже стёрлась на поде'); parts.push(await Keep.shrink(await r.blob(), 1024, 0.85)); }
            const next = { prompt: t.value.trim(), adult: !!(set && set.adult), parts: [...parts, ...(set ? set.parts : [])].slice(0, 3) };
            await Keep.write(l.model, next); set = next; D.run = ''; D.keys = []; D.off.clear();
        });
        function draw() {
            const st = Keep.state(), body = [];
            if (st === 'off') body.push(el('div', { className: 'hint', textContent: 'Свои превью недоступны: ' + (Keep.why() || 'хранилище не отвечает') }));
            else if (st !== 'open') body.push(el('div', { className: 'hint', textContent: 'Нарисуй лоре своё лицо вместо картинки с civitai. Хранится зашифрованным, поэтому сначала пароль.' }), button(st === 'new' ? 'Придумать пароль' : 'Ввести пароль', settings));
            else {
                const old = set ? set.parts : [], keys = shotKeys(), j = job(), run = j && live.includes(j);
                if (old.length) body.push(el('div', { className: 'fshots' }, old.map((p, i) => shot(urlOf(p), i ? '' : 'главная', 'Открыть на весь экран', () => photos(old.map(urlOf), i, l.name),
                    [i > 0 && icon('star', 'Сделать главной: её видно в списке', () => { if (!busy) store({ ...set, parts: [p, ...old.filter((x) => x !== p)] }); }, 'mini fstar'), icon('x', sure === i ? 'Нажми ещё раз, чтобы удалить' : 'Удалить это превью', () => { clearTimeout(sureT); if (busy) return; if (sure !== i) { sure = i; sureT = setTimeout(() => { sure = -1; draw(); }, 4000); draw(); return; } sure = -1; store({ ...set, parts: old.filter((x) => x !== p) }); }, 'mini fx' + (sure === i ? ' sure' : ''))], i ? '' : 'main'))),
                    el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: !!set.adult, disabled: !!busy, on: { change: (e) => store({ ...set, adult: e.target.checked }) } }), 'Это 18+: размывать, когда включено размытие'));
                if (keys.length || run) {
                    const on = keys.filter((k) => !D.off.has(k));
                    body.push(el('div', { className: 'hint', textContent: run ? `Рисую: готово ${keys.length} из ${j.count}` : 'Лишние сними нажатием. Первая из выбранных станет главной.' }),
                        el('div', { className: 'fshots' }, keys.map((k) => shot('api/thumb/' + k, on[0] === k ? 'главная' : '', D.off.has(k) ? 'Взять' : 'Не брать', () => { if (!D.off.delete(k)) D.off.add(k); draw(); }, null, D.off.has(k) ? 'off' : 'main'))),
                        !run && el('div', { className: 'bar2' }, button(on.length > 1 ? `Сохранить ${Math.min(on.length, 3)}` : 'Сохранить', keep, on.length ? 'go1' : 'hid'), button('Выбросить', () => { D.run = ''; D.keys = []; D.off.clear(); draw(); })));
                }
                body.push(field('Промпт для превью', t), ...helpers(), el('div', { className: 'bar2' }, button(run ? 'Рисуется…' : keys.length || old.length ? 'Нарисовать ещё 3' : 'Нарисовать 3 варианта', () => { if (!run) paint(); }),
                    button('Рисовать с ним', () => { const p = t.value.trim(); if (!p) { t.focus(); return; } areaNow = $('prompt'); enlist(l); write(p); document.querySelectorAll('dialog[open]').forEach((x) => x.close()); }),
                    button('Запомнить промпт для всех', () => act('Сохраняю…', async () => { let b = t.value.trim(); for (const w of wordsOf(l).map((x) => x.replace(/[,\s]+$/, ''))) if (b.startsWith(w)) b = b.slice(w.length).replace(/^[\s,]+/, ''); await Keep.template(b); tpl = b || TEMPLATE; }))),
                    el('div', { className: 'hint', textContent: 'Превью рисует выбранной моделью: эта лора, даже если она выключена, и все, что включены галочкой. «Рисовать с ним» поставит этот промпт в главное окошко и включит лору. Подойдёт и любая готовая картинка: открой её крупно и нажми значок с портретом.' }));
            }
            if (busy) body.push(el('div', { className: 'hint', textContent: busy }));
            if (bad) body.push(el('div', { className: 'error', role: 'alert', textContent: 'Не получилось: ' + bad }));
            const had = document.activeElement === t;
            cards.face = card('face', 'Моё превью', [], ...body); SUM.face = () => (set && set.parts.length ? pictures(set.parts.length) : 'нет'); cards.face.querySelector('.sub').textContent = SUM.face();
            box.replaceChildren(cards.face); if (had) t.focus();
        }
        const urls = new Map(), urlOf = (p) => { if (!urls.has(p)) urls.set(p, Keep.url(p)); return urls.get(p); };
        let tpl = '', was = '';
        const read = async () => {
            await Keep.ready; was = Keep.state();
            if (was === 'open') { try { set = await Keep.read(l.model); tpl = tpl || await Keep.template() || TEMPLATE; } catch (e) { bad = e.message; } if (!t.value) t.value = D.prompt || (set && set.prompt) || nice()(tpl || TEMPLATE); }
            draw();
        };
        const tick = setInterval(() => {                                           // окно живёт само: следит за рисованием и за паролем
            if (!box.isConnected) { clearInterval(tick); for (const u of urls.values()) URL.revokeObjectURL(u); if (cards.face && box.contains(cards.face)) delete cards.face; return; }
            if (Keep.state() !== was) { read(); return; }
            const j = job(), now = shotKeys().length + '/' + (j && live.includes(j)); if (now !== seen) { seen = now; if (!busy) draw(); }
        }, 400);
        SUM.face = SUM.face || (() => ''); draw(); read();
        return box;
    }
    function toFace(s) {                                                           // картинка на экране → превью её лоры
        const list = (s.loras || []).filter((x) => x.model), go = (x) => {
            const D = draftOf(x.model); D.keys = [...new Set([s.key, ...D.keys])]; D.off.delete(s.key);
            about(U.loras.find((l) => l.version === x.version) || { model: x.model, version: x.version, name: x.name, words: [], weight: x.weight });
        };
        setFold('face', false);
        if (list.length === 1) { go(list[0]); return; }
        const d = dialog('Чьё это превью?', 'about', el('div', { className: 'dbody' }, list.map((x) => el('button', { type: 'button', className: 'btn', textContent: x.name, on: { click: () => { d.close(); go(x); } } }))));
    }
    function vault() {                                                             // раздел настроек «Свои превью»
        const box = el('div', { className: 'vault' }), hint = (x) => el('div', { className: 'hint', textContent: x });
        const word = (label, auto) => el('input', { type: 'password', autocomplete: auto, ariaLabel: label, placeholder: label, required: true });
        const draw = async (bad = '') => {
            await Keep.ready;
            const st = Keep.state(), fresh1 = st === 'new', err = el('div', { className: 'error', role: 'alert', textContent: bad, hidden: !bad });
            if (st === 'off') { box.replaceChildren(hint('Недоступно: ' + (Keep.why() || 'хранилище не отвечает')), el('button', { type: 'button', className: 'btn', textContent: 'Попробовать снова', on: { click: async () => { try { await Keep.retry(); draw(); } catch (e) { draw(e.message); } } } }), err); return; }
            if (st === 'open') { box.replaceChildren(hint('Пароль введён, превью видны. На VPS лежат только зашифрованные файлы.'), el('button', { type: 'button', className: 'btn', textContent: 'Забыть пароль в этом браузере', on: { click: async () => { await Keep.forget(); draw(); } } })); return; }
            const a = word(fresh1 ? 'Новый пароль, от 10 знаков' : 'Пароль', fresh1 ? 'new-password' : 'current-password'), b = fresh1 && word('Ещё раз', 'new-password');
            const see = el('label', { className: 'check' }, el('input', { type: 'checkbox', on: { change: (e) => { for (const n of [a, b]) if (n) n.type = e.target.checked ? 'text' : 'password'; } } }), 'Показать');
            const ok = el('button', { type: 'submit', className: 'btn', textContent: fresh1 ? 'Задать пароль' : 'Открыть' });
            const f = el('form', { on: { submit: async (e) => {
                e.preventDefault(); err.hidden = true;
                const no = fresh1 && a.value.length < 10 ? 'Коротковато: нужно от 10 знаков' : b && a.value !== b.value ? 'Пароли не совпали' : '';
                if (no) { err.textContent = no; err.hidden = false; return; }
                ok.disabled = true; ok.textContent = 'Секунду…';
                try { await Keep.open(a.value); draw(); } catch (x) { if (x.code === 409) await Keep.retry().catch(() => {}); draw(x.message[0].toUpperCase() + x.message.slice(1)); }
            } } }, el('input', { type: 'text', autocomplete: 'username', value: 'sud-previews', hidden: true, readOnly: true }), a, b, el('div', { className: 'bar2' }, ok, see), err);
            box.replaceChildren(hint(fresh1 ? 'Свои картинки для лор. Шифрует их этот браузер, VPS пароля не знает. Забудешь пароль, и превью пропадут: сразу сохрани его в Vaultwarden.' : 'Введи тот же пароль, что задавал раньше. Этот браузер запомнит ключ.'), f);
        };
        draw();
        return box;
    }
    // «Перевести» у описания: меняем сам текст внутри, поэтому ссылки, списки и кнопки остаются. Второе нажатие возвращает оригинал
    const told = new Map();
    function inRussian(root) {
        const runs = [], LINE = /^(P|LI|UL|OL|DIV|H\d|BLOCKQUOTE|SECTION|TABLE|TBODY|TR|TD|TH|HR)$/; let cur = [], apart = false;
        const flush = () => { if (cur.length) { if (apart) runs.push(...cur.map((x) => [x])); else runs.push(cur); } cur = []; apart = false; };
        const walk = (n) => { for (const x of n.childNodes) {
            if (x.nodeType === 3) { if (x.data.trim()) cur.push(x); } else if (x.nodeName === 'BR') flush();
            else if (/^(BUTTON|CODE|PRE|SMALL)$/.test(x.nodeName)) { apart = true; }      // примеры промптов остаются как есть
            else if (LINE.test(x.nodeName)) { flush(); walk(x); flush(); } else { if (x.nodeName === 'A') apart = true; walk(x); }
        } };
        walk(root); flush();
        const jobs = runs.map((ns) => ({ ns, was: ns.map((x) => x.data), s: ns.map((x) => x.data).join('').replace(/\s+/g, ' ').trim() })).filter((j) => /\p{L}{2}/u.test(j.s) && !RUS.test(j.s) && !/^https?:\/\/\S+$/.test(j.s));
        if (!jobs.length) return '';
        const say = el('span', { className: 'hint', role: 'status' }), b = el('button', { type: 'button', className: 'btn', textContent: 'Перевести', title: 'Описание уйдёт в DeepL и вернётся на русском', on: { click: flip } }), box = el('div', { className: 'rub' }, b, say);
        async function flip() {
            if (box.classList.contains('on')) { for (const j of jobs) j.ns.forEach((x, i) => { x.data = j.was[i]; }); box.classList.remove('on'); b.textContent = 'Перевести'; say.textContent = ''; return; }
            const need = [...new Set(jobs.map((j) => j.s))].filter((s) => !told.has(s)); b.disabled = true;
            try {
                for (let i = 0; i < need.length; i += 30) { say.textContent = need.length > 30 ? `Перевожу: ${i} из ${need.length}` : 'Перевожу…'; const part = need.slice(i, i + 30), out = await Wild.translate(part, 'RU', null, false); part.forEach((s, k) => told.set(s, out[k])); }
            } catch (e) { say.textContent = 'Не получилось: ' + e.message; b.disabled = false; return; }
            for (const j of jobs) {                                                // перевод встаёт в самый длинный кусок строки, чтобы вся она не стала жирной
                const at = j.was.reduce((m, x, i) => (x.length > j.was[m].length ? i : m), 0), all = j.was.join('');
                j.ns.forEach((x, i) => { x.data = i === at ? (/^\s/.test(all) ? ' ' : '') + told.get(j.s) + (/\s$/.test(all) ? ' ' : '') : ''; });
            }
            box.classList.add('on'); b.disabled = false; b.textContent = 'Показать оригинал'; say.textContent = 'Слова для промпта бери из оригинала: здесь они тоже переведены.';
        }
        return box;
    }
    function story(model, version, text, shots) {                                  // описание и примеры картинок
        const mine = text.turn = (text.turn || 0) + 1, ok = () => text.turn === mine, tail = fromHF({ model }) ? '&repo=' + encodeURIComponent(U.hf || '') : '';
        text.className = 'hint'; text.textContent = 'Читаю описание…'; shots.replaceChildren();
        col('info?model=' + model + tail).then((i) => { if (!ok()) return; const v = i.versions[version]; text.className = ''; text.replaceChildren(...(v && v.about ? [el('h4', { textContent: 'Об этой версии' }), safe(v.about)] : []), i.about ? safe(i.about) : 'Автор ничего не написал.'); text.prepend(inRussian(text)); }, (e) => { text.textContent = e.message; });
        col(`gallery?model=${model}&version=${version}${tail}`).then((g) => { if (ok()) shots.replaceChildren(...g.items.slice(0, 12).map((x) => el('a', { href: x.big, target: '_blank', rel: 'noopener noreferrer', title: 'Открыть крупно' }, pic({ url: x.thumb, adult: x.adult }, 'shot')))); }, () => { /* без примеров */ });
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
        $('face').hidden = !s || Keep.state() === 'off' || !(s.loras || []).some((x) => x.model);
        $('imp').hidden = !s; $('cmp').hidden = !s || !s.up;
        $('back').hidden = !s || (!run && all.length < 2); $('back').textContent = run ? 'К превью' : 'К сетке';
        $('tiles').hidden = mode === 'grid' || !(all.length > 1 || run);
        $('tiles').title = $('tiles').ariaLabel = paneShut ? 'Показать плитку' : 'Спрятать плитку'; $('tiles').classList.toggle('on', !paneShut);
        drew(s);
        if (!s) { if ($('lb').open && !album) $('lb').close(); return; }
        const i = all.indexOf(s), r = flow().find((x) => x.images.includes(s)), m = r.images.indexOf(s) + 1;
        $('prev').disabled = i <= 0; $('next').disabled = i >= all.length - 1;
        $('dl').href = src; $('dl').download = s.file; savedMark($('dl'));
        $('info').textContent = [r.images.length > 1 && `${m} из ${r.images.length}`, s.up && (s.how || 'улучшение') + ' ' + s.up, 'сид ' + s.seed, s.seconds + ' с', s.vae && s.vae !== 'qwen_image_vae.safetensors' && 'VAE ' + vaeName(s.vae).split(' · ')[0]].filter(Boolean).join(' · ');
        if ($('lb').open && !album) zoomShow();
    }
    // ───── папка для картинок: кнопка «Сохранить» кладёт файл сразу туда. Умеют Chrome и Edge, в остальных обычное скачивание ─────
    const canDir = 'showDirectoryPicker' in window, saved = new Set(), saving = new Set(); let dir = null, toastT = 0;
    const dirDb = (mode, fn) => new Promise((res, rej) => { const o = indexedDB.open('sudsave', 1); o.onupgradeneeded = () => o.result.createObjectStore('kv'); o.onerror = () => rej(o.error); o.onsuccess = () => { const t = o.result.transaction('kv', mode), r = fn(t.objectStore('kv')); t.oncomplete = () => { o.result.close(); res(r.result); }; t.onerror = t.onabort = () => { o.result.close(); rej(t.error); }; }; });
    function toast(text) {                                                         // поверх всего, даже открытого окна и просмотра
        let n = $('toast'); if (!n) { n = el('div', { id: 'toast', className: 'toast', role: 'status' }); n.popover = 'manual'; document.body.append(n); }
        n.textContent = text; if (n.matches(':popover-open')) n.hidePopover(); n.showPopover(); clearTimeout(toastT); toastT = setTimeout(() => n.hidePopover(), 4000);
    }
    function drawDir() {
        const b = $('dir'); b.hidden = !canDir; b.innerHTML = svg('into') + '<span></span>'; b.lastChild.textContent = dir ? dir.name : 'Папка'; b.classList.toggle('on', !!dir);
        b.title = dir ? `Картинки сохраняются в папку «${dir.name}»` : 'Выбрать папку, куда сохранять картинки'; b.ariaLabel = b.title;
    }
    function savedMark(a) { const on = saved.has(a.download); if (a.classList.contains('got') !== on) { a.classList.toggle('got', on); a.innerHTML = svg(on ? 'check' : 'down'); a.title = a.ariaLabel = on ? 'Уже сохранена. Нажми, чтобы проверить' : 'Сохранить эту картинку'; } }
    async function pickDir() {
        let h; try { h = await showDirectoryPicker({ id: 'sud-pictures', mode: 'readwrite', startIn: 'pictures' }); } catch (e) { if (e.name !== 'AbortError') toast('Браузер не дал выбрать папку: ' + e.message); return false; }
        if (dir && !await dir.isSameEntry(h).catch(() => false)) { saved.clear(); document.querySelectorAll('a.got').forEach(savedMark); }
        dir = h; drawDir(); try { await dirDb('readwrite', (s) => s.put(h, 'dir')); } catch { toast('Папку запомнил только до закрытия страницы'); return true; }
        toast(`Теперь картинки сохраняются в «${h.name}»`); return true;
    }
    function dirBox() {
        const d = dialog('Папка для картинок', 'about', el('div', { className: 'dbody' }, el('div', {}, 'Кнопка «Сохранить» кладёт картинку в папку ', el('b', { textContent: dir.name }), '.'),
            el('div', { className: 'bar2' }, el('button', { type: 'button', className: 'btn go1', textContent: 'Выбрать другую', on: { click: async () => { if (await pickDir()) d.close(); } } }),
                el('button', { type: 'button', className: 'btn', textContent: 'Скачивать как обычно', on: { click: async () => { dir = null; saved.clear(); document.querySelectorAll('a.got').forEach(savedMark); drawDir(); d.close(); await dirDb('readwrite', (s) => s.delete('dir')).catch(() => {}); } } })),
            el('div', { className: 'hint', textContent: 'После нового запуска браузер может переспросить разрешение: выбери «Разрешать при каждом посещении».' })));
    }
    async function saveTo(href, name) {
        const usual = (why) => { el('a', { href, download: name }).click(); toast(why + ' Скачал как обычно.'); };
        if (saving.has(name)) return; saving.add(name);
        const to = dir; let made = '';
        try {
            if (await to.queryPermission({ mode: 'readwrite' }) !== 'granted' && await to.requestPermission({ mode: 'readwrite' }) !== 'granted') return usual(`Нет разрешения писать в «${to.name}».`);
            const r = await fetch(href); if (!r.ok) { toast('Картинка не открылась, сохранить не вышло'); return; }
            const blob = await r.blob(), dot = name.lastIndexOf('.'); let n = name;
            for (let i = 2; ; i++) {                                               // чужой файл с тем же именем не затираем
                let have = null; try { have = await (await to.getFileHandle(n)).getFile(); } catch (e) { if (e.name !== 'NotFoundError') throw e; }
                if (!have) break; if (have.size === blob.size) { saved.add(name); toast(`Уже лежит в «${to.name}»`); return; }
                n = `${name.slice(0, dot)} (${i})${name.slice(dot)}`;
            }
            const f = await to.getFileHandle(n, { create: true }); made = n;
            const w = await f.createWritable(); try { await w.write(blob); await w.close(); } catch (e) { await w.abort().catch(() => {}); throw e; }
            made = ''; saved.add(name); toast(`Сохранил в «${to.name}»`);
        } catch (e) {
            if (made) await to.removeEntry(made).catch(() => {});
            usual(e.name === 'NotFoundError' ? `Папка «${to.name}» не нашлась, выбери её заново.` : `В «${to.name}» не записалось: ${e.message}.`);
        } finally { saving.delete(name); document.querySelectorAll('a.save, #lbdl').forEach(savedMark); }
    }
    document.addEventListener('click', (e) => { const a = e.target.closest('a.save, #lbdl'); if (!a || !dir || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); saveTo(a.href, a.download); });
    $('dir').onclick = () => { if (dir) dirBox(); else pickDir(); };
    drawDir(); if (canDir) dirDb('readonly', (s) => s.get('dir')).then((h) => { if (h && !dir) { dir = h; drawDir(); } }, () => { /* без папки */ });

    const step = (d) => { const all = pics(), n = all.indexOf(opened()); if (n >= 0 && all[n + d]) look(all[n + d].key); };

    // ───── окно «Мои коллекции»: сама вкладка из sudden-collections, здесь только то, куда ведут её кнопки ─────
    const alien = (x) => !!x.base && !krea(x), inList = (x) => U.loras.find((l) => l.version === x.version);
    const redraw = () => { $('prompt').value = U.prompt; $('negative').value = U.negative; wildMarks(); put('model', 'loras', 'sampling', 'size', 'seed', 'hires'); negative(); words(); save(); };
    const undoer = () => { const old = JSON.stringify(U); return () => { Object.assign(U, JSON.parse(old)); redraw(); }; };
    const lora = (x, weight) => ({ model: x.model, version: x.version, name: x.title, vname: x.vname, img: x.img, words: x.words || [], paid: x.paid || '', weight, on: true, used: [] });
    const flat = (s) => String(s).toLowerCase().replace(/\+/g, 'p').replace(/[^a-z0-9]/g, '');
    window.SudcolHost = {
        album: myShots, ru: inRussian,
        face: (model, img) => face(model, img, ''),                                // своё превью лоры вместо картинки с civitai
        base: '../sudcol/', label: 'В лоры', early: true, word: addWord, changed: async () => { await pull(); try { S = await call('refresh', {}); settle(); put('model'); } catch { /* покажет следующий опрос */ } }, blur, edited: () => { shelf.cols = []; shelf.items.clear(); shelf.hf = null; },
        weight: (id, ver) => U.loras.find((l) => (ver ? l.version === ver : l.model === id))?.weight, has: (x) => !!inList(x)?.on,
        weigh: (x, n) => { inList(x).weight = fit(n, -100, 100, 0.01); save(); put('loras'); },
        drop: (x) => { dropLora(inList(x)); return 'Убрал из карточки «Лоры»'; },
        add(x, n) {
            if (alien(x)) return `Это лора под ${x.base}, с Krea 2 она не заработает`;
            const old = U.loras.findIndex((l) => l.version === x.version), l = lora(x, n);
            if (old >= 0) { turn(U.loras[old], false); U.loras[old] = l; } else U.loras.push(l);
            if (l.words[0]) addWord(l.words[0]);
            unfold(l.model); save(); put('loras'); want(l);
            return `Добавил в «Лоры» с силой ${n}`;
        },
        take(text, list) {                                                         // свои прежние лоры не удаляем, а выключаем
            const undo = undoer(), got = (list || []).filter((i) => !alien(i) && (i.have || i.soon)).map((i) => lora(i.have || i.soon, i.weight));
            U.prompt = text;
            if (list) { for (const l of U.loras) { l.on = false; l.used = []; } U.loras = [...got, ...U.loras.filter((l) => !got.some((g) => g.version === l.version))]; }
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
    function hfBox() {                                                             // репо одно на все устройства, едет в общем списке лор
        const inp = el('input', { type: 'text', value: U.hf || '', placeholder: 'кто/название репо или ссылка', ariaLabel: 'Репо с лорами на Hugging Face', autocapitalize: 'off', spellcheck: false, on: { keydown: (e) => { if (e.key === 'Enter') go(); } } });
        const say = el('div', { className: 'hint', role: 'status', textContent: 'Папки из этого репо появятся в окне «Мои лоры». Ключ к закрытому репо сюда не вписывай.' }), b = el('button', { type: 'button', className: 'btn', textContent: 'Сохранить', on: { click: () => go() } });
        async function go() {
            const t = inp.value.trim().replace(/^https?:\/\/huggingface\.co\//, '').split('?')[0].split('/').filter(Boolean).slice(0, 2).join('/');
            if (t && !/^[\w.-]+\/[\w.-]+$/.test(t)) { say.textContent = 'Название репо выглядит так: кто/название'; return; }
            inp.value = t; hfClear(); U.hf = t; save(); capture();
            if (!t) { say.textContent = 'Папок с Hugging Face больше не будет. Лоры в списке остались.'; return; }
            b.disabled = true; say.textContent = 'Читаю репо…';
            try {
                const r = await hfLoad(true), all = r.folders.flatMap((f) => f.items), no = all.filter((m) => alien(m.versions[0])).length;
                say.textContent = all.length ? `Готово. Папок: ${r.folders.length}, лор: ${all.length}` + (no ? `, из них не под Krea 2: ${no}` : '') : 'Репо открылся, но файлов .safetensors в нём пока нет';
            } catch (e) { say.textContent = 'Название запомнил. ' + e.message; }
            b.disabled = false;
        }
        return el('div', {}, el('div', { className: 'bar2' }, inp, b), say);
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
            el('h3', { textContent: 'Свои превью лор' }), vault(),
            el('h3', { textContent: 'Лоры с Hugging Face' }), hfBox(),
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
    // ───── улучшить картинку: исходник лежит на поде, рисует обычная очередь ─────
    const up = { src: null, text: '', say: '', ask: '', no: 0, strokes: [], mask: '' }, upSet = { denoise: 0.2, paint: 0.6, scale: 1.5, fit: 'x', w: 1024, h: 1280, ...mem.get('up', {}) };
    const upKeep = () => { mem.set('up', upSet); if (cards.up) cards.up.querySelector('.sub').textContent = SUM.up(); };
    const upTo = () => {                                                           // тот же счёт, что up_of на сервере
        const s = up.src, u = upSet, k = u.fit === 'x' ? u.scale : Math.min(u.w / s.w, u.h / s.h);
        return (u.fit === 'x' || u.fit === 'in' ? [s.w * k, s.h * k] : [u.w, u.h]).map((x) => Math.max(256, Math.round(x / 16) * 16));
    };
    async function upTake(blob, name, prompt) {
        const no = ++up.no; up.say = 'Загружаю…'; up.ask = ''; setFold('up', false); put('up'); cards.up.scrollIntoView({ block: 'nearest' });
        try {
            const r = await fetch('api/source', { method: 'POST', headers: { 'X-Sud': '1' }, body: blob }).catch(() => { throw new Error('Neo не отвечает'); }), d = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(d.error || 'Neo ответил ошибкой ' + r.status);
            if (no !== up.no) return;                                              // пока грузилась, выбрали другую
            if (up.src) URL.revokeObjectURL(up.src.url);
            const old = prompt || d.prompt;
            up.src = { key: d.key, w: d.w, h: d.h, name, old, url: URL.createObjectURL(blob) }; up.text = old || ''; up.strokes = []; up.mask = '';
            up.say = prompt ? '' : old ? 'Нашёл в файле старый промпт и подставил.' : 'Промпта в файле нет: напиши сам или нажми «Описать картинку».';
        } catch (e) { if (no !== up.no) return; up.say = 'Не загрузилась: ' + e.message; }
        put('up'); cards.up.scrollIntoView({ block: 'nearest' });
    }
    async function upAsk() {
        if (up.ask) { up.ask = ''; up.say = ''; put('up'); return; }
        const no = up.no, was = up.text;
        try {
            up.ask = '…'; up.say = 'В очереди…'; put('up');
            const { id } = await call('describe', { source: up.src.key, model: U.model, te: U.te, vae: U.vae });
            if (no !== up.no || !up.ask) { call('stop', { id }).catch(() => {}); return; }
            up.ask = id;
            for (;;) {
                const r = await call('describe/' + id);
                if (up.ask !== id || no !== up.no) { call('stop', { id }).catch(() => {}); return; }
                if (r.done) { if (r.error) throw new Error(r.error); if (up.text === was) up.text = r.text; else up.text += (up.text.trim() ? ', ' : '') + r.text; up.say = 'Описал. Поправь, если что-то не так.'; break; }
                const n = cards.up.querySelector('.wsay'); up.say = r.title; if (n) n.textContent = r.title;
                await new Promise((f) => setTimeout(f, 500));
            }
        } catch (e) { if (no !== up.no) return; up.say = 'Не получилось: ' + e.message; }
        up.ask = ''; put('up');
    }
    async function upGo(b) {
        oops(); b.disabled = true;
        try {
            const W = dice(up.text, 1);
            const r = await call('generate', { ...U, prompt: up.text, count: 1, hr: { on: false }, extra: { on: false }, up: { source: up.src.key, ...upSet, mask: up.mask }, ...(W && { prompts: W.prompts, picks: W.picks }) });
            if (W) moveOn(W.pos);
            if (U.loras.some((l) => l.on && !fileOf(l.version))) setTimeout(pull, 700);
            halted = false; live.push({ ...r, seen: -1 }); if (live.length === 1) { open = null; begin(); }
            buttons(); show(); if (matchMedia('(max-width: 900px)').matches) $('view').scrollIntoView({ behavior: 'smooth' });
        } catch (e) { oops('Не запустилось: ' + e.message); up.say = 'Не запустилось: ' + e.message; put('up'); }
        b.disabled = false;
    }
    // Кисть: мазки храним списком точек в координатах картинки, поэтому их можно отменять и править потом
    function paint() {
        const s = up.src, k0 = Math.min(1, 1536 / Math.max(s.w, s.h)), W = Math.round(s.w * k0), H = Math.round(s.h * k0);
        const cv = el('canvas', { width: W, height: H }), g = cv.getContext('2d'), sheet = el('div', { className: 'psheet' }, el('img', { src: s.url, alt: '', draggable: false }), cv), ring = el('i', { className: 'ring' });
        const box = el('div', { className: 'pbox' }, sheet, ring), list = up.strokes.map((x) => ({ ...x }));
        let size = mem.get('brush', 0.08), erase = false, now = null, V = { k: 1, x: 0, y: 0 }, pinch = null, base = 1; const touch = new Map();
        const one = (m) => {
            g.globalCompositeOperation = m.erase ? 'destination-out' : 'source-over'; g.strokeStyle = g.fillStyle = '#fabd2f'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = m.size * Math.max(W, H);
            g.beginPath(); g.arc(m.p[0][0] * W, m.p[0][1] * H, g.lineWidth / 2, 0, 7); g.fill();      // короткий тык без движения
            g.beginPath(); g.moveTo(m.p[0][0] * W, m.p[0][1] * H); for (const [x, y] of m.p) g.lineTo(x * W, y * H); g.stroke();
        };
        const all = () => { g.clearRect(0, 0, W, H); list.forEach(one); back.disabled = wipe.disabled = !list.length; };
        const place = () => { const r = box.getBoundingClientRect(), w = W * base * V.k, h = H * base * V.k; V.x = w <= r.width ? (r.width - w) / 2 : Math.min(0, Math.max(r.width - w, V.x)); V.y = h <= r.height ? (r.height - h) / 2 : Math.min(0, Math.max(r.height - h, V.y)); sheet.style.cssText = `width:${w}px;height:${h}px;transform:translate(${V.x}px,${V.y}px)`; };
        const fitAll = () => { const r = box.getBoundingClientRect(); base = Math.min(r.width / W, r.height / H); place(); };
        const zoomTo = (x, y, k) => { const r = box.getBoundingClientRect(); k = Math.min(8, Math.max(1, k)); x -= r.left; y -= r.top; V.x = x - (x - V.x) * k / V.k; V.y = y - (y - V.y) * k / V.k; V.k = k; place(); };
        const at = (e) => { const r = sheet.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
        const mid = () => { const [a, b] = [...touch.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; };
        const circle = (e) => { const r = box.getBoundingClientRect(), d = size * Math.max(W, H) * base * V.k; ring.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left}px;top:${e.clientY - r.top}px;display:block`; };
        box.addEventListener('pointerdown', (e) => {
            if (e.button) return; e.preventDefault(); box.setPointerCapture(e.pointerId); touch.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (touch.size === 2) { if (now) { list.splice(list.indexOf(now), 1); now = null; all(); } pinch = mid(); ring.style.display = 'none'; return; }        // второй палец: это уже не мазок, а масштаб
            if (touch.size > 2 || pinch) return;
            now = { erase, size, p: [at(e)] }; list.push(now); one(now); circle(e);
        });
        box.addEventListener('pointermove', (e) => {
            if (touch.has(e.pointerId)) touch.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pinch && touch.size === 2) { const m = mid(); V.x += m.x - pinch.x; V.y += m.y - pinch.y; zoomTo(m.x, m.y, V.k * m.d / Math.max(1, pinch.d)); pinch = m; return; }
            if (!pinch && (e.pointerType === 'mouse' || now)) circle(e);
            if (!now) return;
            const from = now.p.at(-1); for (const x of e.getCoalescedEvents ? [...e.getCoalescedEvents(), e] : [e]) now.p.push(at(x));
            one({ ...now, p: [from, ...now.p.slice(now.p.indexOf(from) + 1)] });
        });
        const lift = (e) => { touch.delete(e.pointerId); if (!touch.size) pinch = null; if (now) { now = null; all(); } if (e.pointerType !== 'mouse') ring.style.display = 'none'; };
        box.addEventListener('pointerup', lift); box.addEventListener('pointercancel', lift); box.addEventListener('pointerleave', () => { if (!now) ring.style.display = 'none'; });
        box.addEventListener('wheel', (e) => { e.preventDefault(); zoomTo(e.clientX, e.clientY, V.k * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); }, { passive: false });
        const mode = (x) => { erase = x; pen.classList.toggle('on', !x); rub.classList.toggle('on', x); pen.ariaPressed = !x; rub.ariaPressed = x; };
        const pen = el('button', { type: 'button', className: 'pill', textContent: 'Кисть', on: { click: () => mode(false) } }), rub = el('button', { type: 'button', className: 'pill', textContent: 'Ластик', on: { click: () => mode(true) } });
        const wide = el('input', { type: 'range', min: 0.01, max: 0.3, step: 0.005, value: size, ariaLabel: 'Толщина', title: 'Толщина кисти', on: { input: () => { size = Number(wide.value); mem.set('brush', size); } } });
        const back = icon('undo', 'Отменить мазок', () => { list.pop(); all(); }), wipe = el('button', { type: 'button', className: 'btn', textContent: 'Стереть всё', on: { click: () => { list.length = 0; all(); } } });
        let keep = false;
        const d = dialog('Закрась то, что перерисовать', 'pdlg', box, el('div', { className: 'ptools' }, pen, rub, wide, back, wipe, el('button', { type: 'button', className: 'btn go1', textContent: 'Готово', on: { click: () => { keep = true; d.close(); } } })), el('div', { className: 'hint pnote', textContent: matchMedia('(pointer: coarse)').matches ? 'Один палец рисует, двумя можно приблизить и подвинуть.' : 'Колёсико приближает. Закрашивай с небольшим запасом.' }));
        const ro = new ResizeObserver(fitAll); ro.observe(box); mode(false); all(); fitAll();
        const keys = (e) => { if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); list.pop(); all(); } }; d.addEventListener('keydown', keys);
        d.addEventListener('close', () => {
            ro.disconnect(); if (!keep || up.src !== s) return;
            const px = g.getImageData(0, 0, W, H).data; let some = false; for (let i = 3; i < px.length; i += 4) if (px[i] > 100) { some = true; break; }
            up.strokes = some ? list : []; up.mask = some ? cv.toDataURL('image/png') : ''; put('up');
        });
    }
    function compare(s) {                                                          // шторка: слева до, справа после
        const box = el('div', { className: 'cmpbox' }, el('img', { src: 'api/image/' + s.key, alt: 'После', draggable: false }), el('img', { src: 'api/before/' + s.key, alt: 'До', className: 'was', draggable: false }), el('i', {}), el('span', { className: 'l', textContent: 'До' }), el('span', { className: 'r', textContent: 'После' }));
        const bar = el('input', { type: 'range', min: 0, max: 100, step: 0.5, value: 50, ariaLabel: 'Шторка: до и после', on: { input: () => set(bar.value) } }), set = (v) => { box.style.setProperty('--x', v + '%'); bar.value = v; };
        box.style.setProperty('--r', s.w / s.h);
        const move = (e) => { const r = box.getBoundingClientRect(); set(Math.min(100, Math.max(0, 100 * (e.clientX - r.left) / r.width))); };
        box.addEventListener('pointerdown', (e) => { box.setPointerCapture(e.pointerId); move(e); }); box.addEventListener('pointermove', (e) => { if (box.hasPointerCapture(e.pointerId)) move(e); });
        dialog('До и после', 'cmpdlg', box, bar); set(50);
    }
    // ───── вайлдкарды: списки и подстановка в wild.js, здесь карточка ─────
    const modes = mem.get('wild', {}), keepModes = () => mem.set('wild', modes);   // список → { seq, pos } по порядку, { pin } закреплённая строка, нет = случайно
    let wildSay = null, wildSeen = '', wildPut = null;                             // сообщение карточки · примерка · что стояло в промпте до «Взять»
    const dice = (text, n) => Wild.expand(text, n, modes);
    function moveOn(pos) { for (const n in pos) if (modes[n] && modes[n].seq) modes[n].pos = pos[n]; if (Object.keys(pos).length) { keepModes(); put('wild'); } }
    function wildMarks() {                                                         // какие списки стоят в промпте
        counted();
        for (const b of document.querySelectorAll('.wn')) { const on = inPrompt({ name: b.dataset.w }); b.classList.toggle('on', on); b.ariaPressed = on; }
        if (cards.wild) cards.wild.querySelector('.sub').textContent = SUM.wild();
        if (wildSeen) { wildSeen = ''; const n = document.querySelector('.wtry'); if (n) n.remove(); }
    }
    function wildToggle(x) {
        const a = area(), t = Wild.token(x.name), v = a.value, i = v.toLowerCase().indexOf(t.toLowerCase());
        if (i >= 0) { dropWord(v.slice(i, i + t.length)); return; }
        if (!caret) { write(v.trim() ? v.replace(/[\s,]+$/, '') + ', ' + t : t); return; }        // курсора в промпте ещё не было: в конец
        const l = v.slice(0, caret[0]), r = v.slice(caret[1]), s = l + (l && !/[\s({|]$/.test(l) ? ' ' : '') + t;
        write(s + (r && !/^[\s,.;:)}|]/.test(r) ? ' ' : '') + r); a.setSelectionRange(s.length, s.length); caret = [s.length, s.length];
    }
    let caret = null; for (const n of ['keyup', 'pointerup', 'input', 'blur']) $('prompt').addEventListener(n, () => { caret = [$('prompt').selectionStart, $('prompt').selectionEnd]; });
    function wildRow(x) {
        const list = Wild.lines(x), m = modes[x.name] || {}, pin = m.pin && list.includes(m.pin) ? m.pin : '', on = inPrompt(x);
        const b = el('button', { type: 'button', className: 'pill wn' + (on ? ' on' : ''), title: on ? 'Убрать из промпта' : 'Вставить в промпт: ' + Wild.token(x.name), ariaPressed: on, textContent: x.name, on: { click: () => wildToggle(x) } }); b.dataset.w = x.name;
        const s = el('select', { ariaLabel: 'Как выбирать из «' + x.name + '»', on: { change: () => {
            const v = s.value; if (v === 'choose') { put('wild'); wildPin(x); return; }
            if (v === 'seq') modes[x.name] = { seq: true, pos: 0 }; else if (v === 'rand') delete modes[x.name];
            keepModes(); put('wild');
        } } }, el('option', { value: 'rand', textContent: 'Случайно' }), el('option', { value: 'seq', textContent: 'По порядку' }), pin && el('option', { value: 'pin', textContent: '📌 ' + pin.slice(0, 60) }), el('option', { value: 'choose', textContent: pin ? 'Закрепить другую…' : 'Закрепить строку…' }));
        s.value = pin ? 'pin' : m.seq ? 'seq' : 'rand'; if (pin) s.title = pin;
        return el('div', { className: 'wr' }, b, el('small', { textContent: m.seq && !pin ? `${(m.pos || 0) % Math.max(list.length, 1) + 1}/${list.length}` : list.length, title: m.seq && !pin ? 'Какая строка следующая' : 'Строк в списке' }), s, icon('pen', 'Открыть список «' + x.name + '»', () => wildRoom(x.name), 'mini'));
    }
    function wildPin(x) {
        const box = el('div', { className: 'wpins' }), q = el('input', { type: 'search', placeholder: 'Поиск по строкам', ariaLabel: 'Поиск по строкам', on: { input: () => fill() } });
        const fill = () => { const f = q.value.trim().toLowerCase(), hit = Wild.lines(x).filter((l) => l.toLowerCase().includes(f)); box.replaceChildren(...hit.slice(0, 300).map((l) => el('button', { type: 'button', textContent: l, on: { click: () => { modes[x.name] = { pin: l }; keepModes(); put('wild'); d.close(); } } }))); if (hit.length > 300) box.append(el('div', { className: 'hint', textContent: `Показаны первые 300 из ${hit.length}, уточни поиск` })); if (!hit.length) box.append(el('div', { className: 'hint', textContent: 'Ничего не нашлось' })); };
        fill(); const d = dialog('Закрепить строку: ' + x.name, 'about wdlg', el('div', { className: 'dbody' }, q, box));
    }
    // Редактор вайлдкардов на весь экран: слева списки, справа строки плашками, у каждой свой перевод. Сохраняет сам, «Вернуть» отменяет последнюю правку.
    const RUS = /[а-яёіїєґ]/i, num = (n) => n.toLocaleString('ru');
    function wildRoom(name, fresh) {
        const wide = () => innerWidth > 860, btn = (text, fn, cls = '', title = '') => el('button', { type: 'button', className: 'btn ' + cls, textContent: text, title, on: { click: fn } });
        const side = el('div', { className: 'wside' }), main = el('div', { className: 'wmain' }), box = el('div', { className: 'wroom' }, side, main);
        const say = el('div', { className: 'wnote', role: 'status', hidden: true }), rowsBox = el('div', { className: 'wrows' }), tools = el('div', { className: 'bar2 wtools' }), addBtns = el('div', { className: 'bar2' });
        let cur = '', text = '', past = [], edit = -1, limit = 150, timer = 0, born = '', plain = false, job = null, sure = 0;
        const busy = new Set(), hid = new Set();
        const note = (t, undo) => { say.replaceChildren(t, undo ? btn('Вернуть', undo) : ''); say.hidden = !t; };
        const fail = (e) => note('Не получилось: ' + e.message);
        const rows = () => text.split('\n'), live = (l) => l.trim() && !l.trim().startsWith('#');

        // ───── сохранение ─────
        async function flush() { if (!timer) return; clearTimeout(timer); timer = 0; if (cur) await Wild.save(cur, text).catch(fail); }
        function commit(next, msg) {
            if (next === text) return;
            past.push(text); if (past.length > 100) past.shift();
            text = next; clearTimeout(timer); timer = setTimeout(flush, 500); note(msg || '', msg && back); draw();
        }
        function back() { if (!past.length) return; text = past.pop(); edit = -1; clearTimeout(timer); timer = setTimeout(flush, 500); note(''); draw(); }
        const swap = (i, ...lines) => { const r = rows(); r.splice(i, 1, ...lines); return r.join('\n'); };

        // ───── списки ─────
        async function show(n) {
            await flush(); if (job) job.stop = true;
            if (born && born !== n) { const b = Wild.find(born); born = ''; if (b && !b.text.trim()) await Wild.drop(b.name).catch(fail); }
            const x = n && Wild.find(n); cur = x ? x.name : ''; text = x ? x.text : ''; past = []; edit = -1; limit = 150; plain = false; sure = 0; hid.clear(); find.value = ''; add.value = ''; title.value = cur;
            box.classList.toggle('one', !!cur); note(''); lists(); draw(); rowsBox.scrollTop = 0;
        }
        function lists() {
            const all = Wild.list();
            side.replaceChildren(el('div', { className: 'bar2' }, btn('Новый', create), btn('Загрузить .txt', wildFiles)),
                el('div', { className: 'wfiles' }, all.map((x) => el('button', { type: 'button', className: 'wfile' + (x.name === cur ? ' on' : ''), ariaCurrent: x.name === cur ? 'true' : null, on: { click: () => show(x.name) } }, el('span', { textContent: x.name }), el('small', { textContent: num(Wild.lines(x).length) }))), !all.length && el('div', { className: 'hint', textContent: 'Списков пока нет. Загрузи файлы .txt или создай новый.' })));
        }
        async function create() { let n = 'list'; for (let i = 2; Wild.find(n); i++) n = 'list-' + i; try { await Wild.save(n, ''); } catch (e) { fail(e); return; } await show(n); born = n; title.focus(); title.select(); }
        async function rename() {
            const base = Wild.clean(title.value), old = cur; if (!base || base === old) { title.value = old; return; }
            let to = base; for (let i = 2; Wild.find(to) && to.toLowerCase() !== old.toLowerCase(); i++) to = base + '-' + i;
            await flush();
            try {
                cur = to; const n = await Wild.rename(old, to); if (modes[old]) { modes[to] = modes[old]; if (to !== old) delete modes[old]; keepModes(); }
                write(Wild.retoken(area().value, old, to)); if (born === old) born = ''; title.value = to; text = Wild.find(to).text; lists(); draw();
                note((to === base ? '' : `Имя «${base}» занято, назвал «${to}». `) + (n ? `Поправил имя ещё в списках: ${n}.` : ''));
            } catch (e) { if (!Wild.find(to)) cur = title.value = old; fail(e); }
        }
        async function remove() {
            if (Date.now() - sure > 4000) { sure = Date.now(); draw(); setTimeout(() => { if (d.isConnected) draw(); }, 4100); return; }
            await flush(); const n = cur, t = text; born = '';
            try { await Wild.drop(n); } catch (e) { fail(e); return; }
            await show(''); note(`Удалил «${n}» `, async () => { try { await Wild.save(n, t); await show(n); } catch (e) { fail(e); } });
        }

        // ───── перевод ─────
        async function toRu(l) {
            const k = Wild.core(l); if (Wild.ru(k)) { if (hid.has(k)) hid.delete(k); else hid.add(k); draw(); return; }
            busy.add(k); draw(); try { await Wild.translate([k], 'RU'); note(''); } catch (e) { fail(e); } busy.delete(k); draw();
        }
        async function toEn(lines) { const live = lines.map(Wild.core), t = await Wild.translate(live, 'EN-US'); return lines.map((l, i) => l.slice(0, l.lastIndexOf(live[i])) + t[i]); }
        const need = () => [...new Set(shown().map(([, l]) => l).filter((l) => live(l) && !RUS.test(l)).map(Wild.core).filter((k) => k && !Wild.ru(k)))];
        async function toRuAll() {
            if (job) { job.stop = true; return; }
            const list = need(), size = list.reduce((a, k) => a + k.length, 0);
            if (size > 30000 && Date.now() - sure > 6000) { sure = Date.now(); note(`Это ${num(size)} знаков из миллиона на месяц. Нажми ещё раз, если точно надо.`); return; }
            sure = 0; const j = job = { done: 0, all: list.length }; draw();
            try { await Wild.translate(list, 'RU', (n) => { j.done = n; if (d.isConnected && job === j) draw(); return !j.stop; }); note(''); } catch (e) { fail(e); }
            if (job === j) job = null; if (d.isConnected) draw();
        }

        // ───── строки ─────
        const shown = () => { const f = find.value.trim().toLowerCase(); return rows().map((l, i) => [i, l]).filter(([, l]) => l.trim() && (!f || l.toLowerCase().includes(f) || (Wild.ru(Wild.core(l)) || '').toLowerCase().includes(f))); };
        function dupes() { const seen = new Set(); return rows().filter((l) => { if (!live(l)) return true; const k = l.trim().toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }); }
        function plaque([i, l]) {
            if (i === edit) return editor(i, l);
            const s = l.trim(), k = Wild.core(l), t = Wild.ru(k), rus = RUS.test(s), off = s.startsWith('#'), w = /^\d+(?:\.\d+)?(?=::)/.exec(s);
            return el('div', { className: 'wp' + (off ? ' off' : '') }, el('div', { className: 'wpt' }, el('button', { type: 'button', title: 'Исправить', on: { click: () => { edit = i; draw(); } } }, w && el('b', { textContent: '×' + w[0], title: 'Во сколько раз чаще выпадает' }), off ? s : k), t && !hid.has(k) && el('div', { className: 'wpr', textContent: t })),
                !off && (rus ? el('button', { type: 'button', className: 'ic mini lang', textContent: 'EN', title: 'Заменить английским', ariaLabel: 'Заменить английским', on: { click: async (e) => { e.currentTarget.disabled = true; const was = text; try { const [n] = await toEn([l]); if (was === text) commit(swap(i, n), 'Заменил английским. '); } catch (x) { fail(x); draw(); } } } })
                    : el('button', { type: 'button', className: 'ic mini lang' + (t && !hid.has(k) ? ' on' : ''), textContent: busy.has(k) ? '…' : 'RU', disabled: busy.has(k), title: t ? 'Показать или спрятать перевод' : 'Перевести', ariaLabel: 'Перевод строки', on: { click: () => toRu(l) } })),
                icon('pen', 'Исправить', () => { edit = i; draw(); }, 'mini'), icon('x', 'Удалить строку', () => { edit = -1; commit(swap(i), 'Удалил строку. '); }, 'mini'));
        }
        function editor(i, l) {
            const t = el('textarea', { value: l.trim(), rows: 1, spellcheck: false, ariaLabel: 'Строка' }), fit = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; en.hidden = !RUS.test(t.value); };
            const done = (v = t.value) => { const n = v.split('\n').map((s) => s.trim()).filter(Boolean), m = modes[cur]; edit = -1; if (m && m.pin === l.trim() && n.length === 1) { m.pin = n[0]; keepModes(); } if (n.join('\n') === l.trim()) draw(); else commit(swap(i, ...n), n.length ? '' : 'Удалил строку. '); };
            const en = btn('На английский', async () => { en.disabled = true; try { t.value = (await toEn([t.value.trim()]))[0]; note(''); } catch (e) { fail(e); } en.disabled = false; fit(); t.focus(); });
            const others = Wild.list().filter((x) => x.name !== cur), move = others.length > 0 && el('select', { ariaLabel: 'Перенести в другой список', on: { change: async () => {
                const to = Wild.find(move.value), line = t.value.trim(); if (!to || !line) return;
                try { await Wild.save(to.name, (to.text.trimEnd() ? to.text.trimEnd() + '\n' : '') + line); edit = -1; commit(swap(i)); note(`Перенёс в «${to.name}».`); } catch (e) { fail(e); }
            } } }, el('option', { value: '', textContent: 'Перенести в…' }), others.map((x) => el('option', { value: x.name, textContent: x.name })));
            t.addEventListener('input', fit);
            t.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); done(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); edit = -1; draw(); } });
            queueMicrotask(() => { fit(); t.focus({ preventScroll: true }); t.setSelectionRange(t.value.length, t.value.length); });
            return el('div', { className: 'wp ed' }, t, el('div', { className: 'bar2' }, btn('Готово', () => done(), 'go1'), en, btn('Отмена', () => { edit = -1; draw(); }), move));
        }
        async function addNew(translate) {
            let n = add.value.split('\n').map((s) => s.trim()).filter(Boolean); if (!n.length || add.disabled) return;
            const at = cur;
            if (translate && n.some((l) => RUS.test(l))) {
                add.disabled = true; adding(); try { const r = n.filter((l) => RUS.test(l)), t = await toEn(r); n = n.map((l) => (RUS.test(l) ? t[r.indexOf(l)] : l)); } catch (e) { add.disabled = false; adding(); fail(e); return; }
                add.disabled = false; if (at !== cur) return;
            }
            add.value = ''; find.value = ''; edit = -1; commit(n.join('\n') + (text ? '\n' + text : '')); adding(); rowsBox.scrollTop = 0; add.focus();
        }
        function adding() { const rus = RUS.test(add.value), has = !!add.value.trim(); add.style.height = 'auto'; add.style.height = Math.min(add.scrollHeight + 2, 160) + 'px'; addBtns.hidden = !has; addBtns.replaceChildren(btn(add.disabled ? 'Перевожу…' : rus ? 'Перевести и добавить' : 'Добавить', () => addNew(true), 'go1'), rus && !add.disabled ? btn('Добавить по-русски', () => addNew(false)) : ''); }

        function draw() {
            const x = cur && Wild.find(cur), top = rowsBox.scrollTop; for (const n of [head, bar, tools, rowsBox]) n.hidden = !cur;
            if (!cur) { rowsBox.replaceChildren(); return; }
            const list = plain ? [] : shown(), all = rows().filter(live).length, same = rows().length - dupes().length, todo = need(), chars = todo.reduce((a, k) => a + k.length, 0), on = x && inPrompt(x);
            bar.hidden = plain; undo.disabled = !past.length; find.placeholder = `Поиск, строк: ${num(all)}`;
            tools.replaceChildren(...[!plain && (job || todo.length > 0) && btn(job ? `Стоп, ${num(job.done)} из ${num(job.all)}` : `Перевести ${find.value.trim() ? 'найденное' : 'всё'}`, toRuAll, '', job ? '' : `Строк: ${num(todo.length)}, знаков: ${num(chars)}`),
                !plain && same > 0 && btn(`Убрать дубли: ${num(same)}`, () => commit(dupes().join('\n'), `Убрал дублей: ${same}. `)),
                btn(on ? 'Убрать из промпта' : 'В промпт', () => { wildToggle(Wild.find(cur)); draw(); }), btn(plain ? 'Плашками' : 'Текстом', () => { plain = !plain; edit = -1; draw(); }), btn('Скачать', () => giveFile(cur + '.txt', text)),
                btn(Date.now() - sure < 4000 ? 'Точно удалить?' : 'Удалить список', remove, 'stop')].filter(Boolean));
            if (plain) {
                const t = el('textarea', { className: 'wplain', value: text, spellcheck: false, ariaLabel: 'Весь список текстом', on: { focus: () => { if (past[past.length - 1] !== text) past.push(text); }, input: () => { text = t.value; undo.disabled = false; clearTimeout(timer); timer = setTimeout(flush, 800); } } });
                rowsBox.replaceChildren(t); return;
            }
            const part = list.slice(0, Math.max(limit, list.findIndex(([i]) => i === edit) + 1));
            rowsBox.replaceChildren(...part.map(plaque), list.length > part.length ? btn(`Показать ещё, осталось ${num(list.length - part.length)}`, () => { limit += 300; draw(); }) : '', !list.length ? el('div', { className: 'hint', textContent: find.value.trim() ? 'Ничего не нашлось' : 'Пока пусто. Напиши первую строку сверху, можно по-русски.' }) : '');
            rowsBox.scrollTop = top;
        }

        const title = el('input', { type: 'text', className: 'wname', maxLength: 60, spellcheck: false, ariaLabel: 'Имя списка', title: 'Имя списка, оно же слово в промпте', on: { change: rename, keydown: (e) => { if (e.key === 'Enter') title.blur(); } } });
        const undo = icon('undo', 'Вернуть последнюю правку', back), head = el('div', { className: 'whead' }, icon('left', 'К спискам', () => show(''), 'wback'), title, undo);
        const add = el('textarea', { rows: 1, spellcheck: false, placeholder: 'Новая строка, можно по-русски', ariaLabel: 'Новая строка', on: { input: adding, keydown: (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); addNew(true); } } } });
        const find = el('input', { type: 'search', ariaLabel: 'Поиск по строкам и переводам', on: { input: () => { limit = 150; edit = -1; draw(); } } }), bar = el('div', { className: 'wbar' }, add, addBtns, find);
        main.append(head, bar, tools, rowsBox); addBtns.hidden = true;
        const d = dialog('Вайлдкарды', 'wrdlg', say, box); d.addEventListener('keydown', (e) => e.stopPropagation());
        d.addEventListener('cancel', (e) => { if (e.target === d && !wide() && cur) { e.preventDefault(); show(''); } });       // «назад» на телефоне: сначала к спискам
        const off = Wild.onchange(() => {                                          // правка с другого устройства или загрузка файлов
            lists(); if (!cur || timer) return; const x = Wild.find(cur);
            if (!x) show(''); else if (x.text !== text && edit < 0 && !plain) { text = x.text; past = []; draw(); }
        });
        const hide = () => { if (document.hidden) flush(); }; document.addEventListener('visibilitychange', hide);
        d.addEventListener('close', () => { off(); document.removeEventListener('visibilitychange', hide); show(''); put('wild'); });
        const first = Wild.list()[0]; if (fresh) create(); else show(name || (wide() && first ? first.name : ''));
    }
    // ───── пресеты промптов: хранит pre.js, здесь карточка и правка ─────
    let preId = mem.get('pre', ''), preSay = null, preBits = false, preSig = '', preShut = mem.get('preshut', []);     // какой включён · сообщение · правим кусочки · что уже нарисовано · свёрнутые папки
    const evenly = (s) => s.replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, ''), hasBit = (b) => area().value.includes(b.text);
    const lorasNow = () => U.loras.filter((l) => l.on).map(({ model, version, name, vname, img, words, paid, weight }) => ({ model, version, name, vname, img, words, paid, weight }));
    const loraSig = (a) => a.map((l) => l.version + ':' + l.weight).sort().join(), preRef = () => Pre.get(preId);
    function cut(t, s) {                                                           // убрать кусок вместе с лишними запятыми
        const i = t.indexOf(s); if (i < 0) return t;
        const l = t.slice(0, i), r = t.slice(i + s.length), a = l.replace(/[\s,]+$/, ''), b = r.replace(/^[\s,]+/, '');
        if (!a || !b) return a || b;
        const nl = (l.match(/\s*$/)[0] + r.match(/^\s*/)[0]).match(/\n+/); return a + (nl ? nl[0] : /[.!?]$/.test(a) ? ' ' : ', ') + b;
    }
    const bitToggle = (b) => { const v = area().value; if (hasBit(b)) write(cut(v, b.text)); else { const a = v.replace(/[\s,]+$/, ''); write(a ? a + (/[.!?]$/.test(a) ? ' ' : ', ') + b.text : b.text); } };
    function preChanged(p) {
        let v = U.prompt; for (const b of Pre.list('bit')) if (v.includes(b.text) && !p.text.includes(b.text)) v = cut(v, b.text);       // включённые кусочки правкой не считаем
        return evenly(v) !== evenly(p.text) || !!(p.loras && loraSig(p.loras) !== loraSig(lorasNow())) || !!(p.size && (p.size[0] !== U.width || p.size[1] !== U.height));
    }
    const preShot = () => ({ prompt: U.prompt, negative: U.negative, loras: structuredClone(U.loras), width: U.width, height: U.height, id: preId });
    function preBack(s, text) { const now = preShot(); Object.assign(U, { prompt: s.prompt, negative: s.negative, loras: s.loras, width: s.width, height: s.height }); preId = s.id; mem.set('pre', preId); redraw(); preSay = { text, undo: () => preBack(now, 'Вернул. ') }; put('pre'); }
    function preUse(p) {
        const s = preShot(), lost = [];
        if (p.loras) {
            for (const l of U.loras) { const k = p.loras.find((x) => x.version === l.version); if (l.on && !k) l.used = wordsOf(l).filter((w) => U.prompt.includes(w)); l.on = !!k; if (k) { l.weight = k.weight; l.used = []; } }
            for (const k of p.loras) if (!U.loras.some((l) => l.version === k.version)) { U.loras.push({ ...k, on: true, used: [] }); unfold(k.model); }
        } else for (const l of U.loras) if (l.on) lost.push(...wordsOf(l).filter((w) => U.prompt.includes(w) && !p.text.includes(w)));
        U.prompt = p.text; if (p.neg) U.negative = p.neg; if (p.size) [U.width, U.height] = p.size;
        preId = p.id; mem.set('pre', preId); redraw();
        const add = [...new Set(lost)]; preSay = { text: `Включил «${p.name}». `, undo: () => preBack(s, 'Вернул, как было. '), more: add.length > 0 && { title: 'Добавить слова включённых лор: ' + add.join(', '), run: () => { for (const w of add.reverse()) addWord(w); preSay = null; put('pre'); } } };
        put('pre');
    }
    const preStash = (p) => [{ at: Date.now(), text: p.text, neg: p.neg || '', loras: p.loras || null, size: p.size || null }, ...(p.old || [])].slice(0, 10);
    async function preDo(fn, say) { try { await fn(); preSay = say || null; } catch (e) { preSay = { text: 'Не получилось: ' + e.message }; } put('pre'); }
    const preUpdate = (p) => preDo(() => Pre.put({ ...p, old: preStash(p), text: U.prompt, neg: U.cfg > 1 ? U.negative : p.neg, loras: p.loras && lorasNow(), size: p.size && [U.width, U.height] }), { text: `Обновил «${p.name}». Прошлая версия осталась внутри, за карандашом. ` });
    const preDrop = (p) => preDo(() => Pre.drop(p.id), { text: `Удалил «${p.name}» `, undo: () => preDo(() => Pre.put(p)) });
    const many = (n, a, b, c) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? a : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? b : c}`, preWhat = (p) => [p.loras && (p.loras.length ? many(p.loras.length, 'лора', 'лоры', 'лор') : 'без лор'), p.size && p.size.join('×')].filter(Boolean).join(' · ');
    const preState = () => { const p = preRef(); return JSON.stringify([preId, !!(p && preChanged(p)), Pre.list('bit').filter((b) => U.prompt.includes(b.text)).map((b) => b.id)]); };
    let preWait = 0; function preMarks() { clearTimeout(preWait); preWait = setTimeout(() => { if (cards.pre && preState() !== preSig) put('pre'); }, 120); }

    function preRow(p) {
        const on = p.id === preId, ch = on && preChanged(p), what = preWhat(p);
        const n = el('div', { className: 'prs' + (on ? ' on' : '') }, el('div', { className: 'prl' }, el('button', { type: 'button', className: 'prn', title: p.text.slice(0, 400), ariaPressed: on, on: { click: () => preUse(p) } }, el('i'), el('span', {}, el('b', { textContent: p.name }), (ch || what) && el('small', { textContent: [ch && 'изменён', what].filter(Boolean).join(' · ') }))), icon('pen', 'Открыть пресет «' + p.name + '»', () => promptRoom(p), 'mini')),
            ch && el('div', { className: 'bar2' }, el('button', { type: 'button', className: 'btn', textContent: 'Обновить пресет', title: 'Записать в него то, что сейчас', on: { click: () => preUpdate(p) } }), el('button', { type: 'button', className: 'btn', textContent: 'Как новый', title: 'Сохранить новым пресетом, этот не трогать', on: { click: () => preNew(p) } })));
        n.dataset.f = (p.name + ' ' + p.text).toLowerCase(); return n;
    }
    function preCard() {
        const list = Pre.list('full'), bits = Pre.list('bit'), dirs = Pre.list('dir'), st = Pre.state(), old = cards.pre && cards.pre.querySelector('.prls'), top = old ? old.scrollTop : 0, was = cards.pre && cards.pre.querySelector('.prq');
        preSig = preState();
        const inDir = (d) => list.filter((p) => p.dir === d.id), free = list.filter((p) => !dirs.some((d) => d.id === p.dir));
        const box = el('div', { className: 'prls' }, dirs.map((d) => { const a = inDir(d), shut = preShut.includes(d.id), live = a.some((p) => p.id === preId); return el('div', { className: `prd g-${d.hue || 'none'}` }, el('div', { className: 'lgh' + (shut ? ' shut' : '') + (live ? ' live' : '') }, el('button', { type: 'button', className: 'gdot', title: 'Папка: имя и цвет', ariaLabel: 'Настроить папку «' + d.name + '»', innerHTML: '<i></i>', on: { click: () => preDir(d) } }),
            el('button', { type: 'button', className: 'gfold', ariaExpanded: !shut, on: { click: () => { preShut = shut ? preShut.filter((x) => x !== d.id) : [...preShut, d.id]; mem.set('preshut', preShut); put('pre'); } } }, el('b', { textContent: d.name }), el('span', { className: 'gn', textContent: a.length || 'пусто' }), el('span', { className: 'chev', innerHTML: svg('chev') }))), el('div', { className: 'prin', hidden: shut }, a.map(preRow))); }), free.map(preRow));
        const seek = () => { const f = q.value.trim().toLowerCase(); for (const n of box.querySelectorAll('.prs')) n.hidden = !!f && !n.dataset.f.includes(f); for (const n of box.querySelectorAll('.prin')) n.hidden = f ? false : preShut.includes(dirs[[...box.querySelectorAll('.prin')].indexOf(n)].id); };
        const q = el('input', { type: 'search', className: 'prq', placeholder: 'Поиск по имени и тексту', ariaLabel: 'Поиск пресета', value: was ? was.value : '', on: { input: seek } });
        const say = preSay && el('div', { className: 'hint wsay', role: 'status' }, preSay.text, preSay.undo && el('button', { type: 'button', className: 'btn', textContent: 'Вернуть', on: { click: preSay.undo } }), preSay.more && el('button', { type: 'button', className: 'btn', textContent: 'Добавить слова лор', title: preSay.more.title, on: { click: preSay.more.run } }));
        const c = card('pre', 'Пресеты', [icon('plus', 'Сохранить текущий промпт', () => preNew())], say, list.length > 7 && q, list.length + dirs.length > 0 ? box : el('div', { className: 'hint', textContent: 'Сохрани промпт плюсиком, и он будет включаться одним нажатием. А если сначала выделить в промпте кусок, сохранится только он.' }),
            bits.length > 0 && el('div', { className: 'prb' }, el('h3', { textContent: 'Кусочки' }), icon('pen', preBits ? 'Закончить правку' : 'Править кусочки', () => { preBits = !preBits; put('pre'); }, 'mini' + (preBits ? ' on' : ''))),
            bits.length > 0 && el('div', { className: 'bar2' }, bits.map((b) => { const on = !preBits && U.prompt.includes(b.text); return el('button', { type: 'button', className: 'pill bit' + (on ? ' on' : '') + (preBits ? ' edit' : ''), title: preBits ? 'Править: ' + b.text : b.text, ariaPressed: on, on: { click: () => (preBits ? promptRoom(b) : bitToggle(b)) } }, preBits ? '✎ ' : on ? '' : '+ ', b.name); })),
            list.length + bits.length > 0 && st !== 'ok' && el('div', { className: 'hint' }, st === 'err' ? 'Общее хранилище не ответило: ' + Pre.why() + '. Пресеты пока только в этом браузере. ' : 'Пресеты только в этом браузере. С паролем от превью они появятся на всех устройствах. ', el('button', { type: 'button', className: 'btn', textContent: st === 'err' ? 'Ещё раз' : 'Ввести пароль', on: { click: () => (st === 'err' ? Pre.sync() : settings()) } })));
        if (q.value) seek(); queueMicrotask(() => { box.scrollTop = top; }); return c;
    }
    // Имя, вид, папка и что запоминать: общая часть нового пресета и вкладки «Пресет» в большом режиме
    function preForm(w, redo = () => {}) {
        const name = el('input', { type: 'text', value: w.name, maxLength: 80, ariaLabel: 'Название', on: { input: () => { w.name = name.value; } } });
        const kinds = el('div', { className: 'bar2' }, [['full', 'Целый промпт'], ['bit', 'Кусочек']].map(([k, t]) => el('button', { type: 'button', className: 'pill' + (w.kind === k ? ' on' : ''), textContent: t, ariaPressed: w.kind === k, on: { click: () => { w.kind = k; redo(k); } } })));
        const dir = el('select', { ariaLabel: 'Папка', on: { change: async () => { if (dir.value !== '+') { w.dir = dir.value; return; } const d = { id: Pre.id(), kind: 'dir', name: 'Новая папка', hue: Object.keys(HUES).find((h) => !Pre.list('dir').some((x) => x.hue === h)) || 'sand' }; try { await Pre.put(d); w.dir = d.id; } catch { /* останется без папки */ } fill(); preDir(d, fill); } } });
        const fill = () => { dir.replaceChildren(el('option', { value: '', textContent: 'Без папки' }), ...Pre.list('dir').map((d) => el('option', { value: d.id, textContent: d.name })), el('option', { value: '+', textContent: '+ Новая папка' })); dir.value = Pre.get(w.dir) ? w.dir : ''; }; fill();
        const tick = (on, text, title, fn, again) => el('div', { className: 'prt' }, el('label', { className: 'check', title }, el('input', { type: 'checkbox', checked: on, on: { change: (e) => { fn(e.target.checked); redo(); } } }), el('span', { textContent: text })), again && el('button', { type: 'button', className: 'btn', textContent: 'Взять текущие', on: { click: () => { again(); redo(); } } }));
        const ln = lorasNow(), sz = [U.width, U.height], same = w.loras && loraSig(w.loras) === loraSig(ln), sameS = w.size && w.size.join() === sz.join(), names = (a) => (a.length ? a.map((l) => `${l.name} ${l.weight}`).join(', ') : 'все выключить');
        return [field('Название', name), kinds, w.kind === 'full' && field('Папка', dir), w.kind === 'full' && tick(!!w.loras, 'И лоры: ' + names(w.loras || ln), 'Включит эти лоры с их силой, остальные выключит', (v) => { w.loras = v ? ln : null; }, w.loras && !same && (() => { w.loras = ln; })),
            w.kind === 'full' && tick(!!w.size, 'И размер: ' + (w.size || sz).join('×'), 'Поставит этот размер', (v) => { w.size = v ? sz : null; }, w.size && !sameS && (() => { w.size = sz; }))].filter(Boolean);
    }
    function preNew(from) {
        const all = area().value.trim(), sel = caret && !from ? area().value.slice(caret[0], caret[1]).trim() : '', auto = (s) => (s.match(/[^\s,.]+/gu) || []).slice(0, 4).join(' ').slice(0, 40);
        const w = { id: Pre.id(), kind: sel.length > 2 && sel !== all ? 'bit' : 'full', name: '', text: '', neg: U.cfg > 1 ? U.negative : '', loras: from && from.loras ? lorasNow() : null, size: from && from.size ? [U.width, U.height] : null, dir: from ? from.dir : '', old: [] };
        const text = el('textarea', { rows: 6, spellcheck: false, ariaLabel: 'Текст', on: { input: () => { w.text = text.value; } } }), box = el('div', { className: 'dbody' }), bad = el('div', { className: 'hint', role: 'status' });
        const pick = () => { const was = w.name; w.text = text.value = w.kind === 'bit' && sel ? sel : all; if (!was || was === pick.auto) { w.name = pick.auto = from ? from.name + ' 2' : auto(w.text); } }; pick();
        const form = (k) => { if (k) pick(); box.replaceChildren(...preForm(w, form), field('Текст', text), bad, el('div', { className: 'bar2' }, el('button', { type: 'button', className: 'btn main1', textContent: 'Сохранить', on: { click: save1 } }), el('button', { type: 'button', className: 'btn', textContent: 'Отмена', on: { click: () => d.close() } }))); };
        async function save1() {
            w.text = w.text.trim(); w.name = w.name.trim() || auto(w.text) || 'Без имени'; if (!w.text) { bad.textContent = 'Текст пустой, сохранять нечего'; return; }
            if (w.kind === 'bit') Object.assign(w, { loras: null, size: null, neg: '', dir: '' });
            d.close(); await preDo(() => Pre.put(w), { text: `Сохранил «${w.name}». ` }); if (w.kind === 'full' && Pre.get(w.id) && evenly(w.text) === evenly(U.prompt)) { preId = w.id; mem.set('pre', preId); put('pre'); }
        }
        const d = dialog('Новый пресет', 'about wdlg', box); d.addEventListener('keydown', (e) => e.stopPropagation()); form(); const n = box.querySelector('input[type=text]'); n.focus(); n.select();
    }
    function preDir(d0, then = () => {}) {
        let d = Pre.get(d0.id) || d0, sure = false; const put1 = (o) => { d = { ...d, ...o }; Pre.put(d).then(then, (e) => { preSay = { text: 'Не получилось: ' + e.message }; put('pre'); }); };
        const name = el('input', { type: 'text', value: d.name, maxLength: 40, ariaLabel: 'Название', on: { change: () => { if (name.value.trim()) put1({ name: name.value.trim() }); } } }), hues = el('div', { className: 'hues' });
        const drawHues = () => hues.replaceChildren(...Object.entries(HUES).map(([h, t]) => el('button', { type: 'button', className: `hue g-${h}` + (d.hue === h ? ' on' : ''), title: t, ariaLabel: t, ariaPressed: d.hue === h, innerHTML: '<i></i>', on: { click: () => { put1({ hue: h }); drawHues(); } } }))); drawHues();
        const del = el('button', { type: 'button', className: 'btn stop', textContent: 'Удалить папку', on: { click: () => { if (!sure) { sure = true; del.textContent = 'Точно? Пресеты останутся'; return; } w.close(); Pre.drop(d.id).then(then, () => {}); } } });
        const w = dialog('Папка пресетов', 'about wdlg', el('div', { className: 'dbody' }, field('Название', name), el('h3', { textContent: 'Цвет' }), hues, el('div', { className: 'bar2' }, el('button', { type: 'button', className: 'btn go1', textContent: 'Готово', on: { click: () => w.close() } }), del)));
        w.addEventListener('keydown', (e) => e.stopPropagation()); name.focus(); name.select();
    }
    Pre.onchange(() => { if (cards.pre) put('pre'); });

    // ───── промпт: растёт с текстом, верхний край тянется, рядом большой режим редактирования ─────
    const wordsIn = (t) => (t.match(/[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu) || []).length, plural = (n) => n.toLocaleString('ru') + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'слово' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'слова' : 'слов');
    const counted = () => { const n = wordsIn($('prompt').value); $('pcount').textContent = n ? plural(n) : ''; };
    const tall = (h, keep) => { const v = h ? Math.round(Math.max(76, Math.min(h, innerHeight * 0.6))) : 0; $('prompt').classList.toggle('tall', !!v); $('prompt').style.setProperty('--ph', v + 'px'); if (keep) mem.set('ph', v); };
    {
        tall(mem.get('ph', 0)); addEventListener('resize', () => tall(mem.get('ph', 0)));
        const s = $('ptop');
        s.addEventListener('pointerdown', (e) => {
            if (e.button) return;
            e.preventDefault(); s.setPointerCapture(e.pointerId); s.classList.add('on');
            const y0 = e.clientY, h0 = $('prompt').offsetHeight; let h = 0;
            const move = (x) => { if (x.clientY !== y0 || h) tall(h = Math.max(1, h0 + y0 - x.clientY)); };
            const end = () => { s.classList.remove('on'); s.removeEventListener('pointermove', move); s.removeEventListener('pointerup', end); s.removeEventListener('pointercancel', end); if (h) tall(h, true); };
            s.addEventListener('pointermove', move); s.addEventListener('pointerup', end); s.addEventListener('pointercancel', end);
        });
        s.addEventListener('dblclick', () => tall(0, true));
        s.addEventListener('keydown', (e) => { const d = { ArrowUp: 24, ArrowDown: -24 }[e.key]; if (d) { e.preventDefault(); tall($('prompt').offsetHeight + d, true); } });
    }
    const chunks = (t) => [...t.matchAll(/[^\n]+?(?:[.!?]+(?=\s|$)|(?=\n|$))/g)].map((m) => { const s = m[0].trim(); return { s, at: m.index + m[0].indexOf(s) }; }).filter((c) => c.s);
    const said = new Map();                                                        // предложение → перевод, пока открыта страница: второй раз знаки не тратим
    // подсветка одна на окошко и большой режим: под прозрачным полем лежит тот же текст, но цветной. r = места, занятые поиском
    function tint(v, r = []) {
        const free = (a, b) => !r.some(([x, y]) => a < y && b > x);
        const mark = (re, cls) => { for (const m of v.matchAll(re)) { const b = m.index + m[0].length; if (m[0] && free(m.index, b)) r.push([m.index, b, typeof cls === 'function' ? cls(m) : cls]); } };
        mark(/__((?:(?!__)[\p{L}\p{N} .\-_/]){1,80}?)__/gu, (m) => (Wild.find(m[1]) ? 'wc' : 'lost'));
        const w = [...new Set(U.loras.filter((l) => l.on).flatMap(wordsOf))].filter(Boolean).sort((a, b) => b.length - a.length);
        if (w.length) mark(new RegExp(w.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g'), 'lw1');
        mark(/[{}|]/g, 'br');
        r.sort((a, b) => a[0] - b[0]); const out = []; let i = 0;
        for (const [a, b, c] of r) { out.push(v.slice(i, a), el('span', { className: c, textContent: v.slice(a, b) })); i = b; }
        return [...out, v.slice(i) + '\n'];
    }
    function tintPrompt() { $('punder').replaceChildren(...tint($('prompt').value)); $('punder').scrollTop = $('prompt').scrollTop; }
    $('prompt').addEventListener('scroll', () => { $('punder').scrollTop = $('prompt').scrollTop; }, { passive: true });
    new ResizeObserver(() => { $('punder').scrollTop = $('prompt').scrollTop; }).observe($('prompt'));
    Wild.onchange(tintPrompt);
    let promptOpen = false;
    function promptRoom(p) {                                                       // p = пресет: правим его, а не текущий промпт
        if (promptOpen) return; promptOpen = true;
        const w = p && structuredClone(p), caret0 = caret; if (w) { areaNow = el('textarea', { value: w.text }); caret = null; }
        const first = area().value, btn = (text, fn, cls = '', title = '') => el('button', { type: 'button', className: 'btn ' + cls, textContent: text, title, on: { click: fn } });
        const t = el('textarea', { value: first, spellcheck: false, ariaLabel: 'Промпт', placeholder: 'Что нарисовать? Пиши обычными фразами, можно по-русски и перевести' }), under = el('pre', { ariaHidden: 'true' }), sheet = el('div', { className: 'pe' }, el('div', { className: 'pin' }, under, t));
        const pane = el('div', { className: 'ptab' }), tabs = el('div', { className: 'bar2 ptabs' }), count = el('span', { className: 'hint' }), msg = el('div', { className: 'hint pmsg', role: 'status' });
        const q = el('input', { type: 'text', placeholder: 'Что найти', ariaLabel: 'Что найти' }), to = el('input', { type: 'text', placeholder: 'На что заменить', ariaLabel: 'На что заменить' }), qn = el('span', { className: 'hint' });
        let tab = w ? 'pre' : mem.get('ptab', 'put'), wait = 0, whole = true;
        const hits = () => { const f = q.value.toLowerCase(), l = t.value.toLowerCase(), a = []; if (f && tab === 'swap') for (let i = l.indexOf(f); i >= 0; i = l.indexOf(f, i + f.length)) if (!whole || !(glued(l, i) || glued(l, i + f.length))) a.push([i, i + f.length, 'hit']); return a; };
        const glued = (s, i) => i > 0 && i < s.length && /[\p{L}\p{N}]{2}/u.test(s.slice(i - 1, i + 1));       // место внутри слова: «light» в «slightly»

        // подсветка: под прозрачным полем лежит тот же текст, но цветной
        function paintText() {
            under.replaceChildren(...tint(t.value, hits()));
        }
        function place(at) {                                                       // показать место в тексте
            let n = at; const w = document.createTreeWalker(under, NodeFilter.SHOW_TEXT);
            for (let x = w.nextNode(); x; x = w.nextNode()) { if (n <= x.length) { const g = document.createRange(); g.setStart(x, n); g.setEnd(x, n); const r = g.getBoundingClientRect(), b = sheet.getBoundingClientRect(); if (r.top < b.top + 20 || r.bottom > b.bottom - 20) sheet.scrollTop += r.top - b.top - b.height / 3; return; } n -= x.length; }
        }
        const pick = (a, b) => { t.focus({ preventScroll: true }); t.setSelectionRange(a, b); place(a); };
        function type(a, b, s) {                                                   // правка через сам браузер: работает его обычное Ctrl+Z
            const top = sheet.scrollTop; t.focus({ preventScroll: true }); t.setSelectionRange(a, b);
            if (t.value.slice(a, b) !== s && !document.execCommand(s ? 'insertText' : 'delete', false, s)) { t.setRangeText(s, a, b, 'end'); t.dispatchEvent(new Event('input')); }
            sheet.scrollTop = top;
        }
        function pull2(v) {                                                        // промпт поменяли кнопкой: вносим только разницу
            const o = t.value; if (v === o) return; let a = 0, z = 0;
            while (a < o.length && a < v.length && o[a] === v[a]) a++;
            while (z < o.length - a && z < v.length - a && o[o.length - 1 - z] === v[v.length - 1 - z]) z++;
            type(a, o.length - z, v.slice(a, v.length - z)); place(t.selectionEnd);
        }
        async function toEnglish() {
            const v = t.value, a0 = t.selectionStart, b0 = t.selectionEnd, sel = a0 !== b0 && RUS.test(v.slice(a0, b0)), part = (sel ? [{ s: v.slice(a0, b0).trim(), at: a0 + v.slice(a0, b0).search(/\S/) }] : chunks(v)).filter((c) => RUS.test(c.s));
            if (!part.length) return; msg.textContent = 'Перевожу…';
            try {
                const out = await Wild.translate(part.map((c) => c.s), 'EN-US', null, false);
                if (t.value !== v) { msg.textContent = 'Текст поменялся, пока шёл перевод. Нажми ещё раз.'; return; }
                let r = v; for (let i = part.length - 1; i >= 0; i--) { r = r.slice(0, part[i].at) + out[i] + r.slice(part[i].at + part[i].s.length); said.set(out[i], part[i].s); }
                pull2(r); msg.textContent = 'Перевёл на английский. Ctrl+Z вернёт русский.';
            } catch (e) { msg.textContent = 'Не получилось: ' + e.message; }
        }
        const unsaid = () => [...new Set(chunks(t.value).map((c) => c.s).filter((s) => !RUS.test(s) && !said.has(s)))];
        async function toRussian() {
            const list = unsaid(); if (!list.length) return; msg.textContent = 'Перевожу…';
            try { const out = await Wild.translate(list, 'RU', null, false); out.forEach((r, i) => said.set(list[i], r)); msg.textContent = ''; } catch (e) { msg.textContent = 'Не получилось: ' + e.message; }
            if (d.isConnected) side1();
        }
        function change(all) {
            const h = hits(); if (!h.length) return;
            if (all) { let v = t.value; for (const [a, b] of h.reverse()) v = v.slice(0, a) + to.value + v.slice(b); pull2(v); msg.textContent = `Заменил: ${h.length}.`; return; }
            const cur = h.find(([a, b]) => a === t.selectionStart && b === t.selectionEnd); if (!cur) { next(); return; }
            type(cur[0], cur[1], to.value); next();
        }
        function next() { const h = hits(), n = h.find(([a]) => a >= t.selectionEnd) || h[0]; if (n) pick(n[0], n[1]); }

        function side1() {
            const names = { ...(w && { pre: 'Пресет' }), put: 'Вставить', say: 'Перевод', swap: 'Замена' };
            tabs.replaceChildren(...Object.keys(names).map((k) => el('button', { type: 'button', className: 'pill' + (tab === k ? ' on' : ''), textContent: names[k], ariaPressed: tab === k, on: { click: () => { tab = tab === k && innerWidth <= 860 ? '' : k; if (tab !== 'pre') mem.set('ptab', tab || 'put'); msg.textContent = ''; side1(); paintText(); if (tab === 'swap') q.focus(); } } })));
            pane.hidden = !tab; const top = pane.scrollTop;
            if (tab === 'pre') {
                const old = (w.old || []).map((v) => el('button', { type: 'button', className: 'psaid', title: 'Вернуть эту версию', on: { click: () => { pull2(v.text); w.loras = v.loras; w.size = v.size; side1(); } } }, el('small', { textContent: new Date(v.at).toLocaleString('ru', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ', ' + plural(wordsIn(v.text)) }), el('span', { textContent: v.text.slice(0, 90) + (v.text.length > 90 ? '…' : '') })));
                const del = btn('Удалить пресет', () => { if (del.textContent !== 'Точно удалить?') { del.textContent = 'Точно удалить?'; return; } dead = true; d.close(); preDrop(p); }, 'stop');
                pane.replaceChildren(...preForm(w, side1), ...(old.length ? [el('h3', { textContent: 'Прошлые версии' }), ...old] : []), el('div', { className: 'bar2' }, del));
            } else if (tab === 'put') {
                const bits = Pre.list('bit').filter((b) => !w || b.id !== w.id), list = Wild.list(), ls = U.loras.filter((l) => l.on && wordsOf(l).length);
                pane.replaceChildren(el('h3', { textContent: 'Вайлдкарды' }), list.length ? el('div', { className: 'bar2 keepf' }, list.map((x) => { const b = el('button', { type: 'button', className: 'pill wn' + (inPrompt(x) ? ' on' : ''), textContent: x.name, title: inPrompt(x) ? 'Убрать из промпта' : 'Вставить туда, где курсор', on: { click: () => wildToggle(x) } }); b.dataset.w = x.name; return b; })) : el('div', { className: 'hint', textContent: 'Списков пока нет' }),
                    el('h3', { textContent: 'Слова включённых лор' }), ...(ls.length ? ls.map((l) => el('div', { className: 'keepf' }, el('div', { className: 'hint', textContent: l.name }), el('div', { className: 'bar2' }, wordsOf(l).map((w) => wordBtn(w, l))))) : [el('div', { className: 'hint', textContent: 'У включённых лор слов нет' })]), ...(bits.length ? [el('h3', { textContent: 'Кусочки' }), el('div', { className: 'bar2 keepf' }, bits.map((b) => { const n = el('button', { type: 'button', className: 'pill' + (hasBit(b) ? ' on' : ''), title: b.text, textContent: b.name, on: { click: () => { bitToggle(b); n.classList.toggle('on', hasBit(b)); } } }); return n; }))] : []));
            } else if (tab === 'say') {
                const list = chunks(t.value), left = unsaid().length;
                pane.replaceChildren(el('div', { className: 'bar2' }, btn(left ? (list.length > left ? `Перевести новое: ${left}` : 'Показать по-русски') : 'Всё переведено', toRussian, left ? 'go1' : ''), RUS.test(t.value) ? btn('Русское на английский', toEnglish, '', 'Выделенный кусок или всё русское в промпте') : ''),
                    ...list.map((c) => { const ru = RUS.test(c.s) ? c.s : said.get(c.s); return el('button', { type: 'button', className: 'psaid' + (ru ? '' : ' no'), textContent: ru || c.s, title: 'Показать это место в промпте', on: { click: () => { const k = t.value.indexOf(c.s, Math.max(0, c.at - 5)); pick(k < 0 ? c.at : k, (k < 0 ? c.at : k) + c.s.length); } } }); }),
                    el('div', { className: 'hint', textContent: 'Нажми на фразу, и она выделится в промпте. Текст уходит в DeepL только по кнопке.' }));
            } else if (tab === 'swap') { pane.replaceChildren(q, to, el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: whole, on: { change: (e) => { whole = e.target.checked; seen(); } } }), 'Только целые слова'), qn, el('div', { className: 'bar2' }, btn('Дальше', next), btn('Заменить', () => change(false)), btn('Заменить все', () => change(true), 'go1'))); tell(); }
            else pane.replaceChildren();
            pane.scrollTop = top;
        }
        const tell = () => { qn.textContent = q.value ? `Найдено: ${hits().length}` : 'Большие и маленькие буквы не важны'; };
        const seen = () => { paintText(); count.textContent = `${plural(wordsIn(t.value))}, ${t.value.length.toLocaleString('ru')} зн.`; undo.hidden = t.value === first; if (tab === 'swap') tell(); };
        t.addEventListener('input', () => { write(t.value); seen(); clearTimeout(wait); wait = setTimeout(() => { if (tab === 'say' && d.isConnected) side1(); }, 400); });
        q.addEventListener('input', seen); q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); next(); q.focus(); } });
        for (const n of ['keyup', 'pointerup', 'input', 'blur', 'select']) t.addEventListener(n, () => { caret = [t.selectionStart, t.selectionEnd]; });
        pane.addEventListener('pointerdown', (e) => { if (e.target.closest('.keepf button')) e.preventDefault(); });      // курсор остаётся в тексте
        pane.addEventListener('click', (e) => { if (e.target.closest('.keepf')) pull2(area().value); });
        const undo = btn('Вернуть как было', () => pull2(first)), draw = () => { d.close(); if (w) { const x = Pre.get(w.id); if (x) { if (x.kind === 'bit') { if (!hasBit(x)) bitToggle(x); } else preUse(x); } } else if (!$('gen').disabled) generate(); };
        let dead = false;
        const d = dialog(w ? (w.kind === 'bit' ? 'Кусочек: ' : 'Пресет: ') + w.name : 'Промпт', 'predlg', el('div', { className: 'proom' }, sheet, el('div', { className: 'pside' }, tabs, pane, msg)), el('div', { className: 'pfoot' }, count, undo, !w && btn('В пресеты', () => preNew(), '', 'Сохранить весь промпт или выделенный кусок'), btn('Готово', () => d.close(), '', 'Всё уже сохранено'), el('button', { type: 'button', className: 'gen', textContent: w ? 'Применить' : 'Создать', title: 'Ctrl+Enter', on: { click: draw } })));
        d.addEventListener('keydown', (e) => { e.stopPropagation(); if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); draw(); } if ((e.ctrlKey || e.metaKey) && e.code === 'KeyE') { e.preventDefault(); d.close(); } if ((e.ctrlKey || e.metaKey) && e.code === 'KeyF') { e.preventDefault(); tab = 'swap'; side1(); paintText(); q.focus(); q.select(); } });
        const off = Wild.onchange(() => { if (tab === 'put') side1(); paintText(); });
        d.addEventListener('close', () => { done(); if (!w) area().setSelectionRange(t.selectionStart, t.selectionEnd); });
        const shut = d.close.bind(d); d.close = () => { if (d.open) done(); shut(); }; d.addEventListener('cancel', (e) => { if (e.target === d) done(); });
        function done() {                                                          // пресет сохраняется сам, прошлая версия остаётся внутри
            if (!promptOpen) return; promptOpen = false; off(); clearTimeout(wait);
            if (!w) return;
            areaNow = $('prompt'); caret = caret0; words(); wildMarks(); if (dead) return;
            const n = { ...w, name: w.name.trim() || p.name, text: t.value.trim() || p.text, ...(w.kind === 'bit' && { loras: null, size: null, dir: '' }) }, key = (x) => JSON.stringify([x.text, x.loras || null, x.size || null]);
            if (key(n) !== key(p)) n.old = preStash(p); if (key(n) !== key(p) || n.name !== p.name || n.kind !== p.kind || (n.dir || '') !== (p.dir || '')) preDo(() => Pre.put(n), { text: `Сохранил «${n.name}». ` });
        }
        side1(); seen(); const at = caret || [first.length, first.length]; pick(Math.min(at[0], first.length), Math.min(at[1], first.length));
    }
    $('pbig').innerHTML = svg('full') + '<span>Развернуть</span>'; $('pbig').onclick = () => promptRoom();
    document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.code === 'KeyE' && !document.querySelector('dialog[open]')) { e.preventDefault(); promptRoom(); } });

    async function wildDo(fn, say) { try { await fn(); wildSay = say; } catch (e) { wildSay = { text: 'Не получилось: ' + e.message }; } put('wild'); }
    async function wildLoad(files) {
        if (!files.length) return;
        let say = null;
        await wildDo(async () => {
            const r = await Wild.load(files), t = [r.fresh && 'новых ' + r.fresh, r.upd && 'обновил ' + r.upd, r.same && 'без изменений ' + r.same].filter(Boolean).join(', ');
            say = { text: [t && 'Списки: ' + t + '.', ...r.bad.slice(0, 4), r.bad.length > 4 && `и ещё ${r.bad.length - 4}`].filter(Boolean).join(' ') + ' ', undo: r.fresh + r.upd > 0 && (() => wildDo(r.undo, null)) };
        }); wildSay = say || wildSay; setFold('wild', false); put('wild');
    }
    function wildFiles() { const i = el('input', { type: 'file', multiple: true, accept: '.txt,.json,text/plain,application/json', on: { change: () => wildLoad([...i.files]) } }); i.click(); }
    function wildTry() { try { const r = dice(area().value, 1); wildSeen = r ? r.prompts[0] : 'В промпте пока нет вайлдкардов: нажми на имя списка или напиши {red|blue}.'; } catch (e) { wildSeen = e.message[0].toUpperCase() + e.message.slice(1); } put('wild'); }
    function giveFile(name, text) { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/plain' })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
    function drew(s) {                                                             // что выпало у открытой картинки, и как повторить этот промпт
        const n = $('drew'), ok = !!(s && s.prompt); n.hidden = !ok; if (!ok) return;
        const took = wildPut && area().value === wildPut.now && wildPut.now === s.prompt;
        n.firstChild.textContent = 'Выпало: ' + ((s.picks || []).join(' · ') || s.prompt); n.firstChild.title = s.prompt;
        n.lastChild.textContent = took ? 'Вернуть с вайлдкардами' : 'Взять этот промпт'; n.lastChild.title = took ? '' : 'Поставить готовый промпт, без вайлдкардов';
        n.lastChild.onclick = () => { if (took) { write(wildPut.was); wildPut = null; } else { wildPut = { was: area().value, now: s.prompt }; write(s.prompt); } drew(s); };
    }
    Wild.onchange(() => { if (cards.wild) put('wild'); });
    addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });      // мимо карточки тоже можно: иначе браузер откроет файл вместо страницы
    addEventListener('drop', (e) => { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); const f = [...e.dataTransfer.files], im = f.find((x) => x.type.startsWith('image/')), rest = f.filter((x) => !x.type.startsWith('image/')); if (im) upTake(im, im.name); wildLoad(rest); });

    async function generate() {
        oops(); U.prompt = $('prompt').value; U.negative = $('negative').value; save();
        $('gen').disabled = true;
        try {
            const W = dice(U.prompt, U.count), neg = U.cfg > 1 && dice(U.negative, 1);
            const r = await call('generate', { ...U, ...(neg && { negative: neg.prompts[0] }), ...(W && { prompts: W.prompts, picks: W.picks }) });
            if (W) moveOn(W.pos);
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
                if (S.far[U.te] || S.far[U.vae]) call('state').then((d) => { S = d; settle(); put('model'); }, () => {});      // энкодер или VAE могли докачаться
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
    let album = null;                                                              // свои превью лоры на весь экран: { list: [{ url, w, h, file }], at }
    async function photos(urls, at, name) {
        const file = (name.replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '') || 'lora').slice(0, 60);
        const list = await Promise.all(urls.map(async (url, i) => { const im = new Image(); im.src = url; await im.decode(); return { url, w: im.naturalWidth, h: im.naturalHeight, file: `${file}_${i + 1}.jpg` }; }));
        album = { list, at, name }; Z.key = ''; $('lb').showModal(); $('lb').focus(); zoomShow();
    }
    function myShots(model, name) {                                                // блок «Мои превью» для окна лоры в «Коллекциях»; пусто = не виден
        const box = el('div', { className: 'myshots', hidden: true }), urls = []; let gone = false;
        box.done = () => { gone = true; for (const u of urls) URL.revokeObjectURL(u); };
        (async () => {
            await Keep.ready;
            const set = Keep.state() === 'open' ? await Keep.read(model) : null;
            if (gone || !set || !set.parts.length) return;
            urls.push(...set.parts.map((p) => Keep.url(p)));
            box.append(el('h4', { textContent: 'Мои превью' }), el('div', {}, urls.map((u, i) => el('button', { type: 'button', title: 'Открыть на весь экран', ariaLabel: `Моё превью ${i + 1}, открыть на весь экран`, on: { click: () => photos(urls, i, name) } }, el('img', { src: u, alt: '', className: set.adult ? 'adult' : '' })))));
            box.hidden = false;
        })().catch((e) => { box.append(el('div', { className: 'hint', textContent: 'Мои превью не открылись: ' + e.message })); box.hidden = false; });
        return box;
    }
    function zoomShow() {
        if (album) {
            const a = album.list[album.at], im = $('lbimg');
            $('lbinfo').textContent = [album.list.length > 1 && `${album.at + 1} из ${album.list.length}`, album.name].filter(Boolean).join(' · '); $('lbprev').disabled = !album.at; $('lbnext').disabled = album.at >= album.list.length - 1;
            Object.assign(Z, { key: a.url, w: a.w, h: a.h }); im.width = a.w; im.height = a.h; im.style.backgroundImage = ''; im.src = a.url; $('lbdl').href = a.url; $('lbdl').download = a.file; savedMark($('lbdl')); zAll();
            return;
        }
        const s = opened(), im = $('lbimg');
        $('lbinfo').textContent = [$('info').textContent, ...(s.picks || [])].join(' · '); $('lbprev').disabled = $('prev').disabled; $('lbnext').disabled = $('next').disabled;
        if (Z.key === s.key) return;
        Object.assign(Z, { key: s.key, w: s.w || 1024, h: s.h || 1024 });
        im.width = Z.w; im.height = Z.h; im.style.backgroundImage = `url(api/thumb/${s.key})`; im.src = 'api/image/' + s.key;      // пока грузится большая, видна миниатюра
        $('lbdl').href = im.src; $('lbdl').download = s.file; savedMark($('lbdl'));
        zAll();
    }
    function zoom() {
        const lb = $('lb'), touch = new Map(); let from = null, moved = false;
        const flip = (d) => { if (!album) step(d); else if (album.list[album.at + d]) { album.at += d; zoomShow(); } };
        const start = () => { if (!opened()) return; album = null; Z.key = ''; lb.showModal(); lb.focus(); zoomShow(); };
        $('img').onclick = $('full').onclick = start; $('full').innerHTML = svg('full');
        $('lbx').innerHTML = svg('x'); $('lbdl').innerHTML = svg('down'); $('lbprev').innerHTML = svg('left'); $('lbnext').innerHTML = svg('right');
        $('lbx').onclick = () => lb.close(); $('lbfit').onclick = zAll; $('lbone').onclick = () => zOne(); $('lbprev').onclick = () => flip(-1); $('lbnext').onclick = () => flip(1);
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
            if (e.type === 'pointerup' && from.swipe && Math.abs(d) > 60 && Math.abs(d) > Math.abs(e.clientY - from.y)) flip(d < 0 ? 1 : -1);
        };
        lb.addEventListener('pointerup', end); lb.addEventListener('pointercancel', end);
        lb.addEventListener('close', () => { touch.clear(); album = null; });
        lb.addEventListener('dblclick', (e) => { if (e.target.closest('button, a')) return; if (zoomed()) zAll(); else if (zFit() * devicePixelRatio < 0.95) zOne(e.clientX, e.clientY); else zTo(e.clientX, e.clientY, Z.k * 2.5); });
        lb.addEventListener('keydown', (e) => {
            const f = { ArrowLeft: () => flip(-1), ArrowRight: () => flip(1), 0: zAll, 1: () => zOne(), '+': () => zTo(innerWidth / 2, innerHeight / 2, Z.k * 1.25), '=': () => zTo(innerWidth / 2, innerHeight / 2, Z.k * 1.25), '-': () => zTo(innerWidth / 2, innerHeight / 2, Z.k / 1.25) }[e.key];
            if (f && !e.ctrlKey && !e.metaKey) { e.preventDefault(); f(); }
        });
    }
    async function past() {
        try { const all = (await call('runs')).runs; live = all.filter((r) => !r.done).map((r) => ({ ...r, seen: -1 })); runs = all.filter((r) => r.done).reverse(); } catch { runs = []; }
    }
    async function boot() {
        try { S = await call('state'); } catch (e) { link(false); setTimeout(boot, 3000); return; }
        link(true); settle(); put('pre', 'model', 'loras', 'wild', 'sampling', 'size', 'seed', 'hires', 'up'); negative(); blur(blurred()); pull();
await past(); buttons(); show();                                           // страницу перезагрузили: запуски помнит Neo
        if (live.length) begin();
    }
    // ───── общие для всех устройств: свои слова, группы и список лор с силой ─────
    // Шифром в сейфе (keep.js), файл stack. Ключ → { at, v } или { at, gone }: w: слова модели, g: группа, p: где лежит модель, l: лора, go и lo порядок.
    // Галочки «включена», свёрнутость и ход ползунка у каждого браузера свои. Первая встреча (join) только складывает и ничего не удаляет.
    const share = mem.get('share', { joined: false, recs: {} }); let shareSay = '', shareBad = '', shareWait = 0, shareRun = Promise.resolve(), holding = false;
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), alive = (recs, p) => Object.keys(recs).filter((k) => k.startsWith(p) && !recs[k].gone);
    const loraRec = (l) => ({ model: l.model, version: l.version, name: l.name, vname: l.vname, img: l.img, words: l.words, paid: l.paid, weight: l.weight });
    const inOrder = (recs, what, p) => { const all = alive(recs, p), first = ((recs[what] || {}).v || []).map((x) => p + x).filter((k) => all.includes(k)); return [...first, ...all.filter((k) => !first.includes(k)).sort((a, b) => recs[a].at - recs[b].at || (a < b ? -1 : 1))].map((k) => k.slice(p.length)); };
    function shareNow() {
        const o = {};
        for (const k in own) if (own[k].length) o['w:' + k] = own[k];
        for (const g of groups) if (g.id) o['g:' + g.id] = { name: g.name, hue: g.hue };
        for (const k in place) o['p:' + k] = place[k];
        for (const l of U.loras) o['l:' + l.version] = loraRec(l);
        if (U.hf || share.recs.hf) o.hf = U.hf || '';                              // репо с лорами на HF
        return o;
    }
    const orders = () => [['go', 'g:', groups.filter((g) => g.id).map((g) => String(g.id))], ['lo', 'l:', [...new Set(U.loras.map((l) => String(l.version)))]]];
    function capture(quiet) {                                                      // что изменилось здесь: сразу в запись, чуть позже в сейф
        if (!share.joined) return;
        const now = shareNow(), r = share.recs, at = Date.now(); let hit = false;
        const stamp = (k, o) => { r[k] = { at: Math.max(at, (r[k] ? r[k].at : 0) + 1), ...o }; hit = true; };
        for (const k in now) if (!r[k] || r[k].gone || !same(r[k].v, now[k])) stamp(k, { v: JSON.parse(JSON.stringify(now[k])) });
        for (const p of ['w:', 'g:', 'p:', 'l:']) for (const k of alive(r, p)) if (!(k in now)) stamp(k, { gone: true });
        for (const [k, p, v] of orders()) if (!same(inOrder(r, k, p), v)) stamp(k, { v });
        if (hit) { mem.set('share', share); if (!quiet) { clearTimeout(shareWait); shareWait = setTimeout(shareSync, 2500); } }
    }
    function shareApply() {                                                        // запись → то, что на экране; объекты правим на месте, их держат строки списка
        const r = share.recs, before = JSON.stringify([shareNow(), orders()]);
        for (const k in own) delete own[k]; for (const k of alive(r, 'w:')) own[k.slice(2)] = [...r[k].v];
        for (const k in place) delete place[k]; for (const k of alive(r, 'p:')) place[k.slice(2)] = r[k].v;
        groups = [...inOrder(r, 'go', 'g:').map((id) => Object.assign(groups.find((g) => g.id === id) || { id, shut: false, muted: [] }, r['g:' + id].v)), groups.find((g) => !g.id)];
        U.loras = inOrder(r, 'lo', 'l:').map((v) => Object.assign(U.loras.find((l) => String(l.version) === v) || { on: false, used: [] }, structuredClone(r['l:' + v].v)));
        if (before === JSON.stringify([shareNow(), orders()])) return false;
        if (r.hf && r.hf.v !== (U.hf || '')) { U.hf = r.hf.v; hfClear(); }
        mem.set('words', own); keepGroups(); save(); return true;
    }
    function shareJoin(far) {                                                      // первая встреча этого браузера с общим списком
        mem.set('before-share', { loras: U.loras, groups, place, words: own });    // как было до слияния
        const n = U.loras.length, main = !/^(neo|trainer)/.test(location.hostname) && n > ((far.main || {}).v || 0), at = main ? Date.now() : 1;       // список с пода главный: его сила, порядок и группы
        for (const g of groups) {                                                  // такая же группа уже есть под другим номером: это одна группа
            const twin = g.id && !far['g:' + g.id] && alive(far, 'g:').find((k) => far[k].v.name.trim().toLowerCase() === g.name.trim().toLowerCase() && !groups.some((x) => 'g:' + x.id === k));
            if (twin) { for (const k in place) if (place[k] === g.id) place[k] = twin.slice(2); g.id = twin.slice(2); }
        }
        const now = shareNow(), r = {}, base = { g1: 'Персонажи', g2: 'Цвет', g3: 'Комплексные', g4: 'Одежда', g5: 'Эмоции' };
        for (const k in now) {
            const f = far[k], fresh = k.startsWith('g:') && base[k.slice(2)] === now[k].name && !Object.values(place).includes(k.slice(2));      // группа из коробки: чужая правка важнее
            r[k] = { at: fresh ? 0 : f && f.gone ? Date.now() : at, v: now[k] };
            if (k.startsWith('w:') && f && !f.gone) r[k] = { at: Math.max(Date.now(), f.at + 1), v: [...new Set(main ? [...now[k], ...f.v] : [...f.v, ...now[k]])] };
        }
        for (const [k, , v] of orders()) r[k] = { at: k === 'go' && same(v, Object.keys(base)) ? 0 : v.length ? at : 0, v };
        if (main) r.main = { at, v: n };
        share.recs = JSON.parse(JSON.stringify(r)); share.joined = true;
    }
    const mix = (a, b) => { const o = { ...a }; for (const k in b) if (!o[k] || b[k].at >= o[k].at) o[k] = b[k]; return o; };
    const recPrint = (r) => JSON.stringify(Object.keys(r).sort().map((k) => [k, r[k]])), zip = async (bytes, s) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer());
    const shareSync = () => (shareRun = shareRun.then(async () => {
        await Keep.ready;
        const was = shareBad; let redo = false;
        if (Keep.state() !== 'open') shareBad = 'local';
        else try {
            await Keep.fresh();
            const raw = await Keep.raw('stack'), far = raw ? JSON.parse(new TextDecoder().decode(await zip(raw, new DecompressionStream('gzip')))) : {};
            while (holding || document.querySelector('.lora.drag')) await new Promise((r) => setTimeout(r, 400));      // не выдёргивать список из-под пальца
            const first = !share.joined, had = new Set(U.loras.map((l) => l.version));
            if (first) shareJoin(far); else capture(true);
            share.recs = mix(share.recs, far); mem.set('share', share); redo = shareApply();
            const add = U.loras.filter((l) => !had.has(l.version)).length;
            if (first && add) { shareSay = `Список лор теперь общий. С других устройств добавилось: ${add}, пока выключены.`; redo = true; }
            const now = recPrint(share.recs); if (now !== recPrint(far)) await Keep.raw('stack', await zip(new TextEncoder().encode(JSON.stringify(share.recs)), new CompressionStream('gzip')));
            shareBad = '';
        } catch (e) { shareBad = e.message; }
        if ((redo || was !== shareBad) && cards.loras) put('loras');
    }));
    const shareHint = () => (shareSay || (shareBad && U.loras.length) ? el('div', { className: 'hint' }, shareBad === 'local' ? 'Список, группы и твои слова только в этом браузере. С паролем от превью они появятся на всех устройствах. ' : shareBad ? 'Общий список сейчас недоступен: ' + shareBad + '. Правки сохранены здесь и уйдут позже. ' : shareSay + ' ',
        el('button', { type: 'button', className: 'btn', textContent: shareBad === 'local' ? 'Ввести пароль' : shareBad ? 'Ещё раз' : 'Понятно', on: { click: () => { if (shareBad === 'local') settings(); else if (shareBad) shareSync(); else { shareSay = ''; put('loras'); } } } })) : null);
    if (share.joined) {                                                            // запись новее экрана, если вкладок было две; о чём в ней ни слова, то новое и остаётся
        const now = shareNow(); for (const k in now) if (!share.recs[k]) share.recs[k] = { at: Date.now(), v: JSON.parse(JSON.stringify(now[k])) };
        shareApply();
    }
    { let st = ''; Keep.onchange(() => { const s = Keep.state(); if (s !== st) { st = s; shareSync(); } }); let last = Date.now();
        document.addEventListener('visibilitychange', () => { if (!document.hidden ? Date.now() - last > 20000 : share.joined) { last = Date.now(); clearTimeout(shareWait); shareSync(); } });
        addEventListener('pointerdown', () => { holding = true; }, true); for (const n of ['pointerup', 'pointercancel', 'dragend', 'blur']) addEventListener(n, () => { holding = false; }, true); }
    shareSync();

    $('imp').innerHTML = svg('wand'); $('cmp').innerHTML = svg('cmp'); $('cmp').onclick = () => { const s = opened(); if (s) compare(s); };
    $('imp').onclick = async () => { const s = opened(); if (!s) return; try { const r = await fetch('api/image/' + s.key); if (!r.ok) throw 0; const f = flow().find((x) => x.images.includes(s)); upTake(await r.blob(), 'из ленты', s.prompt || (f && f.prompt.length < 160 ? f.prompt : '')); } catch { oops('Эта картинка уже стёрлась на поде'); } };
    $('dl').innerHTML = svg('down'); $('face').innerHTML = svg('face'); $('face').onclick = () => { const s = opened(); if (s) toFace(s); }; $('prev').innerHTML = svg('left'); $('next').innerHTML = svg('right'); theme();
    $('prompt').value = U.prompt; $('negative').value = U.negative; counted(); tintPrompt();
    for (const k of ['prompt', 'negative']) {
        $(k).addEventListener('input', () => { U[k] = $(k).value; save(); if (k === 'prompt') { words(); wildMarks(); } });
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
