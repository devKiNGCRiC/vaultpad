// src/statusbar.js — the bar at the bottom: name · cursor · characters · save state · language.
// Built once; update() changes only the text, so the language <select> keeps working
// while you type (rebuilding it every keystroke would close it while you're choosing).

import { LANGUAGES } from './editor/languages.js';

/**
 * @param {HTMLElement} el – the <footer id="statusbar">
 * @param {object} handlers – { onLanguageChange(id), onLockClick(), onThemeClick() }
 * @returns {{ update(info: object): void }}
 */
export function createStatusBar(el, { onLanguageChange, onLockClick, onThemeClick }) {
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

    // Lock button: "🔓 Lock" on a normal note, "🔒 Locked" on a locked one (click = lock it now).
    const lockBtn = document.createElement('button');
    lockBtn.className = 'status-button status-lock';
    lockBtn.addEventListener('click', () => onLockClick());
    el.append(lockBtn);

    // Theme button: shows the theme you'd switch TO (🌙 in light mode, ☀ in dark mode).
    const themeBtn = document.createElement('button');
    themeBtn.className = 'status-button status-theme';
    themeBtn.addEventListener('click', () => onThemeClick());
    el.append(themeBtn);

    return {
        /**
         * @param {object} info – { name, line, col, chars, saveState, language,
         *                          locked (true/false), canLock (false for disk files),
         *                          theme ('light' or 'dark') }
         */
        update({ name, line, col, chars, saveState, language, locked, canLock, theme }) {
            nameEl.textContent = locked ? `🔒 ${name}` : name;
            posEl.textContent = `Ln ${line}, Col ${col}`;
            charsEl.textContent = `${chars.toLocaleString()} characters`; // 12345 → "12,345"
            saveEl.textContent = saveState;
            languageSelect.value = language;

            lockBtn.hidden = !canLock;
            lockBtn.textContent = locked ? '🔒 Locked' : '🔓 Lock';
            lockBtn.title = locked ? 'Lock now (Ctrl+L) — asks for the password again' : 'Lock this note with a password (Ctrl+L)';

            themeBtn.textContent = theme === 'dark' ? '☀' : '🌙';
            themeBtn.title = theme === 'dark' ? 'Light theme (Ctrl+Shift+D)' : 'Dark theme (Ctrl+Shift+D)';
        },
    };
}
