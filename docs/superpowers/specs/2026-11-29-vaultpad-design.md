# VaultPad — Design

*Date: 2026-11-29 · Deadline for first demo: Saturday 2026-12-05 · Name "VaultPad" is a placeholder*

## 1. Intent

A stylish, easy-to-use desktop notepad for Windows, built for a community "Task 001: Notepad" build challenge and shared publicly on X / Instagram as a build-in-public series.

The **primary goal is learning** how to build desktop apps. The builder has web/JavaScript experience but has never made a desktop app. The builder types every line themselves; the guide (Claude) supplies the code in small steps, with comments and plain-language explanations, never creating project files on their behalf.

## 2. Goals (for Saturday's demo)

1. **Notes library**: a sidebar list of notes stored inside the app (create, rename, delete, switch).
2. **Never lose text (Windows Notepad-style)**: every note autosaves while typing; closing and reopening the app restores everything, including the last-open note. No "Save?" prompts for library notes.
3. **Open / save normal files** (`.txt`, `.js`, `.py`, `.md` …) from disk. Unsaved edits to an opened file are kept as a draft across restarts until saved or discarded.
4. **Code coloring**: per-note language setting (Plain text, JavaScript, Python, HTML, CSS, Markdown, JSON at minimum).
5. **Marker highlights**: select text, press a shortcut, and the text gets a yellow highlight. Press it again to remove. Highlights stay where they belong when text before them is edited.
6. **Bookmarks**: toggle a bookmark on a line (icon in the left margin) and jump to the next/previous bookmark with shortcuts.
7. **Locked notes**: any note can be locked with a password. On disk it is encrypted; it is unreadable without the password.
8. **Find & replace** (Ctrl+F / Ctrl+H).
9. **Light / dark theme** toggle, status bar (line/column, language, save state), and a clean "stylish" look.
10. **A runnable Windows `.exe`** for the demo video.

## 3. Non-goals (not for Saturday; possible later posts)

- Cloud sync, accounts, sharing.
- Tabs/split view (the sidebar is the switcher).
- Rich text (bold/italic fonts, images). This is a text/code notepad.
- Global "quick capture" hotkey, auto-lock on idle, clipboard auto-clear. These are good **stretch features** if time allows.
- Mac/Linux builds (Electron makes them possible later).

## 4. Anti-goals (would count as failure even if it "works")

- **The builder can't explain their own app.** Every step must be understood, not just copied.
- **A locked note's text ever touches disk unencrypted**, including autosave, drafts or temp files.
- **Text is lost** on crash, close or restart.
- **Feature pile-up with nothing finished by Saturday.** Fewer features that work beat many half-done ones.
- Insecure Electron defaults (web page with full Node.js access).

## 5. Constraints

- Windows 11. Node.js v24 and npm are already installed; Rust and .NET are not.
- Builder is a beginner at desktop development: one concept per step, and run the app after every step.
- Six days. Each step should take roughly 30–90 minutes of typing plus understanding.
- Only well-known, maintained libraries. **No home-made cryptography.**

## 6. Approaches considered

| Option | Trade-off | Verdict |
|---|---|---|
| **Electron** (JS + HTML/CSS) | Reuses the builder's web skills; Node has built-in crypto; large app (~150 MB) | **Chosen** |
| Tauri (Rust + web UI) | Tiny and fast, but means learning Rust and installing C++ build tools at the same time | Later project |
| JavaFX (Java) | Java already installed, but dated look and less transferable | Rejected |

Editor component options: plain `<textarea>` (can't do code coloring or marker highlights), **CodeMirror 6** (code coloring, text decorations, margin markers and search built in; moderate size), Monaco (VS Code's editor; heavy and overkill). **CodeMirror 6 chosen.**

## 7. Design decisions

### 7.1 App structure (Electron's three parts)

```
notepad/
├─ package.json
├─ main.js            ← "main process": creates the window, menus, reads/writes files, encryption
├─ preload.js         ← secure bridge: exposes a small, named API to the page
├─ src/
│  ├─ index.html      ← the window's layout
│  ├─ styles.css      ← look & themes
│  ├─ renderer.js     ← UI logic: sidebar, editor, status bar
│  └─ editor/         ← CodeMirror setup, highlights, bookmarks
└─ dist/              ← bundled renderer code (generated, not typed)
```

- **Security settings:** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. The page can only call the functions `preload.js` exposes via `contextBridge` (e.g. `notes.list()`, `notes.save()`, `files.open()`). Content-Security-Policy set in `index.html`.
- **Bundling:** CodeMirror ships as JS modules, so the renderer is bundled with **esbuild** (one npm script). This is the one "build step" concept the builder learns.

