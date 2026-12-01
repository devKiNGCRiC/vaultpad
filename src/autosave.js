// src/autosave.js — "save 1 second after the user stops typing".
// Knows nothing about notes or editors: you give it ANY async save function.
// That's what makes it easy to test with a fake one.

/**
 * @param {() => Promise<void>} saveFn  – does the actual saving
 * @param {number} delayMs              – how long to wait after the last poke
 * @returns {{ poke(): void, flush(): Promise<void> }}
*/

export function createAutosaver(saveFn, delayMs = 1000) {
    let timer = null;                   // the pending countdown, if any
    let dirty = false;                  // are there changes not yet saved?
    let inFlight = Promise.resolve();   // the most recent save (finished or still running)

    // Save now if there's anything to save.
    function run() {
        clearTimeout(timer);
        timer = null;
        if (!dirty) return inFlight;    // nothing new → just wait for any running save
        
        dirty = false;                  // changes from here on count as new changes

        // Chain onto the previous save: .then() starts this one only AFTER the last
        // one finished, so two saves can never write at the same time.
        inFlight = inFlight
            .then(() => saveFn())
            .catch((err) => {
                dirty = true;       // it failed → still unsaved → the next run() tries again
                console.error('Autosave failed:', err);
            });
        
        return inFlight;
    }

    return {
        // Call on every change: (re)start the countdown.
        poke() {
            dirty = true;
            clearTimeout(timer);                // cancel the old countdown..
            timer = setTimeout(run, delayMs);   // ...and start a fresh one
        },

        // Save right now (switching notes, closing the window). Resolves when saved.
        flush() {
            return run();
        },
    };
}