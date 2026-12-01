// test/autosave.test.mjs — checks the debounce logic in src/autosave.js.
// .mjs = this file uses import/export (ES modules).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises'; // await sleep(ms) = wait ms
import { createAutosaver } from '../src/autosave.js';

// A fake save function that just counts how often it was called.
function makeCounter() {
    const counter = {
        calls: 0,
        save: async () => {
            counter.calls++;
        },
    };
    return counter;
}

// We use a 20 ms delay instead of 1000 so the tests run fast.

test('saves once after the delay', async () => {
    const c = makeCounter();
    const autosaver = createAutosaver(c.save, 20);

    autosaver.poke();
    assert.equal(c.calls, 0);   // not yet — still waiting

    await sleep(60);
    assert.equal(c.calls, 1);
});

test('many quick pokes cause only one save (debounce)', async () => {
    const c = makeCounter();
    const autosaver = createAutosaver(c.save, 20);

    for (let i = 0; i < 5; i++) autosaver.poke();   // like 5 fast keystrokes

    await sleep(60);
    assert.equal(c.calls, 1);
});

test('flush saves immediately and cancels the timer', async () => {
    const c = makeCounter();
    const autosaver = createAutosaver(c.save, 20);

    autosaver.poke();
    await autosaver.flush();    // like closing the window right after typing 
    assert.equal(c.calls, 1);

    await sleep(60);
    assert.equal(c.calls, 1);   // the timer didn't save a second time
});

test('flush with nothing pending does not save', async () => {
    const c = makeCounter();
    const autosaver = createAutosaver(c.save, 20);

    await autosaver.flush();
    assert.equal(c.calls, 0);
});

test('a failed save is retried on the next flush', async () => {
    let calls = 0;
    const flakySave = async () => {
        calls++;
        if (calls === 1) throw new Error('disk busy');  // first save fails
    };
    const autosaver = createAutosaver(flakySave, 20);

    autosaver.poke();
    await autosaver.flush();    // fails (logged), but the changes are still marked unsaved
    await autosaver.flush();    // tries again → succeeds
    assert.equal(calls, 2);
});