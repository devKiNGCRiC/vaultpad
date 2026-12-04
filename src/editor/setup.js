// src/editor/setup.js — everything about creating the CodeMirror editor.
// Keeping it in its own file means renderer.js doesn't need to know
// CodeMirror's details. Highlights, bookmarks and lists live next to it in src/editor/.

// This is page code, so we use import (esbuild bundles it).
// basicSetup = a ready-made bundle of features: line numbers, undo/redo,
// search (Ctrl+F), bracket matching, active-line highlight, and more.

import { EditorView, basicSetup } from 'codemirror';
import { EditorState, Compartment } from '@codemirror/state'; // Compartment = a swappable piece of config

import { undo, redo } from '@codemirror/commands';     // the commands behind Ctrl+Z / Ctrl+Y
import { openSearchPanel } from '@codemirror/search';  // the panel behind Ctrl+F

import { getLanguage, isProse } from './languages.js';

/**
 * Create an editor inside `parent`.
 * Returns a small object, so the rest of the app never needs CodeMirror details:
 *   view        – the CodeMirror view (for focus() etc.)
 *   getText()   – current text as a string
 *   load(doc)   – show a different note/file: { text, language }
 *   setLanguage(id) – switch code coloring without touching the text
 *   cursor()    – { line, col } of the cursor (1-based, like every editor shows it)
 *   undo / redo / openSearch – for the Edit menu
 *
 * @param {HTMLElement} parent
 * @param {object} handlers
 *   onChange()     – the text changed (something worth saving)
 *   onCursorMove() – the cursor or selection moved (status bar)
 */
export function createEditor(parent, { onChange = () => {}, onCursorMove = () => {} } = {}) {
    // A compartment wraps the language part of the config, so we can swap it later
    // (status-bar picker) without rebuilding the whole editor.
    const languageSlot = new Compartment();

    // Everything except the language is the same for every note/file.
    function buildExtensions(languageId) {
        return [
            basicSetup,
            EditorView.lineWrapping,
            languageSlot.of(getLanguage(languageId).support()),
            EditorView.updateListener.of((update) => {
                if (update.docChanged) onChange();
                if (update.docChanged || update.selectionSet) onCursorMove();
            }),
        ];
    }

    // "prose" or "code" → CSS picks a reading font or a monospace font (see styles.css).
    function setMode(languageId) {
        parent.dataset.mode = isProse(languageId) ? 'prose' : 'code';
    }

    // The STATE is everything about the document: text, cursor, undo history.
    // The VIEW draws a state on screen.
    const view = new EditorView({
        parent,
        state: EditorState.create({ doc: '', extensions: buildExtensions('plain') }),
    });
    setMode('plain');

    return {
        view,
        getText: () => view.state.doc.toString(),

        // A brand-new state, so each note gets its own fresh undo history
        // (Ctrl+Z in note B must never bring back text from note A).
        // setState doesn't count as "typing", so it doesn't trigger onChange → no needless save.
        load({ text, language = 'plain' }) {
            view.setState(EditorState.create({ doc: text, extensions: buildExtensions(language) }));
            setMode(language);
            onCursorMove();
        },

        // Swap only the language compartment; text, cursor and undo history stay.
        setLanguage(languageId) {
            view.dispatch({ effects: languageSlot.reconfigure(getLanguage(languageId).support()) });
            setMode(languageId);
        },

        cursor() {
            const head = view.state.selection.main.head;   // where the cursor is (a character offset)
            const line = view.state.doc.lineAt(head);      // the line containing it
            return { line: line.number, col: head - line.from + 1 };
        },

        // For the Edit menu. Each runs a CodeMirror command on this editor.
        undo: () => undo(view),
        redo: () => redo(view),
        openSearch: () => openSearchPanel(view),
    };
}
