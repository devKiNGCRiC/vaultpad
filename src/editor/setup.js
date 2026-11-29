// src/editor/setup.js — everything about creating the CodeMirror editor.
// Keeping it in its own file means renderer.js doesn't need to know
// CodeMirror's details. Later lessons add highlights, bookmarks, languages here.

// This is page code, so we use import (esbuild bundles it).
// basicSetup = a ready-made bundle of features: line numbers, undo/redo,
// search (Ctrl+F), bracket matching, active-line highlight, and more.

import { EditorView, basicSetup } from "codemirror";

/**
 * Create an editor inside `parent`.
 * @param {HTMLElement} parent   – the element to put the editor in
 * @param {object}      options
 * @param {string}      options.doc       – starting text
 * @param {(text: string) => void} options.onChange – called whenever the text changes
 * @returns {EditorView} the editor, so callers can read or change it later
*/

export function createEditor(parent, { doc = '', onChange = () => {} } = {}) {
    // An update listener runs after EVERY change in the editor:
    // typing, but also just moving the cursor or selecting.
    const changeListener = EditorView.updateListener.of((update) => {
        // docChanged is true only when the TEXT changed (not cursor moves).
        if (update.docChanged) {
            onChange(update.state.doc.toString());  // hand the full text to the caller
        }
    });

    return new EditorView({
        doc,                                // starting text
        extensions: [
            basicSetup,                     // the standard features
            EditorView.lineWrapping,        // wrap long lines (better for stories)
            changeListener,                 // our change listener
        ],
        parent,                             // where to put it on the page
    });
}