### 7.2 Storage

- Library lives in Electron's per-user data folder (`app.getPath('userData')/notes/`), one JSON file per note:
  ```json
  { "id": "…", "title": "story", "language": "plain", "updatedAt": "…",
    "locked": false, "text": "…",
    "highlights": [{ "from": 12, "to": 24 }], "bookmarks": [2, 40] }
  ```
- `state.json` remembers the last-open note, theme, and drafts of opened disk files (`{ path, text }`).
- **Autosave:** about 1 second after typing stops (debounced), plus on window close. Writes go to a temp file and are then renamed, so a crash mid-write can't corrupt a note.
- Opening/saving disk files uses native Windows dialogs (`dialog.showOpenDialog` / `showSaveDialog`). Highlights and bookmarks are **not** written into disk files (plain text stays plain).

### 7.3 Locked notes (encryption)

- Uses Node's built-in `crypto` only: **scrypt** turns the password into a key (random 16-byte salt per note); **AES-256-GCM** encrypts (random 12-byte IV for every save; the auth tag detects tampering or a wrong password).
- On disk, a locked note's file contains only `{ id, title, locked: true, salt, iv, tag, ciphertext }`. The text, highlights, bookmarks and language are all inside the ciphertext. The title stays visible so the sidebar can list it. *(The builder may choose to hide titles too.)*
- While a locked note is open, the password-derived key is held **in the main process memory only**. Autosave re-encrypts with a fresh IV. Switching away or closing the app forgets the key; opening it again asks for the password.
- **The password can't be recovered.** The app says so clearly when locking a note.
- Wrong password → friendly "Wrong password" message (GCM authentication fails); no crash.

### 7.4 Editor behaviour

- Code coloring: CodeMirror language packages, switched from the status bar's language picker.
- Marker highlights: a CodeMirror state field of decoration ranges that are mapped through edits; toggled with **Ctrl+Shift+H** (avoids clashing with Ctrl+H for replace).
- Bookmarks: a gutter marker per line; **Ctrl+F2** toggle, **F2 / Shift+F2** next/previous (same keys as VS Code bookmark extensions).
- Find & replace: CodeMirror's built-in search panel.

### 7.5 Look

- Sidebar + editor + status bar layout (see sketch below), light/dark themes via CSS variables, one readable font for text and a monospace font for code.
- Exact visual style is chosen at the styling step, with a few mockups shown in the browser.

```
┌─────────────────────────────────────────────────────────┐
│  ☰ VaultPad          story.note  •          🌙  🔒  ─ □ ✕ │
├──────────────┬──────────────────────────────────────────┤
│ 📄 story     │  1  Once upon a time, in a quiet town…    │
│ 📄 ideas     │ 🔖2  She opened the [door slowly].        │
│ 🔒 passwords │  3                                        │
│ 📄 app.js    │  4  function hello() { return "hi"; }      │
│ + New note   │                                           │
├──────────────┴──────────────────────────────────────────┤
│  Ln 2, Col 14   ·   JavaScript   ·   Saved                │
└─────────────────────────────────────────────────────────┘
```

### 7.6 Teaching format (how the work is delivered)

- One **step** at a time. Each step has: what we're building and why; which file(s) to create or edit; the code with comments; a plain-language explanation of new concepts; **"run it and check"** (what you should see); common mistakes; and a suggested build-in-public post idea.
- The next step starts only after the builder confirms the current one runs.
- Before writing each step, the guide checks the current Electron / CodeMirror / esbuild docs (APIs change between versions).

### 7.7 Rough schedule

| Day | Steps |
|---|---|
| Sun 29 | Install & first window (`package.json`, `main.js`) |
| Mon 30 | Preload bridge + CodeMirror editor on screen (esbuild) |
| Tue 1 | Notes library + autosave + restore on restart |
| Wed 2 | Open/save disk files + drafts, menus & shortcuts, code coloring |
| Thu 3 | Marker highlights + bookmarks + find/replace |
| Fri 4 | Locked notes (encryption) |
| Sat 5 | Styling/themes, build `.exe` (electron-builder), record demo |

If behind schedule, cut in this order: bookmarks → drafts for disk files → theme toggle. Locked notes and autosave stay.

## 8. Left to the builder/guide during planning

- Exact library versions (pinned at install time).
- Note IDs (e.g. `crypto.randomUUID()`), file naming, the exact menu layout.
- scrypt cost parameters (use Node-recommended values that stay fast enough on a laptop).
- Final app name, icon, colour palette.
