// src/renderer.js — the page's main code (the "renderer").
// Connects editor + autosave + sidebar + menu + bridge.
// esbuild starts here and follows every import to build dist/renderer.js.

import { createEditor } from './editor/setup.js';
import { languageForFile } from './editor/languages.js';
import { createAutosaver } from './autosave.js';
import { renderSidebar, renderFileList } from './sidebar.js';
import { createStatusBar } from './statusbar.js';
import { askPassword } from './password-dialog.js';

const api = window.vaultpad; // shorter name for the bridge

// ---- Theme (first thing, so the page never shows the wrong colors) ------
// main.js put "?theme=dark" (or light) in our URL. <html data-theme="dark"> switches
// every CSS variable in styles.css to its dark value.
let theme = new URLSearchParams(location.search).get('theme') === 'dark' ? 'dark' : 'light';
document.documentElement.dataset.theme = theme;

// Grab the elements from index.html we need to control.
const editorEl = document.getElementById('editor');
const statusEl = document.getElementById('statusbar');
const listEl = document.getElementById('note-list');
const fileListEl = document.getElementById('file-list');
const filesSection = document.getElementById('files-section');
const newNoteBtn = document.getElementById('new-note');
const lockScreen = document.getElementById('lock-screen');
const lockTitle = document.getElementById('lock-title');
const unlockBtn = document.getElementById('unlock-btn');

// What's in the editor: EITHER a library note OR a disk file (never both).
// A locked note we have no key for is "sealed": { id, title, locked: true, sealed: true }, no text.
let currentNote = null; // the open note, or null
let currentFile = null; // the open disk file, or null
let openFiles = [];     // files opened from disk: { path, name, savedText, text, language }
let notes = [];         // summaries of all notes, for the sidebar
let saveState = 'Saved'; // text shown in the status bar

// ---- Small helpers ------------------------------------------------------

// "C:\Users\me\Desktop\todo.txt" → "todo.txt"  (split on \ or /, take the last part)
function fileNameOf(filePath) {
    return filePath.split(/[\\/]/).pop();
}

// The newest text of an open file: the editor holds it for the file on screen,
// file.text holds it for the others.
function textOf(file) {
    return file === currentFile ? editor.getText() : file.text;
}

// Does this file have changes that aren't saved to disk yet?
// (savedText is null when the file went missing from disk → always "dirty".)
function isDirty(file) {
    return textOf(file) !== file.savedText;
}

// ---- Status bar & window title ------------------------------------------

const statusBar = createStatusBar(statusEl, {
    onLanguageChange: (id) => changeLanguage(id),
    onLockClick: () => lockCurrentNote().catch(showError),
    onThemeClick: () => toggleTheme().catch(showError),
});

// View → Toggle Dark Theme, or the ☀/🌙 button. Main saves it and fixes the title bar.
async function toggleTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    renderStatus();
    await api.state.set({ theme });
}

function renderStatus() {
    // ?? = "if the left side is null/undefined, use the right side"
    const name = currentNote?.title ?? currentFile?.name ?? '';
    const { line, col } = editor.cursor();
    statusBar.update({
        name,
        line,
        col,
        chars: editor.getText().length,
        saveState,
        language: currentNote?.language ?? currentFile?.language ?? 'plain',
        locked: Boolean(currentNote?.locked),
        canLock: Boolean(currentNote), // only library notes can be locked, not disk files
        theme,
    });

    // The window's title bar, e.g. "todo.txt • — VaultPad"
    const dirtyMark = currentFile && isDirty(currentFile) ? ' •' : '';
    document.title = name ? `${name}${dirtyMark} — VaultPad` : 'VaultPad';
}

function setSaveState(text) {
    saveState = text;
    renderStatus();
}

// One place to report unexpected errors.
function showError(err) {
    console.error(err);
    setSaveState('Error ⚠ (see DevTools console)');
}

// ---- Sidebar ------------------------------------------------------------

// Reload the note summaries from disk and redraw both lists.
async function refreshSidebar() {
    notes = await api.notes.list();
    renderSidebar(listEl, notes, currentNote?.id, {
        onSelect: (id) => selectNote(id),
        onRename: (id, title) => renameNote(id, title).catch(showError),
        onDelete: (id) => deleteNote(id).catch(showError),
    });
    renderFiles();
}

// Redraw only the "Open files" list (cheap — no disk access).
function renderFiles() {
    filesSection.hidden = openFiles.length === 0;
    const items = openFiles.map((f) => ({ path: f.path, name: f.name, dirty: isDirty(f) }));
    renderFileList(fileListEl, items, currentFile?.path, {
        onSelect: (path) => selectFile(path),
        onClose: (path) => closeFile(path).catch(showError),
    });
}

