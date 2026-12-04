// src/statusbar.js — the bar at the bottom: name · cursor · characters · save state · language.
// Built once; update() changes only the text, so the language <select> keeps working
// while you type (rebuilding it every keystroke would close it while you're choosing).

import { LANGUAGES } from './editor/languages.js';

/**
 * @param {HTMLElement} el – the <footer id="statusbar">
 * @param {object} handlers – { onLanguageChange(id) }
 * @returns {{ update(info: object): void }}
 */
export function createStatusBar(el, { onLanguageChange }) {
    // Small helper: a <span> with a class, appended to the bar.
    const part = (className) => {
        const span = document.createElement('span');
        span.className = className;
        el.append(span);
        return span;
    };

    el.replaceChildren(); // remove the "Loading…" text
    const nameEl = part('status-name');
    const posEl = part('status-pos');
    const charsEl = part('status-chars');
    const saveEl = part('status-save');

    const spacer = document.createElement('span');
    spacer.className = 'status-spacer'; // pushes the language picker to the right
    el.append(spacer);

    // A native <select> is the simplest dropdown: keyboard support and accessibility for free.
    const languageSelect = document.createElement('select');
    languageSelect.className = 'status-language';
    languageSelect.title = 'Language (for code coloring)';
    for (const lang of LANGUAGES) {
        const option = document.createElement('option');
        option.value = lang.id;
        option.textContent = lang.label;
        languageSelect.append(option);
    }
    languageSelect.addEventListener('change', () => onLanguageChange(languageSelect.value));
    el.append(languageSelect);

    return {
        /**
         * @param {object} info – { name, line, col, chars, saveState, language, locked }
         */
        update({ name, line, col, chars, saveState, language }) {
            nameEl.textContent = name;
            posEl.textContent = `Ln ${line}, Col ${col}`;
            charsEl.textContent = `${chars.toLocaleString()} characters`; // 12345 → "12,345"
            saveEl.textContent = saveState;
            languageSelect.value = language;
        },
    };
}
