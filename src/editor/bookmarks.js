// src/editor/bookmarks.js — bookmark lines (Ctrl+F2) and jump between them (F2 / Shift+F2).
//
// Bookmarks are stored as the character position where the bookmarked line starts.
// (Not line numbers: adding a line above would make a line number point at the wrong line.
//  Positions are mapped through every edit, so they move with their text.)
// A 🔖 appears in its own gutter (the strip left of the text); clicking the gutter toggles one.

import { StateField, StateEffect, RangeSet } from '@codemirror/state';
import { EditorView, GutterMarker, gutter } from '@codemirror/view';

const toggleEffect = StateEffect.define({ map: (pos, changes) => changes.mapPos(pos) });

/** Clean up a list of positions: snap each to its line start, drop duplicates, sort. */
function normalize(positions, doc) {
    const lineStarts = positions
        .filter((pos) => pos >= 0 && pos <= doc.length)
        .map((pos) => doc.lineAt(pos).from);
    return [...new Set(lineStarts)].sort((a, b) => a - b); // Set removes duplicates
}

const bookmarkField = StateField.define({
    create: () => [],
    update(positions, tr) {
        let next = positions;
        if (tr.docChanged) {
            // assoc 1 = "if text is inserted exactly here, move to after it",
            // so pressing Enter at the start of a bookmarked line keeps the bookmark on that text.
            next = normalize(next.map((pos) => tr.changes.mapPos(pos, 1)), tr.state.doc);
        }
        for (const effect of tr.effects) {
            if (!effect.is(toggleEffect)) continue;
            const line = tr.state.doc.lineAt(effect.value);
            next = next.includes(line.from)
                ? next.filter((pos) => pos !== line.from) // remove
                : normalize([...next, line.from], tr.state.doc); // add
        }
        return next;
    },
});

// What a bookmark looks like in the gutter.
class BookmarkMarker extends GutterMarker {
    toDOM() {
        const el = document.createElement('span');
        el.className = 'cm-bookmark';
        el.textContent = '🔖';
        return el;
    }
}
const bookmarkMarker = new BookmarkMarker();

const bookmarkGutter = gutter({
    class: 'cm-bookmark-gutter',
    // Which lines get a marker: one per bookmarked line start.
    markers: (view) => RangeSet.of(view.state.field(bookmarkField).map((pos) => bookmarkMarker.range(pos))),
    initialSpacer: () => bookmarkMarker, // keeps the gutter wide enough even with no bookmarks
    domEventHandlers: {
        // Click in the gutter → toggle the bookmark on that line.
        mousedown(view, line) {
            view.dispatch({ effects: toggleEffect.of(line.from) });
            return true;
        },
    },
});

/** The extension to add to the editor, starting with saved bookmarks. */
export function bookmarksExtension(saved = []) {
    return [bookmarkField.init((state) => normalize(saved, state.doc)), bookmarkGutter];
}

/** Current bookmarks as plain data, ready to save: [lineStartPosition, …]. */
export function getBookmarks(state) {
    return state.field(bookmarkField);
}

/** Command: bookmark the cursor's line, or remove its bookmark. */
export function toggleBookmark({ state, dispatch }) {
    dispatch(state.update({ effects: toggleEffect.of(state.selection.main.head) }));
    return true;
}

// Move the cursor to a position and scroll it into view.
function jumpTo(state, dispatch, pos) {
    dispatch(state.update({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: 'center' }) }));
    return true;
}

/** Command: jump to the next bookmark below the cursor (wraps to the first one). */
export function nextBookmark({ state, dispatch }) {
    const positions = state.field(bookmarkField);
    if (positions.length === 0) return false;
    const here = state.doc.lineAt(state.selection.main.head).from;
    return jumpTo(state, dispatch, positions.find((pos) => pos > here) ?? positions[0]);
}

/** Command: jump to the previous bookmark above the cursor (wraps to the last one). */
export function prevBookmark({ state, dispatch }) {
    const positions = state.field(bookmarkField);
    if (positions.length === 0) return false;
    const here = state.doc.lineAt(state.selection.main.head).from;
    const before = positions.filter((pos) => pos < here);
    return jumpTo(state, dispatch, before.length ? before[before.length - 1] : positions[positions.length - 1]);
}

/** true if this update added/removed a bookmark (not just moved them because of typing). */
export function bookmarksChanged(update) {
    return update.transactions.some((tr) => tr.effects.some((e) => e.is(toggleEffect)));
}
