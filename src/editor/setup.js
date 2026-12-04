// src/editor/setup.js — everything about creating the CodeMirror editor.
// Keeping it in its own file means renderer.js doesn't need to know
// CodeMirror's details. Later lessons add highlights, bookmarks, languages here.

// This is page code, so we use import (esbuild bundles it).
// basicSetup = a ready-made bundle of features: line numbers, undo/redo,
// search (Ctrl+F), bracket matching, active-line highlight, and more.

import { EditorView, basicSetup } from "codemirror";
import { EditorState } from "@codemirror/state";        // lets us create a fresh editor state

import { undo, redo } from '@codemirror/commands';     // the commands behind Ctrl+Z / Ctrl+Y
import { openSearchPanel } from '@codemirror/search';  // the panel behind Ctrl+F

/**
 * Create an editor inside `parent`.
 * Returns a small object, so the rest of the app never needs CodeMirror details:
 *   view     – the CodeMirror view (for focus() etc.)
 *   getText  – current text as a string
 *   setText  – replace ALL text (when opening a different note or file)
 *   undo / redo / openSearch – for the Edit menu
*/

export function createEditor(parent, { doc = '', onChange = () => {} } = {}) {
    // Keep the extensions in a variable: setText() needs the same ones again.
    const extensions = [
        basicSetup,
        EditorView.lineWrapping,
        EditorView.updateListener.of((update) => {
            if (update.docChanged) onChange(update.state.doc.toString());
        }),
    ];

    // The STATE is everything about the document: text, cursor, undo history.
    // The VIEW draws a state on screen.
    const view = new EditorView({
        parent,
        state: EditorState.create({ doc, extensions }),
    });

    return {
        view,
        getText: () => view.state.doc.toString(),

        // A brand-new state, so each note gets its own fresh undo history
        // (Ctrl+Z in note B must never bring back text from note A).
        // setState doesn't count as "typing", so it doesn't trigger onChange → no needless save.
        setText(text) {
            view.setState(EditorState.create({ doc: text, extensions}));
        },

        // For the Edit menu. Each runs a CodeMirror command on this editor.
        undo: () => undo(view),
        redo: () => redo(view),
        openSearch: () => openSearchPanel(view),
    };
}