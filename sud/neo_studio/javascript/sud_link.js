// Кнопка «sud» в шапке обычного Neo, рядом с переключателем темы
onUiLoaded(function () {
    const a = document.createElement('a');
    a.id = 'sud-link'; a.href = 'sud/'; a.textContent = 'sud'; a.title = 'Открыть свой интерфейс /sud';
    document.body.appendChild(a);
});
