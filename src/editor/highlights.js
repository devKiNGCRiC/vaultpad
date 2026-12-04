// src/editor/highlights.js — yellow "marker pen" highlights (Ctrl+Shift+H).
//
// How CodeMirror shows anything extra on top of text: DECORATIONS.
// We keep our highlights as a set of "mark" decorations in a StateField (a piece of
// editor state we own). Every change to the text MAPS the set, so a highlight stays
// on the same words when you type before it, and disappears when its words are deleted.

import { StateField, StateEffect } from '@codemirror/state';
import { Decoration, EditorView } from '@codemirror/view';

// Effects = messages attached to a transaction: "add this range" / "remove highlights here".
// `map` keeps a pending effect's positions correct if other changes happen in the same transaction.
const mapRange = ({ from, to }, changes) => ({ from: changes.mapPos(from), to: changes.mapPos(to) });
const addHighlight = StateEffect.define({ map: mapRange });
const removeHighlight = StateEffect.define({ map: mapRange });

// What a highlight looks like: a <span class="cm-marker"> around the text (styled in styles.css).
const marker = Decoration.mark({ class: 'cm-marker' });

/** Turn saved { from, to } ranges into decorations, dropping ranges that don't fit the text. */
function toDecorations(ranges, docLength) {
    const valid = ranges
        .map(({ from, to }) => ({ from: Math.max(0, from), to: Math.min(docLength, to) }))
        .filter(({ from, to }) => from < to);
    // `true` = "please sort them for me" (CodeMirror requires sorted ranges).
    return Decoration.set(valid.map(({ from, to }) => marker.range(from, to)), true);
}

const highlightField = StateField.define({
    create: () => Decoration.none,
    update(highlights, tr) {
        highlights = highlights.map(tr.changes); // follow text edits
        for (const effect of tr.effects) {
            if (effect.is(addHighlight)) {
                highlights = highlights.update({ add: [marker.range(effect.value.from, effect.value.to)], sort: true });
            } else if (effect.is(removeHighlight)) {
                const { from, to } = effect.value;
                // keep only highlights that DON'T touch the selected range
                highlights = highlights.update({ filter: (hFrom, hTo) => hTo <= from || hFrom >= to });
            }
        }
        return highlights;
    },
    // Tell the editor to draw this field's decorations.
    provide: (field) => EditorView.decorations.from(field),
});

/** The extension to add to the editor, starting with saved highlights. */
export function highlightsExtension(saved = []) {
    // init() replaces create() for this editor, so each note starts with its own highlights.
    return highlightField.init((state) => toDecorations(saved, state.doc.length));
}

/** Current highlights as plain data, ready to save: [{ from, to }]. */
export function getHighlights(state) {
    const result = [];
    // iter() walks the set in document order.
    for (let cursor = state.field(highlightField).iter(); cursor.value; cursor.next()) {
        if (cursor.to > cursor.from) result.push({ from: cursor.from, to: cursor.to });
    }
    return result;
}

/**
 * Command: highlight the selection — or, if it's already highlighted, remove the highlight.
 * Commands get { state, dispatch } and return true if they did something.
 */
export function toggleHighlight({ state, dispatch }) {
    const effects = [];
    for (const range of state.selection.ranges) {
        if (range.empty) continue; // nothing selected in this range
        let alreadyHighlighted = false;
        state.field(highlightField).between(range.from, range.to, (hFrom, hTo) => {
            if (hFrom <= range.from && hTo >= range.to) alreadyHighlighted = true;
        });
        const value = { from: range.from, to: range.to };
        effects.push(alreadyHighlighted ? removeHighlight.of(value) : addHighlight.of(value));
    }
    if (effects.length === 0) return false;
    dispatch(state.update({ effects }));
    return true;
}

/** true if this update added/removed highlights (not just moved them because of typing). */
export function highlightsChanged(update) {
    return update.transactions.some((tr) => tr.effects.some((e) => e.is(addHighlight) || e.is(removeHighlight)));
}
