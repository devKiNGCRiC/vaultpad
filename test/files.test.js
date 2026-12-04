// test/files.test.js — checks main/files.js (reading/writing the user's own files).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

const { readTextFile, writeTextFile, MAX_FILE_BYTES } = require('../main/files.js');

// Helper: a fresh temp folder, deleted after the test.
async function makeTempDir(t) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vaultpad-files-'));
    t.after(() => fs.rm(dir, { recursive: true, force: true}));
    return dir;
}

test('reads a UTF-8 text file', async (t) => {
    const dir = await makeTempDir(t);
    const file = path.join(dir, 'hello.txt');
    await fs.writeFile(file, 'héllo wörld ✓', 'utf8');

    assert.equal(await readTextFile(file), 'héllo wörld ✓');
});

test('removes the invisible BOM some editors put at the start', async (t) => {
    const dir = await makeTempDir(t);
    const file = path.join(dir, 'bom.txt');
    // \uFEFF = "byte order mark": an invisible character Windows tools sometimes add.
    await fs.writeFile(file, '\uFEFFhello', 'utf8');

    assert.equal(await readTextFile(file), 'hello');
});

test('a missing file gives a friendly error', async (t) => {
    const dir = await makeTempDir(t);

    // assert.rejects can also take a function: it must return true for the error.
    await assert.rejects(readTextFile(path.join(dir, 'nope.txt')), (err) => {
        assert.equal(err.friendly, true);           // marked as "safe to show the user"
        assert.match(err.message, /no longer exists/);
        return true;
    });
});

test('refuses files over 10 MB', async (t) => {
    const dir = await makeTempDir(t);
    const file = path.join(dir, 'big.txt');
    await fs.writeFile(file, Buffer.alloc(MAX_FILE_BYTES + 1, 'a')); // 10 MB + 1 byte of "a"

    await assert.rejects(readTextFile(file), /10 MB/);
});

test('refuses binary files (images, programs …)', async (t) => {
    const dir = await makeTempDir(t);
    const file = path.join(dir, 'picture.png');
    // Text files never contain a zero byte; binary files almost always do.
    await fs.writeFile(file, Buffer.from([0x89, 0x50, 0x00, 0x47]));

    await assert.rejects(readTextFile(file), /text file/);
});

test('writeTextFile then readTextFile round-trips', async (t) => {
    const dir = await makeTempDir(t);
    const file = path.join(dir, 'out.txt');

    await writeTextFile(file, 'line 1\nline 2');

    assert.equal(await readTextFile(file), 'line 1\nline 2');
});