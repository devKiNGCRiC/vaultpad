// test/editor-features.test.mjs — highlights, bookmarks and lists, tested WITHOUT a window.
// CodeMirror's EditorState works in plain Node: we create a state, run a command or a change,
// and inspect the new state. No screen, no clicking — fast and exact.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EditorState, EditorSelection } from '@codemirror/state';

import { highlightsExtension, getHighlights, toggleHighlight } from '../src/editor/highlights.js';
import { bookmarksExtension, getBookmarks, toggleBookmark, nextBookmark } from '../src/editor/bookmarks.js';
import { continueList, toggleBullets, toggleNumbers } from '../src/editor/lists.js';

// Run a command the way a key press would: it gets { state, dispatch } and we keep the result.
function run(command, state) {
    let result = state;
    const handled = command({ state, dispatch: (tr) => { result = tr.state; } });
    return { handled, state: result };
}

// A state with some text and the cursor/selection where we want it.
function makeState(doc, extensions, anchor = 0, head = anchor) {
    return EditorState.create({ doc, extensions, selection: EditorSelection.single(anchor, head) });
}

// ---- Highlights -----------------------------------------------------------

test('highlight shifts when text is inserted before it', () => {
    const state = makeState('hello world', highlightsExtension([{ from: 6, to: 11 }]));
    const after = state.update({ changes: { from: 0, insert: 'abc' } }).state;
    assert.deepEqual(getHighlights(after), [{ from: 9, to: 14 }]);
});

test('highlight vanishes when all its text is deleted', () => {
    const state = makeState('hello world', highlightsExtension([{ from: 6, to: 11 }]));
    const after = state.update({ changes: { from: 6, to: 11 } }).state;
    assert.deepEqual(getHighlights(after), []);
});

test('toggleHighlight adds a highlight, and toggling again removes it', () => {
    let state = makeState('hello world', highlightsExtension([]), 0, 5); // "hello" selected
    state = run(toggleHighlight, state).state;
    assert.deepEqual(getHighlights(state), [{ from: 0, to: 5 }]);
    state = run(toggleHighlight, state).state;
    assert.deepEqual(getHighlights(state), []);
});

test('toggleHighlight with nothing selected does nothing', () => {
    const state = makeState('hello', highlightsExtension([]), 2);
    assert.equal(run(toggleHighlight, state).handled, false);
});

test('saved highlights outside the text are ignored instead of crashing', () => {
    const state = makeState('short', highlightsExtension([{ from: 2, to: 99 }, { from: 4, to: 1 }]));
    assert.deepEqual(getHighlights(state), [{ from: 2, to: 5 }]);
});

// ---- Bookmarks ------------------------------------------------------------

test('bookmark follows its line when a line is added above', () => {
    const state = makeState('one\ntwo', bookmarksExtension([4])); // line "two" starts at 4
    const after = state.update({ changes: { from: 0, insert: 'zero\n' } }).state;
    assert.deepEqual(getBookmarks(after), [9]);
});

test('toggleBookmark marks and unmarks the cursor line', () => {
    let state = makeState('one\ntwo\nthree', bookmarksExtension([]), 5); // cursor inside "two"
    state = run(toggleBookmark, state).state;
    assert.deepEqual(getBookmarks(state), [4]);
    state = run(toggleBookmark, state).state;
    assert.deepEqual(getBookmarks(state), []);
});

test('nextBookmark jumps forward and wraps around to the first', () => {
    let state = makeState('a\nb\nc\nd', bookmarksExtension([2, 6]), 0);
    state = run(nextBookmark, state).state;
    assert.equal(state.selection.main.head, 2);
    state = run(nextBookmark, state).state;
    assert.equal(state.selection.main.head, 6);
    state = run(nextBookmark, state).state;
    assert.equal(state.selection.main.head, 2); // wrapped
});

// ---- Lists ----------------------------------------------------------------

test('Enter after a numbered item starts the next number', () => {
    const state = makeState('1. apples', [], 9);
    assert.equal(run(continueList, state).state.doc.toString(), '1. apples\n2. ');
});

test('Enter after a bullet item keeps the bullet and the indentation', () => {
    const state = makeState('  - milk', [], 8);
    assert.equal(run(continueList, state).state.doc.toString(), '  - milk\n  - ');
});

test('Enter on an empty item ends the list', () => {
    const state = makeState('- a\n- ', [], 6);
    assert.equal(run(continueList, state).state.doc.toString(), '- a\n');
});

test('Enter on a normal line is left to the editor', () => {
    const state = makeState('just text', [], 9);
    assert.equal(run(continueList, state).handled, false);
});

test('toggleNumbers numbers the selected lines, and toggling again removes it', () => {
    let state = makeState('eggs\nmilk\n\nbread', [], 0, 16);
    state = run(toggleNumbers, state).state;
    assert.equal(state.doc.toString(), '1. eggs\n2. milk\n\n3. bread'); // blank line skipped
    state = run(toggleNumbers, state.update({ selection: { anchor: 0, head: state.doc.length } }).state).state;
    assert.equal(state.doc.toString(), 'eggs\nmilk\n\nbread');
});

test('toggleBullets turns a numbered list into bullets', () => {
    const state = makeState('1. a\n2. b', [], 0, 9);
    assert.equal(run(toggleBullets, state).state.doc.toString(), '- a\n- b');
});
