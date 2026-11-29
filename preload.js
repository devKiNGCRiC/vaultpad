// preload.js - the BRIDGE between the page and the main process.

// It runs before the page loads and is the ONLY code allowed to talk to the main process.
// Whatever we put in the exposeInMainWorld() becomes available to the page as window.vaultpad - nothing else gets through.

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vaultpad', {
    // ping() sends a message on the 'app:ping' channel and returns a Promise that resolves with whatever main.js answers.

    // We wrap invoke() in our own small function on purpose: the page gets "ping", NOT ipcRenderer itself. 
    // If we exposed ipcRenderer, the page could send ANY message on ANY channel — that would defeat the whole bridge.
    ping: () => ipcRenderer.invoke('app:ping'),
})