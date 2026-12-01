// src/renderer.js — the page's main code (the "renderer"). Connects editor + autosave + bridge.
// esbuild starts here and follows every import to build dist/renderer.js.

import { createEditor } from "./editor/setup.js";
import { createAutosaver } from "./autosave.js";

const api = window.vaultpad;    // shorter name for the bridge
// Grab the two elements from index.html we need to control.
const editorEl = document.getElementById('editor');
const statusEl = document.getElementById('statusbar');

let currentNote = null;         // the full note object that's open right now
let saveState = 'Saved';        // text shown in the status bar

// ---- Status bar ---------------------------------------------------------

function renderStatus() {
    const title = currentNote ? currentNote.title : '';
    const chars = editor.getText().length;
    statusEl.textContent = `${title} · ${chars} characters · ${saveState}`;
}

function setSaveState(text) {
    saveState = text;
    renderStatus();
}


// ---- Saving -------------------------------------------------------------

// The function autosave calls. Sends the open note's text to main.
async function saveCurrentNote() {
    if (!currentNote) return;
    setSaveState('Saving...');
    const note = { ...currentNote, text: editor.getText() };    // copy, with the latest text
    try {
        const { updatedAt } = await api.notes.save(note);
        currentNote = { ...note, updatedAt };
        setSaveState('Saved ✓')
    } catch (err) {
        setSaveState('Save failed ⚠');
        throw err;      // re-throw so autosave knows it failed and retries later
    }
}

const autosaver = createAutosaver(saveCurrentNote, 1000);

// ---- Editor -------------------------------------------------------------

const editor = createEditor(editorEl, {
    onChange: () => {
        setSaveState('Editing...');
        autosaver.poke();           // restart the 1-second countdown
    },
});

// ---- Opening notes ------------------------------------------------------

async function openNote(id) {
    await autosaver.flush();                // save the current note FIRST 
    currentNote = await api.notes.get(id);  // load the new one
    editor.setText(currentNote.text);
    await api.state.set({ lastNoteId: id });   // remember it for next launch
    setSaveState('Saved ✓');
    editor.view.focus();                    // put the cursor in the editor
}

// ---- Start-up -----------------------------------------------------------

async function start() {
    const state = await api.state.get();
    let notes = await api.notes.list();

    // Very first launch: no notes yet → make one.
    if (notes.length === 0) {
        const first = await api.notes.create('Welcome');
        notes = [first];
    }

    // Reopen the note from last time — if it still exists. Otherwise the newest.
    const lastStillExists = notes.some((n) => n.id === state.lastNoteId);
    await openNote(lastStillExists ? state.lastNoteId : notes[0].id);
}

// When the window is closing: save immediately (main waits for this).
api.onBeforeClose(() => autosaver.flush());

start().catch((err) => {
    console.error(err);
    statusEl.textContent = 'Could not load notes ⚠ (see DevTools console)'
})