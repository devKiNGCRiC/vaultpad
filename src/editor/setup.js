// src/editor/setup.js — everything about creating the CodeMirror editor.
// Keeping it in its own file means renderer.js doesn't need to know
// CodeMirror's details. Highlights, bookmarks and lists live next to it in src/editor/.

// This is page code, so we use import (esbuild bundles it).
// basicSetup = a ready-made bundle of features: line numbers, undo/redo,
// search (Ctrl+F), bracket matching, active-line highlight, and more.

import { EditorView, basicSetup } from 'codemirror';
import { EditorState, Compartment } from '@codemirror/state'; // Compartment = a swappable piece of config
import { keymap } from '@codemirror/view';

import { undo, redo, indentWithTab } from '@codemirror/commands'; // Ctrl+Z / Ctrl+Y / Tab indents
import { openSearchPanel } from '@codemirror/search';              // the panel behind Ctrl+F

import { getLanguage, isProse } from './languages.js';
import { highlightsExtension, getHighlights, toggleHighlight, highlightsChanged } from './highlights.js';
import { bookmarksExtension, getBookmarks, toggleBookmark, nextBookmark, prevBookmark, bookmarksChanged } from './bookmarks.js';
import { listKeymap, toggleBullets, toggleNumbers } from './lists.js';
import { vaultpadHighlighting } from './theme.js'; // code colors that follow light/dark

// VaultPad's own keys (on top of basicSetup's). The same shortcuts are shown in the menu.
const vaultpadKeys = keymap.of([
    { key: 'Mod-Shift-h', run: toggleHighlight },
    { key: 'Mod-F2', run: toggleBookmark },
    { key: 'F2', run: nextBookmark },
    { key: 'Shift-F2', run: prevBookmark },
    { key: 'Mod-h', run: openSearchPanel }, // the search panel has the Replace box too
    indentWithTab, // Tab inserts indentation instead of moving focus out of the editor
]);

/**
 * Create an editor inside `parent`.
 * Returns a small object, so the rest of the app never needs CodeMirror details:
 *   view        – the CodeMirror view (for focus() etc.)
 *   getText()   – current text as a string
 *   getMarks()  – { highlights, bookmarks } as plain data, ready to save
 *   load(doc)   – show a different note/file: { text, language, highlights, bookmarks }
 *   setLanguage(id) – switch code coloring without touching the text
 *   cursor()    – { line, col } of the cursor (1-based, like every editor shows it)
 *   run(name)   – run a menu command: 'undo', 'redo', 'find', 'highlight', 'bookmark',
 *                 'next-bookmark', 'prev-bookmark', 'bullets', 'numbers'
 *
 * @param {HTMLElement} parent
 * @param {object} handlers
 *   onChange()     – text, highlights or bookmarks changed (something worth saving)
 *   onCursorMove() – the cursor or selection moved (status bar)
 */
export function createEditor(parent, { onChange = () => {}, onCursorMove = () => {} } = {}) {
    // Compartments wrap the parts of the config that change with the language,
    // so we can swap them later (status-bar picker) without rebuilding the editor.
    const languageSlot = new Compartment();
    const listsSlot = new Compartment(); // list keys only for writing, not for code

    const languageParts = (languageId) => ({
        language: getLanguage(languageId).support(),
        lists: isProse(languageId) ? listKeymap : [],
    });

    // Everything else is the same for every note/file.
    function buildExtensions({ language = 'plain', highlights = [], bookmarks = [] }) {
        const parts = languageParts(language);
        return [
            listsSlot.of(parts.lists), // Prec.high inside: runs before basicSetup's Enter/Tab
            vaultpadKeys,
            basicSetup,
            vaultpadHighlighting,
            EditorView.lineWrapping,
            languageSlot.of(parts.language),
            highlightsExtension(highlights),
            bookmarksExtension(bookmarks),
            EditorView.updateListener.of((update) => {
                if (update.docChanged || highlightsChanged(update) || bookmarksChanged(update)) onChange();
                if (update.docChanged || update.selectionSet) onCursorMove();
            }),
        ];
    }

    // Menu name → command. Each command takes the view (it has .state and .dispatch).
    const commands = {
        undo,
        redo,
        find: openSearchPanel,
        highlight: toggleHighlight,
        bookmark: toggleBookmark,
        'next-bookmark': nextBookmark,
        'prev-bookmark': prevBookmark,
        bullets: toggleBullets,
        numbers: toggleNumbers,
    };

    // "prose" or "code" → CSS picks a reading font or a monospace font (see styles.css).
    function setMode(languageId) {
        parent.dataset.mode = isProse(languageId) ? 'prose' : 'code';
    }

    // The STATE is everything about the document: text, cursor, undo history.
    // The VIEW draws a state on screen.
    const view = new EditorView({
        parent,
        state: EditorState.create({ doc: '', extensions: buildExtensions({}) }),
    });
    setMode('plain');

    return {
        view,
        getText: () => view.state.doc.toString(),
        getMarks: () => ({ highlights: getHighlights(view.state), bookmarks: getBookmarks(view.state) }),

        // A brand-new state, so each note gets its own fresh undo history
        // (Ctrl+Z in note B must never bring back text from note A).
        // setState doesn't count as "typing", so it doesn't trigger onChange → no needless save.
        load({ text, language = 'plain', highlights = [], bookmarks = [] }) {
            view.setState(EditorState.create({
                doc: text,
                extensions: buildExtensions({ language, highlights, bookmarks }),
            }));
            setMode(language);
            onCursorMove();
        },

        // Swap only the language-dependent compartments; text, cursor and undo history stay.
        setLanguage(languageId) {
            const parts = languageParts(languageId);
            view.dispatch({
                effects: [languageSlot.reconfigure(parts.language), listsSlot.reconfigure(parts.lists)],
            });
            setMode(languageId);
        },

        cursor() {
            const head = view.state.selection.main.head;   // where the cursor is (a character offset)
            const line = view.state.doc.lineAt(head);      // the line containing it
            return { line: line.number, col: head - line.from + 1 };
        },

        // For the menu: run a command by name, then put the cursor back in the editor
        // (clicking the menu took the focus away).
        run(name) {
            const command = commands[name];
            if (!command) return;
            command(view);
            view.focus();
        },
    };
}
