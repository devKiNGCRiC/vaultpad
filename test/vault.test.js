// test/vault.test.js — locked notes, using a real store in a temp folder.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createNotesStore } = require('../main/notes-store.js');
const { createVault } = require('../main/vault.js');

const SECRET = 'my bank pin is 4321';

// A fresh store + vault with one plain note in it.
async function setup() {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vaultpad-vault-'));
    const store = createNotesStore(dir);
    const vault = createVault(store);
    await store.write({ id: 'n1', title: 'Secrets', language: 'plain', updatedAt: '2026-01-01T00:00:00.000Z', locked: false, text: SECRET, highlights: [], bookmarks: [] });
    const rawFile = () => fs.readFile(path.join(dir, 'notes', 'n1.json'), 'utf8');
    return { store, vault, rawFile };
}

test('locking encrypts the file on disk; the title stays readable', async () => {
    const { store, vault, rawFile } = await setup();
    await vault.lock('n1', 'hunter22');
    const raw = await rawFile();
    assert.ok(!raw.includes('bank pin'), 'plaintext must not be on disk');
    assert.ok(raw.includes('Secrets'));
    const [summary] = await store.list();
    assert.equal(summary.locked, true);
});

test('a too-short password is refused', async () => {
    const { vault } = await setup();
    await assert.rejects(vault.lock('n1', '123'), /at least 6/);
});

test('after forgetting the key, get() returns a sealed stub with no text', async () => {
    const { vault } = await setup();
    await vault.lock('n1', 'hunter22');
    vault.forget('n1');
    const note = await vault.get('n1');
    assert.equal(note.sealed, true);
    assert.equal(note.text, undefined);
});

test('unlock: wrong password → ok:false; right password → the text', async () => {
    const { vault } = await setup();
    await vault.lock('n1', 'hunter22');
    vault.forget('n1');
    assert.deepEqual(await vault.unlock('n1', 'wrong-pass'), { ok: false, reason: 'wrong-password' });
    const result = await vault.unlock('n1', 'hunter22');
    assert.equal(result.ok, true);
    assert.equal(result.note.text, SECRET);
});

test('saving an unlocked locked note re-encrypts it', async () => {
    const { vault, rawFile } = await setup();
    await vault.lock('n1', 'hunter22');
    await vault.save({ id: 'n1', title: 'Secrets', text: 'new secret words' });
    const raw = await rawFile();
    assert.ok(!raw.includes('new secret'));
    assert.equal((await vault.get('n1')).text, 'new secret words');
});

test('saving a locked note without its key is refused, and the file is unchanged', async () => {
    const { vault, rawFile } = await setup();
    await vault.lock('n1', 'hunter22');
    vault.forget('n1');
    const before = await rawFile();
    await assert.rejects(vault.save({ id: 'n1', title: 'Secrets', text: 'leak!' }), /locked/);
    assert.equal(await rawFile(), before);
});

test('rename works on a sealed note and keeps it encrypted', async () => {
    const { vault, rawFile } = await setup();
    await vault.lock('n1', 'hunter22');
    vault.forget('n1');
    await vault.rename('n1', 'Bank stuff');
    assert.ok((await rawFile()).includes('Bank stuff'));
    assert.equal((await vault.unlock('n1', 'hunter22')).note.text, SECRET);
});

test('removeLock needs the right password, then stores plain text again', async () => {
    const { vault, rawFile } = await setup();
    await vault.lock('n1', 'hunter22');
    assert.equal((await vault.removeLock('n1', 'nope-nope')).ok, false);
    const result = await vault.removeLock('n1', 'hunter22');
    assert.equal(result.ok, true);
    assert.ok((await rawFile()).includes('bank pin'));
    assert.equal((await vault.get('n1')).locked, false);
});
