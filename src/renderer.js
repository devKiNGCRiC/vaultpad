// src/renderer.js — the page's main code (the "renderer"). Connects editor + autosave + sidebar + bridge.
// esbuild starts here and follows every import to build dist/renderer.js.

import { createEditor } from "./editor/setup.js";
import { createAutosaver } from "./autosave.js";
import { renderSidebar } from "./sidebar.js";

const api = window.vaultpad;    // shorter name for the bridge
// Grab the elements from index.html we need to control.
const editorEl = document.getElementById('editor');
const statusEl = document.getElementById('statusbar');
const listEl = document.getElementById('note-list');
const newNoteBtn = document.getElementById('new-note');

let currentNote = null;         // the full note object that's open right now
let notes = [];                 // summaries of all notes, for the sidebar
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

// one place to report unexpected errors.
function showError(err) {
    console.error(err);
    setSaveState('Error ⚠ (see DevTools console)')
}

// ---- Sidebar (NEW) ------------------------------------------------------

// Reload the summaries from disk and redraw the list.
async function refreshSidebar() {
    notes = await api.notes.list();
    renderSidebar(listEl, notes, currentNote?.id, {
        onSelect: (id) => selectNote(id),
        onRename: (id, title) => renameNote(id, title).catch(showError),
        onDelete: (id) => deleteNote(id).catch(showError),
    });
}

// (?. = "optional chaining": if currentNote is null, the result is undefined instead of an error)

// ---- Saving -------------------------------------------------------------

// The function autosave calls. Sends the open note's text to main.
async function saveCurrentNote() {
    if (!currentNote) return;
    setSaveState('Saving...');
    const note = { ...currentNote, text: editor.getText() };    // copy, with the latest text
    try {
        const { updatedAt } = await api.notes.save(note);
        currentNote = { ...note, updatedAt };
        setSaveState('Saved ✓');
        await refreshSidebar(); // the newest note moves to the top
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

// ---- Opening, creating, renaming, deleting ------------------------------

async function openNote(id) {
    await autosaver.flush();                // save the current note FIRST 
    currentNote = await api.notes.get(id);  // load the new one
    editor.setText(currentNote.text);
    await api.state.set({ lastNoteId: id });   // remember it for next launch
    setSaveState('Saved ✓');
    await refreshSidebar();                 // highlight the new active note
    editor.view.focus();                    // put the cursor in the editor
}

// Clicking the note that's already open does nothing.
function selectNote(id) {
    if (currentNote && currentNote.id === id) return;
    openNote(id).catch(showError);
}

async function createNote() {
    const note = await api.notes.create();
    await openNote(note.id);
}

async function renameNote(id, title) {
    const isOpen = currentNote && currentNote.id === id;
    // Save pending typing first, so the rename (which reads the note from disk)
    // doesn't work with an older copy of the text.
    if (isOpen) await autosaver.flush();

    const result = await api.notes.rename(id, title);

    // Keep our in-memory copy in sync, or the next autosave would write the old title back.
    if (isOpen) {
        currentNote = { ...currentNote, title: result.title, updatedAt: result.updatedAt };
        renderStatus();
    }
    await refreshSidebar();
}

async function deleteNote(id) {
    const note = notes.find((n) => n.id === id);
    // confirm() shows an OK/Cancel box and returns true for OK.
    if (!confirm(`Delete "${note.title}"?\nThis can't be undone.`)) return;

    const wasOpen = currentNote && currentNote.id === id;
    if (wasOpen) {
        // ORDER MATTERS: forget the note BEFORE flushing. saveCurrentNote() then has
        // nothing to save, so a pending autosave can't re-create the file after we delete it.
        currentNote = null;
        await autosaver.flush();
    }

    await api.notes.remove(id);

    if (wasOpen) {
        // Open the newest remaining note, or make a fresh one if none are left.
        const remaining = await api.notes.list();
        if (remaining.length > 0) {
            await openNote(remaining[0].id);
        } else {
            await createNote();
        }
    } else {
        await refreshSidebar();
    }
}

// ---- Buttons & shortcuts (NEW) ------------------------------------------

newNoteBtn.addEventListener('click', () => createNote().catch(showError));

// Ctrl+N anywhere in the window → new note.
// (Lesson 5 moves shortcuts into a real app menu.)
document.addEventListener('keydown', (event) => {
    if (event.ctrlKey && event.key.toLowerCase() === 'n') {
        event.preventDefault();     // stop any built-in Ctrl+N behaviour
        createNote().catch(showError);
    }
});

// ---- Start-up -----------------------------------------------------------

async function start() {
    const state = await api.state.get();
    let list = await api.notes.list();

    // Very first launch: no notes yet → make one.
    if (list.length === 0) {
        const first = await api.notes.create('Welcome');
        list = [first];
    }

    // Reopen the note from last time — if it still exists. Otherwise the newest.
    const lastStillExists = list.some((n) => n.id === state.lastNoteId);
    await openNote(lastStillExists ? state.lastNoteId : list[0].id);
}

// When the window is closing: save immediately (main waits for this).
api.onBeforeClose(() => autosaver.flush());

start().catch((err) => {
    console.error(err);
    statusEl.textContent = 'Could not load notes ⚠ (see DevTools console)'
})