// main.js - the "main process": Electron start here.
// This is Node.js code: it can use the computer (files, windows),
// but it has no web pages of it's own

// Pull in three things from Electron:
// app            → controls the whole application's life (start, quit) 
// BrowserWindow  → lets us create a window
// ipcMain        → listens for messages from the bridge
const { app, BrowserWindow, ipcMain } = require('electron');

// Node's built-in helper for building files paths that work on any OS.
const path = require('node:path');

// A function that creates our main window.
// We put it in a function so we can call it again if needed.
function createWindow() {
    const win = new BrowserWindow({
        width: 1100,        // starting size in pixels
        height: 720,
        minWidth: 600,      // the user can't shrink it smaller than this
        minHeight: 400, 
        show: false,        // stay hidden until the page is drawn (avoids a white flash)
        backgroundColor: '#fafafa',

        // webPreference = security settings for the web page inside the window.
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
    win.loadFile(path.join(__dirname, 'src', 'index.html'));

    // When the page has finished drawing, show the window.
    win.once('ready-to-show', () => {
        win.show();
    });
}

// Electron needs a moment to start up. whenReady() is a Promise that
// resolves when it's safe to create windows. Then we create ours.
app.whenReady().then(() => {
    // answer the 'app:ping' channel.
    // Register handlers BEFORE creating the window, so they exist by the time the page starts sending messages.
    ipcMain.handle('app:ping', () => 'pong');

    createWindow();

    //macOS only: clicking the dock icon with no windows open should reopen one.
    // (Harmless on Windows, and it keeps te app cross-platform.)
    app.on('activate', () => {
        if(BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

// On Windows, closing the last window should quit the app.
// (Mac apps traditionally stay running, hence the 'darwin' check.)
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});