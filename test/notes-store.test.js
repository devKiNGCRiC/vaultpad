// test/notes-store.test.js — automated checks for main/notes-store.js.
// Run with: npm test

// Each test creates a brand-new empty temporary folder, so tests never
// touch your real notes and never affect each other.

const { test } = require('node:test');          // Node's built-in test runner
const assert = require('node:assert/strict');   // functions that throw if something is wrong
const fs = require('node:fs/promises');         // file system, Promise version
const path = require('node:path');
const os = require('node:os');                  // to find the system's temp folder

const { createNotesStore } = require('../main/notes-store.js');
const { title } = require('node:process');

// Helper: a fresh store in a fresh temp folder, deleted after the test.
// `t` is the test's "context" object; t.after() registers clean-up code.

async function makeStore(t) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vaultpad-test-'));
    t.after(() => fs.rm(dir, { recursive: true, force: true }));
    return { store: createNotesStore(dir), dir };
}

// Helper: a complete node object with sensible defaults.
function makeNote(id, updatedAt = '2026-11-30T10:00:00.000Z') {
    return {
        id,
        title: `Note ${id}`,
        language: 'plain',
        updatedAt,
        locked: false,
        text: `text of ${id}`,
        highlights: [],
        bookmarks: [],
    };
}

test('write then read returns the same note', async (t) => {
    const { store } = await makeStore(t);
    const note = makeNote('a');

    await store.write(note);
    const loaded = await store.read('a');

    // deepEqual compares every property, at every level.
    assert.deepEqual(loaded, note);
});

test('list returns summaries newest first, without text', async (t) => {
    const { store } = await makeStore(t);
    await store.write(makeNote('old', '2026-11-01T00:00:00.000Z'));
    await store.write(makeNote('new', '2026-11-02T00:00:00.000Z'));

    const list = await store.list();

    assert.deepEqual(list.map((s) => s.id), ['new', 'old']);    // newest first
    assert.equal('text' in list[0], false);                     // the sidebar doesn't need text
});

test('list skips a corrupt file instead of crashing', async (t) => {
    const { store, dir } = await makeStore(t);
    await store.write(makeNote('good'));
    // Simulate a damaged file (e.g. someone edited it by hand).
    await fs.writeFile(path.join(dir, 'notes', 'broken.json'), '{bad json');

    const list = await store.list();

    assert.equal(list.length, 1);
    assert.equal(list[0].id, 'good');
});

test('write leaves no .tmp file behind', async (t) => {
    const { store, dir } = await makeStore(t);
    await store.write(makeNote('a'));

    const files = await fs.readdir(path.join(dir, 'notes'));

    assert.deepEqual(files, ['a.json']);
})

test('rejects ids that could escape the notes folder', async (t) => {
    const { store } = await makeStore(t);
    // "../evil" would mean "one folder up" — a classic attack called path traversal.
    // assert.rejects checks that the Promise FAILS, with a message matching the pattern.
    await assert.rejects(store.write(makeNote('../evil')), /Invalid note id/);
    await assert.rejects(store.read('..\\evil'), /Invalid note id/);
});

test('remove deletes the note', async (t) => {
    const { store } = await makeStore(t);
    await store.write(makeNote('a'));

    await store.remove('a');

    assert.deepEqual(await store.list(), []);
})

test('readState returns defaults when there is no state file', async (t) => {
    const { store } = await makeStore(t);

    assert.deepEqual(await store.readState(), {
        lastNodeId: null,
        theme: 'light',
        drafts: [],
    });
});


test('writeState then readState round-trips', async (t) => {
    const { store } = await makeStore(t);
    const state = { lastNodeId: 'a', theme: 'dark', drafts: [] };

    await store.writeState(state);
    assert.deepEqual(await store.readState(), state);
});