// test/crypto-vault.test.js — the encryption must round-trip, and must refuse wrong keys.

const test = require('node:test');
const assert = require('node:assert/strict');
const { newSalt, deriveKey, encryptPayload, decryptPayload } = require('../main/crypto-vault.js');

const payload = { text: 'Dear diary, the secret is 42.', highlights: [{ from: 0, to: 4 }] };

test('encrypt then decrypt gives back the same data', async () => {
    const key = await deriveKey('correct horse', newSalt());
    const box = encryptPayload(key, payload);
    assert.deepEqual(decryptPayload(key, box), payload);
});

test('same password + same salt = same key; different salt = different key', async () => {
    const salt = newSalt();
    const a = await deriveKey('pass123', salt);
    const b = await deriveKey('pass123', salt);
    const c = await deriveKey('pass123', newSalt());
    assert.ok(a.equals(b));
    assert.ok(!a.equals(c));
});

test('every encryption uses a fresh IV', async () => {
    const key = await deriveKey('pass123', newSalt());
    const one = encryptPayload(key, payload);
    const two = encryptPayload(key, payload);
    assert.notEqual(one.iv, two.iv);
    assert.notEqual(one.ciphertext, two.ciphertext);
});

test('a wrong password throws WRONG_PASSWORD', async () => {
    const salt = newSalt();
    const box = encryptPayload(await deriveKey('right-one', salt), payload);
    const wrong = await deriveKey('wrong-one', salt);
    assert.throws(() => decryptPayload(wrong, box), { code: 'WRONG_PASSWORD' });
});

test('changing even one byte of the ciphertext is detected', async () => {
    const key = await deriveKey('pass123', newSalt());
    const box = encryptPayload(key, payload);
    const bytes = Buffer.from(box.ciphertext, 'base64');
    bytes[0] ^= 1; // flip one bit
    assert.throws(() => decryptPayload(key, { ...box, ciphertext: bytes.toString('base64') }), {
        code: 'WRONG_PASSWORD',
    });
});

test('a shortened tag is refused', async () => {
    const key = await deriveKey('pass123', newSalt());
    const box = encryptPayload(key, payload);
    const shortTag = Buffer.from(box.tag, 'base64').subarray(0, 4).toString('base64');
    assert.throws(() => decryptPayload(key, { ...box, tag: shortTag }), { code: 'WRONG_PASSWORD' });
});

test('the encrypted output contains no plaintext', async () => {
    const key = await deriveKey('pass123', newSalt());
    const json = JSON.stringify(encryptPayload(key, payload));
    assert.ok(!json.includes('diary'));
    assert.ok(!json.includes('secret'));
});
