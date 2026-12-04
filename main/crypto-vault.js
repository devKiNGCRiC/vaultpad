// main/crypto-vault.js — the encryption behind locked notes.
//
// Two steps, both from Node's built-in crypto module (no extra packages):
//   1. password + salt → key      scrypt: deliberately SLOW, so guessing passwords is slow too
//   2. key + text → ciphertext    AES-256-GCM: fast, and it detects any tampering
//
// Like notes-store.js, this file knows nothing about Electron, so it's easy to test.

const crypto = require('node:crypto');

// scrypt settings. N = how much work one guess costs (higher = slower for attackers too).
// N=32768, r=8 → about 32 MB of memory and ~0.1 s per guess on a normal PC.
// maxmem must be above 128 × N × r bytes, or Node refuses.
const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_BYTES = 32;  // 256-bit key → AES-256
const SALT_BYTES = 16;
const IV_BYTES = 12;   // GCM's standard nonce size
const TAG_BYTES = 16;  // GCM's "seal" that proves nothing was changed
const FORMAT = 1;      // stored as v: 1, so a future version can read old notes

/** A fresh random salt (one per locked note). */
function newSalt() {
    return crypto.randomBytes(SALT_BYTES);
}

/**
 * Turn a password into a 32-byte key. Same password + same salt → same key, always.
 * The salt makes every note's key different even with the same password,
 * so an attacker can't pre-compute a table of "common password → key".
 * @returns {Promise<Buffer>}
 */
function deriveKey(password, salt) {
    // crypto.scrypt uses a callback; we wrap it in a Promise so we can await it.
    // (Running it async keeps the app responsive during the ~0.1 s it takes.)
    return new Promise((resolve, reject) => {
        crypto.scrypt(String(password), salt, KEY_BYTES, SCRYPT, (err, key) => {
            if (err) reject(err);
            else resolve(key);
        });
    });
}

/**
 * Encrypt any JSON-able value with the key.
 * @returns {{ v, iv, tag, ciphertext }} – base64 strings, ready to put in a JSON file
 */
function encryptPayload(key, payload) {
    // A NEW random IV every time. Reusing an IV with the same key would break GCM's security.
    const iv = crypto.randomBytes(IV_BYTES);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([
        cipher.update(JSON.stringify(payload), 'utf8'),
        cipher.final(),
    ]);
    return {
        v: FORMAT,
        iv: iv.toString('base64'),
        tag: cipher.getAuthTag().toString('base64'),
        ciphertext: ciphertext.toString('base64'),
    };
}

/**
 * Decrypt what encryptPayload made. Throws an error with code 'WRONG_PASSWORD'
 * if the key is wrong OR the data was changed — GCM can't tell those apart, and
 * that's fine: either way we must not show the text.
 */
function decryptPayload(key, box) {
    try {
        if (!box || box.v !== FORMAT) throw new Error('unknown format');
        const tag = Buffer.from(box.tag, 'base64');
        if (tag.length !== TAG_BYTES) throw new Error('bad tag'); // never accept a short seal
        // authTagLength: insist on a full 16-byte tag (Node's recommendation).
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(box.iv, 'base64'), {
            authTagLength: TAG_BYTES,
        });
        decipher.setAuthTag(tag);
        const plain = Buffer.concat([
            decipher.update(Buffer.from(box.ciphertext, 'base64')),
            decipher.final(), // ← this is where a wrong key / tampering throws
        ]);
        return JSON.parse(plain.toString('utf8'));
    } catch {
        const err = new Error('Wrong password (or the note was damaged)');
        err.code = 'WRONG_PASSWORD';
        throw err;
    }
}

module.exports = { newSalt, deriveKey, encryptPayload, decryptPayload };
