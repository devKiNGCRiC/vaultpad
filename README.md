<p align="center">
  <img src="build/icon.png" width="96" alt="VaultPad logo" />
</p>

<h1 align="center">VaultPad</h1>

<p align="center">
  A stylish, secure notepad for Windows: for stories, scripts and code.<br/>
  Highlights, bookmarks, lists, code coloring, dark mode, and password-locked notes.
</p>

<p align="center">
  <img src="docs/screenshots/light-markdown.png" width="49%" alt="Writing in Markdown, light theme" />
  <img src="docs/screenshots/dark-code.png" width="49%" alt="JavaScript with code coloring, dark theme" />
</p>

---

## Features

- **Notes library.** Notes save themselves as you type and come back exactly where you left off.
- **Never lose text.** Like Windows Notepad, files with unsaved changes are restored after you close the app.
- **Open and save any text file:** `.txt`, `.md`, `.js`, `.py`, `.json`, `.html`, `.css` and more.
- **Code coloring** for JavaScript, TypeScript, Python, HTML, CSS, JSON and Markdown, picked automatically from the file extension.
- **Marker highlights.** Select text and press `Ctrl+Shift+H`. Highlights stay on the right words as you edit.
- **Bookmarks.** Mark a line with `Ctrl+F2` and jump between marks with `F2`.
- **Bullet and numbered lists** that continue when you press Enter.
- **Find & replace** (`Ctrl+F` / `Ctrl+H`).
- **🔒 Locked notes.** Protect any note with a password. Its text is encrypted on disk (AES-256-GCM).
- **Light and dark themes**, including the Windows title bar.

<p align="center">
  <img src="docs/screenshots/highlights-bookmarks-lists.png" width="49%" alt="Highlights, bookmarks and a numbered list" />
  <img src="docs/screenshots/locked-note.png" width="49%" alt="A locked note" />
</p>

## Download

Get the latest version from the [**Releases**](https://github.com/devKiNGCRiC/vaultpad/releases) page:

- **`VaultPad-Setup-x.y.z.exe`** installs VaultPad, adding it to the Start menu, with an uninstaller.
- **`VaultPad-Portable-x.y.z.exe`** is a single file you just double-click, with no install.

> The app isn't code-signed, so Windows SmartScreen may say *"Windows protected your PC"*.
> Click **More info → Run anyway**.

## Keyboard shortcuts

| Action | Keys |
|---|---|
| New note | `Ctrl+N` |
| Open file / Save / Save As | `Ctrl+O` / `Ctrl+S` / `Ctrl+Shift+S` |
| Close file | `Ctrl+W` |
| Find / Replace | `Ctrl+F` / `Ctrl+H` |
| Highlight selection | `Ctrl+Shift+H` |
| Bulleted / numbered list | `Ctrl+Shift+8` / `Ctrl+Shift+7` |
| Toggle bookmark | `Ctrl+F2` |
| Next / previous bookmark | `F2` / `Shift+F2` |
| Lock note | `Ctrl+L` |
| Dark / light theme | `Ctrl+Shift+D` |

## How locked notes work

- Your password is turned into a key with **scrypt**, a deliberately slow function that makes password guessing expensive. Every note has its own random salt.
- The note's text, highlights and bookmarks are encrypted with **AES-256-GCM**, with a fresh random IV on every save. GCM also detects any change to the encrypted data.
- The password is never stored. The key exists only in memory while the note is open, and it's wiped when you leave the note.
- A locked note is **never** written to disk as plain text. The main process refuses to save it without the key.
- **There is no password recovery.** If you forget the password, the note can't be opened.
- Note titles are not encrypted, so the sidebar can show them.

## Privacy and security

- Everything stays on your PC, in `%APPDATA%\VaultPad`. No accounts, no internet, no tracking.
- The app follows Electron's security guidelines:
  - the page runs sandboxed, with context isolation and no Node.js access;
  - a strict Content Security Policy;
  - a small preload "bridge" that exposes only the functions the page needs;
  - every request from the page is checked in the main process (note ids, file paths, settings).

## Build from source

You need [Node.js](https://nodejs.org/) 20 or newer.

```bash
git clone https://github.com/devKiNGCRiC/vaultpad.git
cd vaultpad
npm install
npm start        # run the app
npm test         # run the tests
npm run dist     # build the installer + portable exe into release/
```

## Project structure

```
main.js              app start-up, window, save-before-close
preload.js           the bridge between the page and the main process
main/
  notes-store.js     notes as JSON files, atomic writes
  vault.js           locked-note rules (encrypt on save, keys in memory)
  crypto-vault.js    scrypt + AES-256-GCM
  ipc.js             every message the page can send, validated
  files.js           reading / writing your text files safely
  menu.js, theme.js  menu bar, native light/dark
src/
  index.html, styles.css, logo.svg
  renderer.js        the page: connects editor, sidebar, menu, autosave
  editor/            CodeMirror setup, languages, highlights, bookmarks, lists, code colors
  sidebar.js, statusbar.js, password-dialog.js, autosave.js
test/                node:test unit tests
scripts/make-icon.js draws the app icon
```

## Built with

[Electron](https://www.electronjs.org/) · [CodeMirror 6](https://codemirror.net/) · [esbuild](https://esbuild.github.io/) · [electron-builder](https://www.electron.build/) · Node's built-in `crypto` and `node:test`

## Author

Built by **[devKiNGCRiC](https://github.com/devKiNGCRiC)**, my first desktop app, made while learning Electron from zero.
Follow the build on X: [KiNGCRiC28](https://x.com/KiNGCRiC28)

## License

ISC
