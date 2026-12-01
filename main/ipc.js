// main/ipc.js — every IPC channel the page can use, in one place.
// Each handler: receive a request from the bridge → check it → do the work → answer.

const { ipcMain } = require('electron');
const crypto = require('node:crypto');   // Node's built-in crypto — here just for random ids
const { title } = require('node:process');

// The page decides WHAT to save, but main decides the SHAPE of what gets written.
// We build a brand-new object with only the fields we expect, each converted to the right type.
// Anything extra the page sent is simply dropped.
function cleanNote(input) {
    return {
        id: String(input.id),                                   // the stor validates it
        title: String(input.title ?? 'Untitled').slice(0,200),
        language: String(input.language ?? 'plain'),
        updatedAt: new Date().toISOString(),                    // main sets the time, not the page
        locked: false,
        text: String(input.text ?? ''),
        highlights: Array.isArray(input.highlights) ? input.highlights : [],
        bookmarks: Array.isArray(input.bookmarks) ? input.bookmarks : [],
    };
}

// (?? = "use the right side if the left is null or undefined")

// Only these settings may be changed by the page.
const STATE_KEYS = ['lastNoteId', 'theme', 'drafts'];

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
        const note = cleanNote({
            id: crypto.randomUUID(),
            title: typeof title === 'string' && title.trim() ? title.trim : 'Untitled',
        });
        await store.write(note);
        return note;
    });

    // Save a note the page sends us. We answer with the time we saved it.
    ipcMain.handle('notes:save', async (_event, note) => {
        const clean = cleanNote(note);
        await store.write(clean);
        return { updatedAt: clean.updatedAt };
    });

    // App settings.
    ipcMain.handle('state:get', () => store.readState());

    // Change SOME settings: read current, copy over only the allowed keys, save.
    ipcMain.handle('state:set', async (_event, partial) => {
        const next = await store.readState();
        if (partial && typeof partial === 'object') {
            for (const key of STATE_KEYS) {
                if (key in partial) next[key] = partial[key];
            }
        }
        await store.writeState(next);
        return next;
    });
}

module.exports = { registerIpc };