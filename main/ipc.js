// main/ipc.js — every IPC channel the page can use, in one place.
// Each handler: receive a request from the bridge → check it → do the work → answer.

const { ipcMain, dialog, BrowserWindow } = require('electron');
const crypto = require('node:crypto');   // Node's built-in crypto — here just for random ids
const { readTextFile, writeTextFile } = require('./files.js');

// File-type choices shown in the Open/Save dialogs.
const FILE_FILTERS = [
    { name: 'All files', extensions: ['*'] },
    { name: 'Text & code', extensions: ['txt', 'md', 'js', 'py', 'json', 'html', 'css'] },
];

// Paths the USER picked in an Open/Save dialog during this session.
// main only writes to these without asking. A Set is like an array,
// but it holds each value once and checks "is X in here?" instantly.
const allowedPaths = new Set();

// The page decides WHAT to save, but main decides the SHAPE of what gets written.
// We build a brand-new object with only the fields we expect, each converted to the right type.
// Anything extra the page sent is simply dropped.

// One place for the title rules: trimmed, max 200 characters, never empty.
function cleanTitle(value) {
    const title = typeof value === 'string' ? value.trim() : '';
    return title ? title.slice(0, 200) : 'Untitled';
}

function cleanNote(input) {
    return {
        id: String(input.id),                                   // the store validates it
        title: cleanTitle(input.title),
        language: String(input.language ?? 'plain'),
        updatedAt: new Date().toISOString(),                    // main sets the time, not the page
        locked: false,
        text: String(input.text ?? ''),
        highlights: Array.isArray(input.highlights) ? input.highlights : [],
        bookmarks: Array.isArray(input.bookmarks) ? input.bookmarks : [],
    };
}

// (?? = "use the right side if the left is null or undefined")

// Only these settings may be changed by the page through 'state:set'.
// (openFiles is NOT here: it goes through 'files:remember', which checks every path.)
const STATE_KEYS = ['lastNoteId', 'theme'];

/**
 * Register all IPC handlers. Call once, before creating the window.
 * @param store – the object from createNotesStore() 
*/
function registerIpc(store) {
    // List notes for the sidebar (summaries, no text).
    ipcMain.handle('notes:list', () => store.list());

    // One full note. The first handler argument is always the event; we don't need it,
    // and the leading underscore in _event says "intentionally unused".
    ipcMain.handle('notes:get', (_event, id) => store.read(id));

    // A new, empty note with a random unique id like "3f2a9c1e-…".
    ipcMain.handle('notes:create', async (_event, title) => {
        const note = cleanNote({ id: crypto.randomUUID(), title });
        await store.write(note);
        return note;
    });

    // Save a note the page sends us. We answer with the time we saved it.
    ipcMain.handle('notes:save', async (_event, note) => {
        const clean = cleanNote(note);
        await store.write(clean);
        return { updatedAt: clean.updatedAt };
    });

    // Rename: read the note from disk, change only its title, save it back.
    ipcMain.handle('notes:rename', async (_event, id, title) => {
        const note = await store.read(id);
        const clean = cleanNote({ ...note, title });
        await store.write(clean);
        return { title: clean.title, updatedAt: clean.updatedAt };
    });

    // Delete a note's file
    ipcMain.handle('notes:remove', (_event, id) => store.remove(id));

    // Show the Open dialog, read the chosen file, send back { path, text }.
    // Returns null if the user cancelled, or if the file couldn't be opened.
    ipcMain.handle('files:open', async (event) => {
        // The window that sent the request — the dialog attaches to it (modal).
        const win = BrowserWindow.fromWebContents(event.sender);
        const result = await dialog.showOpenDialog(win, {
            properties: ['openFile'],
            filters: FILE_FILTERS,
        });
        if (result.canceled || result.filePaths.length === 0) return null;

        const filePath = result.filePaths[0];
        try {
            const text = await readTextFile(filePath);
            allowedPaths.add(filePath); // the user chose it → OK to save back to it later
            return { path: filePath, text };
        } catch (err) {
            // Friendly errors are written for the user; anything else gets a generic prefix.
            const message = err.friendly ? err.message : `Unexpected error: ${err.message}`;
            dialog.showErrorBox('Could not open file', message);
            return null;
        }
    });

    // Save text to a file. If the path isn't one the user picked, show Save As.
    // Returns the path it saved to, or null if cancelled/failed.
    ipcMain.handle('files:save', async (event, request = {}) => {
        const { path: requestedPath, text, suggestedName } = request;
        let filePath = allowedPaths.has(requestedPath) ? requestedPath : null;

        if (!filePath) {
            const win = BrowserWindow.fromWebContents(event.sender);
            const result = await dialog.showSaveDialog(win, {
                defaultPath: requestedPath || suggestedName || 'Untitled.txt',
                filters: FILE_FILTERS,
            });
            if (result.canceled || !result.filePath) return null;
            filePath = result.filePath;
            allowedPaths.add(filePath);
        }

        try {
            await writeTextFile(filePath, String(text ?? ''));
            return filePath;
        } catch (err) {
            dialog.showErrorBox('Could not save file', err.message);
            return null;
        }
    });

    // Remember which files are open (and their unsaved text) so they come back after a restart.
    // list = [{ path, draft }] — draft is the unsaved text, or null if there are no unsaved changes.
    // Only paths the user picked in a dialog are kept: the page can't sneak in other paths
    // that 'files:restore' would later read from disk.
    ipcMain.handle('files:remember', async (_event, list) => {
        const openFiles = (Array.isArray(list) ? list : [])
            .filter((f) => f && allowedPaths.has(f.path))
            .map((f) => ({ path: f.path, draft: typeof f.draft === 'string' ? f.draft : null }));
        await store.updateState((state) => ({ ...state, openFiles }));
    });

    // At start-up: reopen the files that were open last time.
    // Returns [{ path, diskText, draft }] — diskText is null if the file is gone.
    ipcMain.handle('files:restore', async () => {
        const { openFiles } = await store.readState();
        const restored = [];
        for (const { path: filePath, draft } of openFiles) {
            let diskText = null;
            try {
                diskText = await readTextFile(filePath);
            } catch {
                // Moved, deleted or unreadable. Keep it only if it has unsaved text worth saving.
                if (draft === null) continue;
            }
            // The user picked this file in an earlier session, so saving back to it is OK.
            allowedPaths.add(filePath);
            restored.push({ path: filePath, diskText, draft });
        }
        return restored;
    });

    // App settings.
    ipcMain.handle('state:get', () => store.readState());

    // Change SOME settings: copy over only the allowed keys, save.
    // updateState() queues the change, so it can't collide with 'files:remember'.
    ipcMain.handle('state:set', (_event, partial) =>
        store.updateState((state) => {
            const next = { ...state };
            if (partial && typeof partial === 'object') {
                for (const key of STATE_KEYS) {
                    if (key in partial) next[key] = partial[key];
                }
            }
            return next;
        }),
    );
}

module.exports = { registerIpc };