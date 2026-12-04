// main.js - the "main process": Electron starts here.
// This is Node.js code: it can use the computer (files, windows),
// but it has no web page of its own.

// Pull in three things from Electron:
// app            → controls the whole application's life (start, quit) 
// BrowserWindow  → lets us create a window
// ipcMain        → listens for messages from the bridge
// nativeTheme    → tells Windows "this app is light/dark" (title bar, scrollbars, menus)
const { app, BrowserWindow, ipcMain, nativeTheme } = require('electron');

// Node's built-in helper for building file paths that work on any OS.
const path = require('node:path');

const { createNotesStore } = require('./main/notes-store.js');
const { registerIpc } = require('./main/ipc.js');
const { buildMenu } = require('./main/menu.js');
const { applyTheme, THEME_BACKGROUND } = require('./main/theme.js');

let store; // the notes store, created once Electron is ready

// A function that creates our main window.
// We put it in a function so we can call it again if needed.
async function createWindow() {
    // Start in the theme the user picked last time.
    const { theme } = await store.readState();
    const startTheme = applyTheme(theme);

    const win = new BrowserWindow({
        width: 1100,        // starting size in pixels
        height: 720,
        minWidth: 600,      // the user can't shrink it smaller than this
        minHeight: 400,
        show: false,        // stay hidden until the page is drawn (avoids a white flash)
        backgroundColor: THEME_BACKGROUND[startTheme], // the color behind the page while it loads

        // webPreferences = security settings for the web page inside the window.
        // These three lines are the most important security decision in the app.
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),    // load our bridge into the page before the page's own code runs 
            contextIsolation: true,     // the page and Electron's internals live in separate worlds
            nodeIntegration: false,     // the page can NOT use Node.js (no reading your files)
            sandbox: true,              // run the page in Chromium's locked-down sandbox 
        },
    });

    // Load our web page into the window.
    // __dirname = "the folder this file is in", so this works wherever the app is installed.
    // ?theme=dark in the URL lets the page pick its colors before its first paint
    // (asking over IPC would take a moment → a flash of the wrong theme).
    win.loadFile(path.join(__dirname, 'src', 'index.html'), { query: { theme: startTheme } });

    // When the page has finished drawing, show the window.
    win.once('ready-to-show', () => {
        win.show();
    });

    saveBeforeClose(win);
    buildMenu(win);     // File / Edit / View menu bar
}

// Don't let the window close until the page has saved.
function saveBeforeClose(win) {
    let closing = false;        // are we already waiting for the page?
    let readyToClose = false;   // has the page said "done" (or did we give up waiting) ?

    // 'close' fires when the user clicks ✕ — BEFORE the window actually closes.
    win.on('close', (event) => {
        if (readyToClose) return;   // second time round: let it close normally

        event.preventDefault();     // "not yet!" — cancels this close
        if (closing) return;        // user clicked ✕ twice: we're already waiting
        closing = true;

        // Runs when the page answers OR after 2 seconds, whichever comes first.
        const finish = () => {
            clearTimeout(timer);                                    // stop the 2-second timer
            ipcMain.removeListener('app:close-ready', finish);      // stop listening for "done" 
            readyToClose = true;
            win.close();                                            // close for real this time
        };

        // Safety net: if the page is frozen and never answers, close anyway.
        const timer = setTimeout(finish, 2000);

        ipcMain.once('app:close-ready', finish);       // wait for the page's "done"
        win.webContents.send('app:before-close');      // tell the page "save now!"
    });
}

// Electron needs a moment to start up. whenReady() is a Promise that
// resolves when it's safe to create windows. Then we create ours.
app.whenReady().then(() => {
    // Notes live in Electron's per-user folder: %APPDATA%\vaultpad
    store = createNotesStore(app.getPath('userData'));
    registerIpc(store);

    return createWindow();
}).then(() => {
    // macOS only: clicking the dock icon with no windows open should reopen one.
    // (Harmless on Windows, and it keeps the app cross-platform.)
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

// On Windows, closing the last window should quit the app.
// (Mac apps traditionally stay running, hence the 'darwin' check.)
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});