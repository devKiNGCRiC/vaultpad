// src/editor/lists.js — bullet and numbered lists for writing (plain text & Markdown).
//
// Lists stay plain text ("- " and "1. "), so they look right in any app and in .txt files.
//   Enter          → continue the list ("2. " after "1. ", "- " after "- ")
//   Enter on empty → end the list
//   Tab / Shift+Tab → indent / outdent a list item
//   Ctrl+Shift+8   → bullets on/off for the selected lines
//   Ctrl+Shift+7   → numbering on/off for the selected lines

import { keymap } from '@codemirror/view';
import { Prec } from '@codemirror/state';

// One list item at the start of a line:
//   (spaces)(marker)(one space)   marker = "-", "*", or a number followed by "."
// Groups: [1] indentation, [2] the marker, [3] the number (only for numbered items)
const LIST_ITEM = /^(\s*)([-*]|(\d+)\.)\s/;

/** Command (Enter): continue or end the list. Returns false on normal lines, so Enter works as usual. */
export function continueList({ state, dispatch }) {
    const selection = state.selection.main;
    if (!selection.empty || state.selection.ranges.length > 1) return false;

    const line = state.doc.lineAt(selection.head);
    const match = LIST_ITEM.exec(line.text);
    if (!match) return false;                                     // not a list line
    if (selection.head < line.from + match[0].length) return false; // cursor inside the marker

    // Empty item ("- " with nothing after it) → remove the marker: the list ends here.
    if (line.text.slice(match[0].length).trim() === '') {
        dispatch(state.update({
            changes: { from: line.from, to: line.to, insert: '' },
            selection: { anchor: line.from },
            userEvent: 'input',
        }));
        return true;
    }

    const indent = match[1];
    const nextMarker = match[3] ? `${Number(match[3]) + 1}.` : match[2]; // 1. → 2.   - → -
    const insert = `\n${indent}${nextMarker} `;
    dispatch(state.update({
        changes: { from: selection.head, insert },
        selection: { anchor: selection.head + insert.length },
        scrollIntoView: true,
        userEvent: 'input',
    }));
    return true;
}

/** Command (Tab): indent a list item by two spaces. Other lines: let Tab do its normal job. */
function indentItem({ state, dispatch }) {
    const line = state.doc.lineAt(state.selection.main.head);
    if (!state.selection.main.empty || !LIST_ITEM.test(line.text)) return false;
    dispatch(state.update({ changes: { from: line.from, insert: '  ' }, userEvent: 'input' }));
    return true;
}

/** Command (Shift+Tab): outdent a list item by up to two spaces. */
function outdentItem({ state, dispatch }) {
    const line = state.doc.lineAt(state.selection.main.head);
    if (!state.selection.main.empty || !LIST_ITEM.test(line.text)) return false;
    const spaces = /^ {1,2}/.exec(line.text);
    if (!spaces) return true; // already at the left edge: nothing to do, but don't leave the editor
    dispatch(state.update({ changes: { from: line.from, to: line.from + spaces[0].length }, userEvent: 'delete' }));
    return true;
}

// Every line touched by the selection, each line once, skipping blank lines.
function selectedLines(state) {
    const lines = new Map(); // line number → line (a Map keeps each line once)
    for (const range of state.selection.ranges) {
        const first = state.doc.lineAt(range.from).number;
        const last = state.doc.lineAt(range.to).number;
        for (let n = first; n <= last; n++) lines.set(n, state.doc.line(n));
    }
    return [...lines.values()].filter((line) => line.text.trim() !== '');
}

// Builds the bullet and numbering commands — they differ only in the marker they write.
function makeToggle(kind) {
    const isKind = kind === 'bullet' ? /^\s*[-*]\s/ : /^\s*\d+\.\s/;
    return ({ state, dispatch }) => {
        const lines = selectedLines(state);
        if (lines.length === 0) return false;

        const removing = lines.every((line) => isKind.test(line.text)); // all already this kind → turn off
        let number = 0;
        const changes = lines.map((line) => {
            const existing = LIST_ITEM.exec(line.text);
            const indent = existing ? existing[1] : /^\s*/.exec(line.text)[0];
            const markerEnd = existing ? existing[0].length : indent.length;
            let marker = '';
            if (!removing) marker = kind === 'bullet' ? '- ' : `${++number}. `;
            // Replace just the old marker (or nothing) after the indentation.
            return { from: line.from + indent.length, to: line.from + markerEnd, insert: marker };
        });
        dispatch(state.update({ changes, userEvent: 'input' }));
        return true;
    };
}

export const toggleBullets = makeToggle('bullet');
export const toggleNumbers = makeToggle('number');

// The keys. Prec.high = checked BEFORE CodeMirror's default keys, so our Enter runs first
// (and falls through to the normal Enter when continueList returns false).
export const listKeymap = Prec.high(
    keymap.of([
        { key: 'Enter', run: continueList },
        { key: 'Tab', run: indentItem },
        { key: 'Shift-Tab', run: outdentItem },
        { key: 'Mod-Shift-8', run: toggleBullets },
        { key: 'Mod-Shift-7', run: toggleNumbers },
    ]),
);
