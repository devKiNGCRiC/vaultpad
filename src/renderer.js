// src/renderer.js — the page's main code (the "renderer").
// esbuild starts here and follows every import to build dist/renderer.js.

import { createEditor } from "./editor/setup.js";

// Grab the two elements from index.html we need to control.
const editorEl = document.getElementById('editor');
const statusEl = document.getElementById('statusbar');

// Remember the bridge's answer so the status bar can show it.
let bridgeStatus = 'checking...';

// Redraw the status bar text.
function renderStatus(text) {
    statusEl.textContent = `${text.length} characters · bridge: ${bridgeStatus}`;
}

// Create the editor. Every time the text changes. update the status bar.
const startText = 'Start typing...';
createEditor(editorEl, {
    doc: startText,
    onChange: renderStatus,
});
renderStatus(startText);

// Test the bridge: page → preload → main → back.
// "await" waits for the Promise from ping() to resolve.
// We use an async function because await only works inside one.

async function checkBridge() {
    try {
        const answer = await window.vaultpad.ping();    // should be 'pong'
        bridgeStatus = `${answer} ✅`;
    } catch (err) {
        bridgeStatus = 'broken ❌';
        console.error('Bridge failed: ', err);
    }
    renderStatus(startText);
}

checkBridge();