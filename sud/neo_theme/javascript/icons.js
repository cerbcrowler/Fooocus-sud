// Какая иконка Lucide вместо какого символа. Поменял — запусти build-icons.mjs (он соберёт рисунки в style.css).
window.suddenIcons = {
    byText: {
        '🔄': 'refresh-cw', '↙': 'clipboard-paste', '🗑': 'trash', '📋': 'list-plus', '🌀': 'hourglass',
        '🖌': 'swatch-book', '📝': 'copy', '⇅': 'arrow-up-down', '⇄': 'arrow-left-right', '🎲': 'dices', '♻': 'recycle', '↺': 'rotate-ccw',
        '📂': 'folder-open', '💾': 'save', '🗃': 'file-archive', '🖼': 'image', '🎨': 'paintbrush', '📐': 'ruler', '✨': 'sparkles',
        '⛶': 'maximize-2', '➖': 'minimize-2', '✠': 'locate', '↩': 'undo-2', '↪': 'redo-2', '⤴': 'corner-right-up', '💥': 'zap', '📷': 'camera',
        '📒': 'list', '🔍': 'scan', '❔': 'circle-question-mark', '🔽': 'chevron-down', '🔼': 'chevron-up', '▼': 'chevron-down', '×': 'x',
        '⤡': 'zoom-in', '⊞': 'grid-2x2', '🖫': 'save', '🗆': 'eye', '❮': 'chevron-left', '❯': 'chevron-right',
    },
    byId: [   // уточнения, когда у одного символа разный смысл
        [/^resetButton_/, 'rotate-ccw'],
        [/^uploadButton_/, 'upload'],
        [/_send_to_extras$/, 'scaling'],
        [/_open_new_canvas_button$/, 'square-pen'],
        [/^sudden-theme-toggle-sun$/, 'sun'], [/^sudden-theme-toggle-moon$/, 'moon'],
    ],
};
