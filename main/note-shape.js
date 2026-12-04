// main/note-shape.js — the ONE place that decides what a saved note looks like.
// (Moved out of ipc.js in Lesson 8 so vault.js can use it too, and tests can load it
// without Electron.)
//
// The page decides WHAT to save, but main decides the SHAPE of what gets written.
// We build a brand-new object with only the fields we expect, each converted to the right type.
// Anything extra the page sent is simply dropped.

// Title rules: trimmed, max 200 characters, never empty.
function cleanTitle(value) {
    const title = typeof value === 'string' ? value.trim() : '';
    return title ? title.slice(0, 200) : 'Untitled';
}

// (?? = "use the right side if the left is null or undefined")
function cleanNote(input) {
    return {
        id: String(input.id),                                   // the store validates it
        title: cleanTitle(input.title),
        language: String(input.language ?? 'plain'),
        updatedAt: new Date().toISOString(),                    // main sets the time, not the page
        locked: false,                                          // only vault.js writes locked notes
        text: String(input.text ?? ''),
        highlights: Array.isArray(input.highlights) ? input.highlights : [],
        bookmarks: Array.isArray(input.bookmarks) ? input.bookmarks : [],
    };
}

module.exports = { cleanTitle, cleanNote };
