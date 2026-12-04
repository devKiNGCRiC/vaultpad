// src/sidebar.js — draws the list of notes in the sidebar.
// It only DRAWS and reports clicks. What a click MEANS (open, rename, delete)
// is decided by renderer.js through the callback functions it passes in.

/**
 * Redraw the whole list.
 * @param {HTMLElement} listEl   – the <ul> to fill
 * @param {Array}       notes    – summaries: { id, title, locked, updatedAt }
 * @param {string}      activeId – id of the open note (gets highlighted)
 * @param {object}      handlers – { onSelect(id), onRename(id, title), onDelete(id) }
*/
export function renderSidebar(listEl, notes, activeId, { onSelect, onRename, onDelete }){
    listEl.replaceChildren();   // remove all old items

    for (const note of notes) {
        const isActive = note.id === activeId;

        const item = document.createElement('li');
        item.className = 'note-item';
        if (isActive) item.classList.add('active');

        const titleEl = document.createElement('span');
        titleEl.className = 'note-title';
        // textContent, NEVER innerHTML: titles are typed by users. innerHTML would
        // treat a title like "<img onerror=…>" as real HTML (an XSS attack).
        // textContent always shows it as plain text.
        titleEl.textContent = note.title;

        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'note-delete';
        deleteBtn.textContent = '×';
        deleteBtn.title = 'Delete note';

        // Click anywhere on the item → open this note.
        item.addEventListener('click', () => onSelect(note.id));

        // Double-click the OPEN note's name → rename it.
        // (Only the open note: the first click on another note opens it and redraws
        // the list, which would throw away a half-started rename box.)
        if (isActive) {
            titleEl.title = 'Double-click to rename';
            titleEl.addEventListener('dblclick', () => startRename(titleEl, note, onRename));
        }

        deleteBtn.addEventListener('click', (event) => {
            // The × is INSIDE the item, so this click would also "bubble up" to the
            // item's click handler and open the note. stopPropagation() stops it here.
            event.stopPropagation();
            onDelete(note.id);
        });

        // Locked notes get a small 🔒 in front of the title.
        if (note.locked) {
            const lockEl = document.createElement('span');
            lockEl.className = 'note-lock';
            lockEl.textContent = '🔒';
            lockEl.title = 'Locked (encrypted)';
            item.append(lockEl);
        }

        item.append(titleEl, deleteBtn);
        listEl.append(item);
    }
}

// Swap the title text for a text box; put the text back when done.
function startRename(titleEl, note, onRename) {
    const input = document.createElement('input');
    input.className = 'note-rename';
    input.value = note.title;

    titleEl.replaceWith(input);
    input.focus();
    input.select();         // select all, so typing replaces the old name

    let finished = false;   // Enter causes a blur too — make sure we finish only once

    function finish(save) {
        if (finished) return;
        finished = true;
        input.replaceWith(titleEl);     // put the text back

        const newTitle = input.value.trim();
        if (save && newTitle && newTitle !== note.title) {
            onRename(note.id, newTitle);
        }
    }

    input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') finish(true);    // save
        if (event.key === 'Escape') finish(false);  // cancel
    });
    input.addEventListener('blur', () => finish(true));     // clicked elsewhere → save
    input.addEventListener('click', (event) => event.stopPropagation());    // don't trigger the item's click
}

/**
 * Draw the "Open files" list.
 * @param {HTMLElement} listEl     – the <ul> to fill
 * @param {Array}       files      – { path, name, dirty }
 * @param {string}      activePath – path of the file in the editor (gets highlighted)
 * @param {object}      handlers   – { onSelect(path), onClose(path) }
 */
export function renderFileList(listEl, files, activePath, { onSelect, onClose }) {
    listEl.replaceChildren();

    for (const file of files) {
        const item = document.createElement('li');
        item.className = 'note-item'; // same look as notes
        if (file.path === activePath) item.classList.add('active');
        item.title = file.path; // hover shows the full path

        const nameEl = document.createElement('span');
        nameEl.className = 'note-title';
        nameEl.textContent = file.dirty ? `${file.name} •` : file.name; // • = unsaved changes

        const closeBtn = document.createElement('button');
        closeBtn.className = 'note-delete';
        closeBtn.textContent = '×';
        closeBtn.title = 'Close file';

        item.addEventListener('click', () => onSelect(file.path));
        closeBtn.addEventListener('click', (event) => {
            event.stopPropagation(); // don't also "open" the file we're closing
            onClose(file.path);
        });

        item.append(nameEl, closeBtn);
        listEl.append(item);
    }
}