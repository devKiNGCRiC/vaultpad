// preload.js — the bridge. The page can use exactly what's listed here, nothing more.

// It runs before the page loads and is the ONLY code allowed to talk to the main process.
// Whatever we put in the exposeInMainWorld() becomes available to the page as window.vaultpad - nothing else gets through.

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vaultpad', {
    // Notes: each function sends one message on one channel and returns a Promise.
    notes: {
        list: () => ipcRenderer.invoke('notes:list'),
        get: (id) => ipcRenderer.invoke('notes:get', id),
        create: (title) => ipcRenderer.invoke('notes:create', title),
        save: (note) => ipcRenderer.invoke('notes:save', note),
        rename: (id, title) => ipcRenderer.invoke('notes:rename', id, title),
        remove: (id) => ipcRenderer.invoke('notes:remove', id),
    },

    // Locked notes. unlock/removeLock answer { ok: true, note } or { ok: false, reason }.
    vault: {
        lock: (id, password) => ipcRenderer.invoke('vault:lock', id, password),
        unlock: (id, password) => ipcRenderer.invoke('vault:unlock', id, password),
        removeLock: (id, password) => ipcRenderer.invoke('vault:removeLock', id, password),
        forget: (id) => ipcRenderer.invoke('vault:forget', id),
    },

    // App settings.
    state: {
        get: () => ipcRenderer.invoke('state:get'),
        set: (partial) => ipcRenderer.invoke('state:set', partial),
    },

    // Files on the user's PC.
    files: {
        open: () => ipcRenderer.invoke('files:open'),
        save: (request) => ipcRenderer.invoke('files:save', request),
        remember: (list) => ipcRenderer.invoke('files:remember', list),
        restore: () => ipcRenderer.invoke('files:restore'),
    },

    // Menu clicks / shortcuts. We pass only the action name (a string) to the page,
    // never Electron's event object.
    onMenu: (callback) => {
        ipcRenderer.on('menu:action', (_event, action) => callback(action));
    },

    // The page gives us an async function to run before the window closes.
    // When main says 'app:before-close', we run it, then reply 'app:close-ready'.
    //
    // Notice: the page's callback never receives Electron's event object —
    // passing that through the bridge would leak access we don't want the page to have.
    onBeforeClose: (callback) => {
        ipcRenderer.on('app:before-close', async () => {
            try {
                await callback();
            } catch (err) {
                console.error('Saving before close failed: ', err);
            } finally {
                // finally ALWAYS runs — success or error — so the window can always close.
                ipcRenderer.send('app:close-ready');
            }
        });
    },
});