// ---- Saving notes -------------------------------------------------------

// The function autosave calls. Sends the open note's text to main.
async function saveCurrentNote() {
    if (!currentNote || currentNote.sealed) return; // a sealed note has no text to save
    setSaveState('Saving…');
    // copy, with the latest text, highlights and bookmarks
    const note = { ...currentNote, text: editor.getText(), ...editor.getMarks() };
    try {
        const { updatedAt } = await api.notes.save(note);
        currentNote = { ...note, updatedAt };
        setSaveState('Saved ✓');
        await refreshSidebar(); // the newest note moves to the top
    } catch (err) {
        setSaveState('Save failed ⚠');
        throw err; // re-throw so autosave knows it failed and retries later
    }
}

const autosaver = createAutosaver(saveCurrentNote, 1000);

// ---- Remembering open files (drafts) ------------------------------------

// Tell main which files are open, plus any unsaved text, so they survive a restart.
// The user's real files are NOT touched — drafts live in VaultPad's state.json.
async function rememberOpenFiles() {
    await api.files.remember(
        openFiles.map((f) => ({ path: f.path, draft: isDirty(f) ? textOf(f) : null })),
    );
}

// Same debounce idea as notes: typing in a file updates the drafts ~1 s after you stop.
const fileMemory = createAutosaver(rememberOpenFiles, 1000);

// ---- Editor -------------------------------------------------------------

const editor = createEditor(editorEl, {
    // Notes autosave; files only get marked as changed.
    onChange: () => {
        if (currentNote?.sealed) return; // (the lock screen covers the editor anyway)
        if (currentNote) {
            setSaveState('Editing…');
            autosaver.poke(); // restart the 1-second countdown
        } else if (currentFile) {
            setSaveState(isDirty(currentFile) ? 'Unsaved changes' : 'Saved ✓');
            renderFiles();     // update the • in the sidebar
            fileMemory.poke(); // keep the draft up to date
        }
    },
    onCursorMove: () => renderStatus(), // "Ln 3, Col 14" follows the cursor
});

// Status-bar language picker: recolor the text and remember the choice.
function changeLanguage(id) {
    editor.setLanguage(id);
    if (currentNote) {
        currentNote = { ...currentNote, language: id };
        autosaver.poke(); // a note's language is saved with the note
    } else if (currentFile) {
        currentFile.language = id; // a file's language only lasts while it's open
    }
    renderStatus();
}

// ---- Switching what's in the editor -------------------------------------

// Before showing something else: save/remember whatever is in the editor now.
async function leaveCurrent() {
    if (currentNote) {
        const leaving = currentNote;
        await autosaver.flush(); // notes: save now (a locked note still needs its key for this)
        currentNote = null;
        // Leaving a locked note locks it again: main throws its key away.
        if (leaving.locked && !leaving.sealed) await api.vault.forget(leaving.id);
    }
    if (currentFile) {
        currentFile.text = editor.getText(); // files: keep unsaved edits in memory
        currentFile = null;
    }
}

// ---- Notes --------------------------------------------------------------

async function openNote(id) {
    await leaveCurrent();                    // save/remember what's in the editor first
    currentNote = await api.notes.get(id);   // load the new one
    showNoteInEditor();
    await api.state.set({ lastNoteId: id }); // remember it for next launch
    setSaveState(currentNote.sealed ? 'Locked 🔒' : 'Saved ✓');
    await refreshSidebar();                  // highlight the new active item
}

