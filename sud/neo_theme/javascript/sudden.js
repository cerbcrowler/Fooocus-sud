// Кнопка ☀️/🌙: переключает Gruvbox без перезагрузки (промпт не теряется) и запоминает выбор в браузере.
(function () {
    const KEY = 'sudden-neo-theme';
    const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
    function apply(mode) {
        document.body.classList.toggle('dark', mode === 'dark');
        const u = new URL(location.href);          // чтобы ссылка и обновление страницы помнили режим
        if (u.searchParams.has('__theme') && u.searchParams.get('__theme') !== mode) {
            u.searchParams.set('__theme', mode);
            history.replaceState(history.state, '', u);
        }
        const b = document.getElementById('sudden-theme-toggle');
        if (b) {
            b.dataset.sic = mode === 'dark' ? 'sun' : 'moon';
            b.title = b.ariaLabel = mode === 'dark' ? 'Светлая тема' : 'Тёмная тема';
        }
    }
    onUiLoaded(function () {
        const b = document.createElement('button');
        b.id = 'sudden-theme-toggle';
        b.type = 'button';
        b.onclick = function () {
            const mode = document.body.classList.contains('dark') ? 'light' : 'dark';
            try { localStorage.setItem(KEY, mode); } catch { /* приватный режим */ }
            apply(mode);
        };
        document.body.appendChild(b);
        apply(saved() || (document.body.classList.contains('dark') ? 'dark' : 'light'));
    });
})();

// Эмодзи на кнопках → иконки Lucide. Текст кнопки не трогаем (Neo сам его читает и меняет), только ставим метку data-sic.
(function () {
    const { byText, byId } = window.suddenIcons;
    const WHERE = 'button, .label-wrap > .icon, .modalControls span, .modalPrev, .modalNext';
    function paint() {
        for (const el of gradioApp().querySelectorAll(WHERE)) {
            if (el.id === 'sudden-theme-toggle') continue;
            const text = el.childElementCount ? '' : el.textContent.replace(/\uFE0F/g, '').trim();
            let icon = Object.hasOwn(byText, text) ? byText[text] : null;
            if (icon) for (const [re, name] of byId) if (re.test(el.id)) { icon = name; break; }
            if (icon) { if (el.dataset.sic !== icon) el.dataset.sic = icon; }
            else if (el.dataset.sic) delete el.dataset.sic;
        }
    }
    onUiLoaded(paint);
    onAfterUiUpdate(paint);
})();

// Вкладка civitai: убираем эмодзи перед надписями («🧹 Clear results» → «Clear results»).
(function () {
    const LEAD = /^\s*(?:\p{Extended_Pictographic}\uFE0F?\s*|[✖]\s*)+(?=\S)/u;
    function strip() {
        const tab = document.getElementById('tab_civitai_interface_neo');
        if (!tab || !tab.offsetParent) return;
        for (const el of tab.querySelectorAll('button, h2, h3, strong, label span, .label-wrap span')) {
            if (el.closest('.civmodelcard, #civitai_preview_html, #local_preview_html')) continue;
            const n = [...el.childNodes].find(x => x.nodeType === 3 && x.data.trim());
            if (n && LEAD.test(n.data)) n.data = n.data.replace(LEAD, '');
        }
    }
    onUiLoaded(strip);
    onAfterUiUpdate(strip);
    onUiTabChange(strip);
})();
