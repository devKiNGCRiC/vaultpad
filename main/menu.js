// main/menu.js — the app's menu bar (File / Edit / View).
// Menu items don't DO the work themselves: most just tell the page
// "the user chose X" and the page decides what that means.

const { Menu } = require('electron');

function buildMenu(win) {
    // Returns a click handler that sends `action` to the page on 'menu:action'.
    const send = (action) => () => win.webContents.send('menu:action', action);

    const template = [
        {
            label: '&File', // "&" = Alt+F opens this menu (the F gets underlined)
            submenu: [
                { label: 'New Note', accelerator: 'CmdOrCtrl+N', click: send('new-note') },
                { label: 'Open File…', accelerator: 'CmdOrCtrl+O', click: send('open-file') },
                { type: 'separator' },
                { label: 'Save', accelerator: 'CmdOrCtrl+S', click: send('save') },
                { label: 'Save As…', accelerator: 'CmdOrCtrl+Shift+S', click: send('save-as') },
                { type: 'separator' },
                { label: 'Close File', accelerator: 'CmdOrCtrl+W', click: send('close-file') },
                { type: 'separator' },
                // Ctrl+L is caught by the page itself (see renderer.js), so it isn't registered here.
                { label: 'Lock Note…', accelerator: 'CmdOrCtrl+L', registerAccelerator: false, click: send('lock') },
                { label: 'Remove Lock…', click: send('remove-lock') },
                { type: 'separator' },
                { role: 'quit', label: 'Exit' }, // closes the window → our save-before-close still runs
            ],
        },
        {
            label: '&Edit',
            submenu: [
                // registerAccelerator: false → SHOW "Ctrl+Z" in the menu, but don't grab
                // the key. The editor (CodeMirror) handles Ctrl+Z itself, with its own
                // per-note undo history. Clicking the menu item asks the page instead.
                { label: 'Undo', accelerator: 'CmdOrCtrl+Z', registerAccelerator: false, click: send('undo') },
                { label: 'Redo', accelerator: 'CmdOrCtrl+Y', registerAccelerator: false, click: send('redo') },
                { type: 'separator' },
                // Roles = ready-made actions Electron already knows how to do.
                { role: 'cut' },
                { role: 'copy' },
                { role: 'paste' },
                { role: 'selectAll' },
                { type: 'separator' },
                { label: 'Find…', accelerator: 'CmdOrCtrl+F', registerAccelerator: false, click: send('find') },
                { label: 'Replace…', accelerator: 'CmdOrCtrl+H', registerAccelerator: false, click: send('find') },
            ],
        },
        {
            // Every key here is handled by the editor itself (src/editor/*), so none are registered.
            label: 'F&ormat',
            submenu: [
                { label: 'Highlight', accelerator: 'CmdOrCtrl+Shift+H', registerAccelerator: false, click: send('highlight') },
                { type: 'separator' },
                { label: 'Bulleted List', accelerator: 'CmdOrCtrl+Shift+8', registerAccelerator: false, click: send('bullets') },
                { label: 'Numbered List', accelerator: 'CmdOrCtrl+Shift+7', registerAccelerator: false, click: send('numbers') },
                { type: 'separator' },
                { label: 'Toggle Bookmark', accelerator: 'CmdOrCtrl+F2', registerAccelerator: false, click: send('bookmark') },
                { label: 'Next Bookmark', accelerator: 'F2', registerAccelerator: false, click: send('next-bookmark') },
                { label: 'Previous Bookmark', accelerator: 'Shift+F2', registerAccelerator: false, click: send('prev-bookmark') },
            ],
        },
        {
            label: '&View',
            submenu: [
                { label: 'Toggle Dark Theme', accelerator: 'CmdOrCtrl+Shift+D', click: send('toggle-theme') },
                { type: 'separator' },
                { role: 'zoomIn' },
                { role: 'zoomOut' },
                { role: 'resetZoom' },
                { type: 'separator' },
                { role: 'togglefullscreen' },
                { type: 'separator' },
                { role: 'toggleDevTools' }, // keep for development (Ctrl+Shift+I)
            ],
        },
    ];

    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

module.exports = { buildMenu };