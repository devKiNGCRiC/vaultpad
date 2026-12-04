// main/files.js — reading and writing the USER'S own files (not library notes).
// Pure Node.js — no Electron here, so it's easy to test.

const fs = require('node:fs/promises');
const { writeAtomic } = require('./notes-store.js'); // reuse our crash-safe writer

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB — bigger than any normal text file

// An Error whose message is written for the user, not for developers.
// The .friendly flag tells the caller "you can show this message as-is".
function friendlyError(message) {
    const err = new Error(message);
    err.friendly = true;
    return err;
}

/**
 * Read a text file, refusing things that would hang or garble the editor.
 * @returns {Promise<string>} the file's text
 */
async function readTextFile(filePath) {
    // stat = information ABOUT the file (size, type) without reading it.
    let info;
    try {
        info = await fs.stat(filePath);
    } catch (err) {
        if (err.code === 'ENOENT') {
            // ENOENT = "Error: NO ENTry" — Node's code for "doesn't exist".
            throw friendlyError('That file no longer exists. It may have been moved or deleted.');
        }
        throw err; // something unexpected: let the caller see the real error
    }

    if (!info.isFile()) throw friendlyError('That is not a file.');

    // Check the size BEFORE reading: loading a 2 GB video would freeze the app.
    if (info.size > MAX_FILE_BYTES) {
        throw friendlyError('That file is larger than 10 MB, which is too big for VaultPad.');
    }

    // Read raw bytes (a Buffer) first, so we can inspect them before decoding.
    const bytes = await fs.readFile(filePath);
    if (bytes.includes(0)) {
        throw friendlyError("That doesn't look like a text file (it may be an image or a program).");
    }

    let text = bytes.toString('utf8');
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // drop the invisible BOM
    return text;
}

/** Save text to the user's file, crash-safely. */
async function writeTextFile(filePath, text) {
    await writeAtomic(filePath, text);
}

module.exports = { readTextFile, writeTextFile, MAX_FILE_BYTES };