// Put currentNote on screen: its text, or the lock screen if it's sealed.
function showNoteInEditor() {
    if (currentNote.sealed) {
        editor.load({ text: '' });            // nothing secret in the editor
        lockTitle.textContent = currentNote.title;
        lockScreen.hidden = false;
        editor.view.contentDOM.blur();        // typing must not go into the hidden editor
        unlockBtn.focus();                    // Enter → Unlock…
    } else {
        lockScreen.hidden = true;
        editor.load(currentNote);             // text + language + highlights + bookmarks
        editor.view.focus();                  // put the cursor in the editor
    }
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

// Open the last-used note, or the newest,
// or create one if there are none. Used at start-up and after closing a file.
async function openDefaultNote() {
    const state = await api.state.get();
    let list = await api.notes.list();

    if (list.length === 0) {
        list = [await api.notes.create('Welcome')];
    }

    const lastStillExists = list.some((n) => n.id === state.lastNoteId);
    await openNote(lastStillExists ? state.lastNoteId : list[0].id);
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

// ---- Locked notes -------------------------------------------------------
// The page only collects the password; main does all the encryption (main/vault.js).

const WRONG_PASSWORD = 'Wrong password. Try again.';

// Lock screen → Unlock…
async function unlockCurrentNote() {
    const note = currentNote;
    if (!note?.sealed) return;

    let unlocked = null;
    const ok = await askPassword({
        title: `Unlock "${note.title}"`,
        submitLabel: 'Unlock',
        onSubmit: async (password) => {
            const result = await api.vault.unlock(note.id, password);
            if (!result.ok) return WRONG_PASSWORD; // keeps the box open
            unlocked = result.note;
        },
    });
    if (!ok) return;

    // The user may have switched notes (e.g. Ctrl+N) while the box was open.
    if (currentNote !== note) {
        await api.vault.forget(note.id);
        return;
    }
    currentNote = unlocked;
    showNoteInEditor();
    setSaveState('Unlocked 🔓');
}

// Ctrl+L or the status-bar button.
//   normal note          → choose a password and lock it
//   locked + unlocked    → lock it right now (seal it again)
async function lockCurrentNote() {
    const note = currentNote;
    if (!note) {
        setSaveState('Only notes can be locked — disk files stay as they are');
        return;
    }
    if (note.sealed) return; // already locked and closed
    if (note.locked) {
        await sealCurrentNote();
        return;
    }

    await autosaver.flush(); // main encrypts the SAVED note, so save the latest text first
    const ok = await askPassword({
        title: `Lock "${note.title}"`,
        message: 'Choose a password. The note will be encrypted with it.',
        confirm: true,
        submitLabel: 'Lock note',
        // (async + no return value = "success, close the box"; main's errors still show in it)
        onSubmit: async (password) => {
            await api.vault.lock(note.id, password);
        },
    });
    if (!ok) return;

    if (currentNote === note) {
        currentNote = { ...currentNote, locked: true }; // stays open until you leave it
        setSaveState('Locked 🔒 — encrypted on disk');
    } else {
        await api.vault.forget(note.id);
    }
    await refreshSidebar();
}

// "Lock now": save, throw the key away, show the lock screen.
async function sealCurrentNote() {
    const note = currentNote;
    await autosaver.flush();
    await api.vault.forget(note.id);
    currentNote = await api.notes.get(note.id); // now a sealed stub
    showNoteInEditor();
    setSaveState('Locked 🔒');
}

// Menu → Remove Lock. Needs the password once more, on purpose.
async function removeLockFromCurrentNote() {
    const note = currentNote;
    if (!note?.locked) {
        setSaveState('This note is not locked');
        return;
    }
    if (note.sealed) {
        setSaveState('Unlock the note first');
        return;
    }

    await autosaver.flush();
    const ok = await askPassword({
        title: `Remove lock from "${note.title}"`,
        message: 'The note will be saved WITHOUT encryption again.',
        submitLabel: 'Remove lock',
        onSubmit: async (password) => {
            const result = await api.vault.removeLock(note.id, password);
            if (!result.ok) return WRONG_PASSWORD;
        },
    });
    if (!ok) return;

    if (currentNote === note) {
        currentNote = { ...currentNote, locked: false };
        setSaveState('Lock removed');
    }
    await refreshSidebar();
}

// ---- Disk files ---------------------------------------------------------

// Show an already-opened file in the editor.
async function showFile(file) {
    await leaveCurrent();
    lockScreen.hidden = true; // in case a sealed note was on screen
    currentFile = file;
    editor.load(file); // text + language
    if (file.savedText === null) {
        setSaveState('File missing on disk — Ctrl+S saves it again');
    } else {
        setSaveState(isDirty(file) ? 'Unsaved changes' : 'Saved ✓');
    }
    await refreshSidebar();
    editor.view.focus();
}

function selectFile(path) {
    if (currentFile && currentFile.path === path) return;
    const file = openFiles.find((f) => f.path === path);
    if (file) showFile(file).catch(showError);
}

// Ctrl+O: ask main to show the Open dialog and read the file.
async function openFileFromDisk() {
    const result = await api.files.open(); // null = cancelled, or main already showed an error
    if (!result) return;

    // Opening a file that's already open just switches to it.
    let file = openFiles.find((f) => f.path === result.path);
    if (!file) {
        file = {
            path: result.path,
            name: fileNameOf(result.path),
            language: languageForFile(result.path), // .py → Python, .js → JavaScript …
            savedText: result.text, // what's on disk
            text: result.text,      // what's being edited (kept while the file isn't shown)
        };
        openFiles.push(file);
        fileMemory.poke(); // remember it for next launch
    }
    await showFile(file);
}

// At start-up: bring back the files that were open last time, with their drafts.
async function restoreOpenFiles() {
    const restored = await api.files.restore();
    openFiles = restored.map((r) => ({
        path: r.path,
        name: fileNameOf(r.path),
        language: languageForFile(r.path),
        savedText: r.diskText,                 // null if the file is gone from disk
        text: r.draft ?? r.diskText ?? '',     // unsaved text if there was some
    }));
    renderFiles();
}

// Write the open file to disk. targetPath null → main shows "Save As".
async function saveFileTo(targetPath) {
    const file = currentFile;
    const text = editor.getText(); // capture NOW — typing may continue while we wait
    const savedPath = await api.files.save({ path: targetPath, text, suggestedName: file.name });
    if (!savedPath) return; // cancelled, or main already showed an error

    file.path = savedPath; // may be new after Save As
    file.name = fileNameOf(savedPath);
    file.savedText = text;
    file.text = text;
    setSaveState('Saved ✓');
    renderFiles();
    fileMemory.poke(); // saved → the draft is no longer needed
}

// Ctrl+S
async function save() {
    if (currentNote) {
        await autosaver.flush(); // notes save themselves; Ctrl+S just does it right now
    } else if (currentFile) {
        await saveFileTo(currentFile.path);
    }
}

// Ctrl+Shift+S
async function saveAs() {
    if (currentNote) {
        if (currentNote.sealed) {
            setSaveState('Unlock the note first');
            return;
        }
        // A locked note's text is about to leave the vault — make sure that's intended.
        if (currentNote.locked && !confirm(
            `"${currentNote.title}" is locked.\nExporting saves its text to a file WITHOUT encryption.\nExport anyway?`,
        )) {
            return;
        }
        // Export: write the note's text to a file. The note stays in the library.
        const savedPath = await api.files.save({
            path: null,
            text: editor.getText(),
            suggestedName: `${currentNote.title}.txt`,
        });
        if (savedPath) setSaveState(`Exported to ${fileNameOf(savedPath)} ✓`);
    } else if (currentFile) {
        await saveFileTo(null);
    }
}

// × on a file, or Ctrl+W.
async function closeFile(path) {
    const file = openFiles.find((f) => f.path === path);
    if (!file) return;
    if (isDirty(file) && !confirm(`"${file.name}" has unsaved changes.\nClose it and lose them?`)) {
        return;
    }

    const wasShown = file === currentFile;
    if (wasShown) currentFile = null; // so leaveCurrent() won't keep its text
    openFiles = openFiles.filter((f) => f !== file);
    fileMemory.poke(); // forget it (and its draft) for next launch

    if (wasShown) {
        await openDefaultNote(); // the editor needs something to show
    } else {
        renderFiles();
    }
}

// ---- Menu & buttons -----------------------------------------------------

// Menu action name → what to do. Unknown names are ignored.
const menuActions = {
    'new-note': () => createNote(),
    'open-file': () => openFileFromDisk(),
    save: () => save(),
    'save-as': () => saveAs(),
    'close-file': () => (currentFile ? closeFile(currentFile.path) : undefined),
    lock: () => lockCurrentNote(),
    'remove-lock': () => removeLockFromCurrentNote(),
    'toggle-theme': () => toggleTheme(),
};
// Editor commands (Edit and Format menus) all go straight to the editor.
for (const name of ['undo', 'redo', 'find', 'highlight', 'bookmark', 'next-bookmark', 'prev-bookmark', 'bullets', 'numbers']) {
    menuActions[name] = () => editor.run(name);
}

api.onMenu((action) => {
    const run = menuActions[action];
    // Promise.resolve(…) turns any result (Promise or not) into a Promise, so .catch works.
    if (run) Promise.resolve(run()).catch(showError);
});

newNoteBtn.addEventListener('click', () => createNote().catch(showError));
unlockBtn.addEventListener('click', () => unlockCurrentNote().catch(showError));
// (Keyboard shortcuts like Ctrl+N live in main/menu.js as menu accelerators.)

// Ctrl+L is the exception: CodeMirror uses Ctrl+L for "select line" and would swallow it
// before the menu sees it. A listener on `document` with capture: true runs FIRST
// (events travel down from document to the editor), so we catch it here.
document.addEventListener('keydown', (event) => {
    if (event.ctrlKey && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'l') {
        event.preventDefault();
        if (document.querySelector('dialog[open]')) return; // a password box is already open
        event.stopPropagation(); // the editor never sees it
        lockCurrentNote().catch(showError);
    }
}, true);

// ---- Start-up -----------------------------------------------------------

// When the window is closing: save the note AND remember open files, right now
// (main waits for this). Promise.all runs both at once and waits for both.
api.onBeforeClose(() => Promise.all([autosaver.flush(), fileMemory.flush()]));

async function start() {
    await restoreOpenFiles();
    await openDefaultNote();
}

start().catch((err) => {
    console.error(err);
    statusEl.textContent = 'Could not load notes ⚠ (see DevTools console)';
});