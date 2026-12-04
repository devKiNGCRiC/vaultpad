// src/editor/languages.js — the languages VaultPad can color, in one list.
// Each entry: id (saved in the note), label (shown in the status bar),
// fileTypes (extensions that pick it automatically), support() (the CodeMirror extension).

import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { markdown } from '@codemirror/lang-markdown';
import { json } from '@codemirror/lang-json';

export const LANGUAGES = [
    { id: 'plain', label: 'Plain text', fileTypes: ['txt'], support: () => [] },
    // addKeymap: false → Markdown's own "continue the list on Enter" is switched off,
    // because VaultPad's list feature (lists.js) does that for plain text AND Markdown.
    { id: 'markdown', label: 'Markdown', fileTypes: ['md', 'markdown'], support: () => markdown({ addKeymap: false }) },
    { id: 'javascript', label: 'JavaScript', fileTypes: ['js', 'mjs', 'cjs', 'jsx'], support: () => javascript({ jsx: true }) },
    { id: 'typescript', label: 'TypeScript', fileTypes: ['ts', 'tsx'], support: () => javascript({ typescript: true, jsx: true }) },
    { id: 'python', label: 'Python', fileTypes: ['py'], support: () => python() },
    { id: 'html', label: 'HTML', fileTypes: ['html', 'htm'], support: () => html() },
    { id: 'css', label: 'CSS', fileTypes: ['css'], support: () => css() },
    { id: 'json', label: 'JSON', fileTypes: ['json'], support: () => json() },
];

// Languages meant for writing (stories, notes, scripts) rather than code.
// They get a reading font and the bullet/numbered list helpers.
const PROSE = new Set(['plain', 'markdown']);

/** Find a language by id; unknown ids fall back to plain text (never crash on old/odd data). */
export function getLanguage(id) {
    return LANGUAGES.find((lang) => lang.id === id) ?? LANGUAGES[0];
}

/** "C:\code\app.py" → "python". Unknown extensions → "plain". */
export function languageForFile(filePath) {
    const ext = filePath.split('.').pop().toLowerCase();
    const match = LANGUAGES.find((lang) => lang.fileTypes.includes(ext));
    return match ? match.id : 'plain';
}

/** true for writing languages (plain text, Markdown). */
export function isProse(id) {
    return PROSE.has(getLanguage(id).id);
}
