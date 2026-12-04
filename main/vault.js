// main/vault.js — locked notes: reading, saving, locking and unlocking.
//
// How a locked note looks on disk:
//   { id, title, updatedAt, locked: true,
//     vault: { v, salt, iv, tag, ciphertext } }   ← text, language, highlights, bookmarks inside
// The title stays readable so the sidebar can show it without a password.
//
// While a note is unlocked, its KEY (never the password) is kept in memory, in `keys`.
// It's forgotten when you leave the note, and it never touches the disk.
// The golden rule: a locked note is NEVER written to disk as plain text.

const { newSalt, deriveKey, encryptPayload, decryptPayload } = require('./crypto-vault.js');
const { cleanTitle, cleanNote } = require('./note-shape.js');

const MIN_PASSWORD_LENGTH = 6;

// The parts of a note that get encrypted.
function secretPartOf(note) {
    return {
        text: note.text,
        language: note.language,
        highlights: note.highlights,
        bookmarks: note.bookmarks,
    };
}

// Build the on-disk form of a locked note. saltB64 = the note's salt, as base64.
function sealNote(note, key, saltB64) {
    return {
        id: note.id,
        title: note.title,
        updatedAt: note.updatedAt,
        locked: true,
        vault: { salt: saltB64, ...encryptPayload(key, secretPartOf(note)) },
    };
}

// What the page gets for a locked note it has no key for: title only, no text.
function sealedStub(stored) {
    return { id: stored.id, title: stored.title, updatedAt: stored.updatedAt, locked: true, sealed: true };
}

/**
 * @param store – the object from createNotesStore()
 */
function createVault(store) {
    const keys = new Map(); // note id → key (Buffer), for notes unlocked right now

    // Overwrite the key's bytes with zeros before dropping it, so it doesn't linger in memory.
    function forget(id) {
        const key = keys.get(id);
        if (key) key.fill(0);
        keys.delete(id);
    }

    // Read a note's file, or null if it doesn't exist (e.g. it was just deleted).
    async function readStored(id) {
        try {
            return await store.read(id);
        } catch (err) {
            if (err.code === 'ENOENT') return null;
            throw err;
        }
    }

    // Password → key, and check it by decrypting. Returns { key, secret } or null if wrong.
    async function tryPassword(stored, password) {
        const key = await deriveKey(password, Buffer.from(stored.vault.salt, 'base64'));
        try {
            return { key, secret: decryptPayload(key, stored.vault) };
        } catch (err) {
            key.fill(0);
            if (err.code === 'WRONG_PASSWORD') return null;
            throw err;
        }
    }

    return {
        /** A note for the page: full if unlocked (or not locked), a stub if still sealed. */
        async get(id) {
            const stored = await store.read(id);
            if (!stored.locked) return stored;
            const key = keys.get(id);
            if (!key) return sealedStub(stored);
            return { ...sealedStub(stored), sealed: false, ...decryptPayload(key, stored.vault) };
        },

        /** Save what the page sent. Locked notes are encrypted again; without the key, refuse. */
        async save(input) {
            const note = cleanNote(input);
            const stored = await readStored(note.id);
            if (!stored || !stored.locked) {
                await store.write(note);
                return { updatedAt: note.updatedAt };
            }
            const key = keys.get(note.id);
            if (!key) throw new Error('This note is locked. Unlock it before saving.');
            await store.write(sealNote(note, key, stored.vault.salt));
            return { updatedAt: note.updatedAt };
        },

        /** Change only the title. Works on locked notes without the password (the title isn't secret). */
        async rename(id, title) {
            const stored = await store.read(id);
            const updated = stored.locked
                ? { ...stored, title: cleanTitle(title), updatedAt: new Date().toISOString() }
                : cleanNote({ ...stored, title });
            await store.write(updated);
            return { title: updated.title, updatedAt: updated.updatedAt };
        },

        /** Lock a plain note with a new password. Stays unlocked for this session. */
        async lock(id, password) {
            if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
                throw new Error(`The password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
            }
            const stored = await store.read(id);
            if (stored.locked) throw new Error('This note is already locked.');

            const salt = newSalt();
            const key = await deriveKey(password, salt);
            const note = cleanNote(stored); // fresh updatedAt
            await store.write(sealNote(note, key, salt.toString('base64')));
            forget(id);
            keys.set(id, key);
            return { updatedAt: note.updatedAt };
        },

        /**
         * Try a password. Returns { ok: true, note } or { ok: false, reason: 'wrong-password' }.
         * (We return a result instead of throwing: errors lose their .code on the way through IPC.)
         */
        async unlock(id, password) {
            const stored = await store.read(id);
            if (!stored.locked) return { ok: true, note: stored };
            const result = await tryPassword(stored, String(password));
            if (!result) return { ok: false, reason: 'wrong-password' };
            forget(id);
            keys.set(id, result.key);
            return { ok: true, note: { ...sealedStub(stored), sealed: false, ...result.secret } };
        },

        /** Remove the lock: needs the password, then saves the note as plain text again. */
        async removeLock(id, password) {
            const stored = await store.read(id);
            if (!stored.locked) return { ok: true, note: stored };
            const result = await tryPassword(stored, String(password));
            if (!result) return { ok: false, reason: 'wrong-password' };
            result.key.fill(0);
            forget(id);
            const note = cleanNote({ id, title: stored.title, ...result.secret });
            await store.write(note);
            return { ok: true, note };
        },

        forget,
        forgetAll() {
            for (const id of [...keys.keys()]) forget(id);
        },
    };
}

module.exports = { createVault, MIN_PASSWORD_LENGTH };
