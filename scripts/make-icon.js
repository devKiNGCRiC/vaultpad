// scripts/make-icon.js — draws VaultPad's icon (build/icon.png) with plain Node.js.
// Run: npm run icon
//
// No image editor and no packages: we calculate every pixel ourselves and write a PNG file.
// The design matches the brand mark in the sidebar: a rounded square with a
// blue → purple gradient and a white "V".
// electron-builder turns this 256×256 PNG into the Windows .ico for the .exe.

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const SIZE = 256;
const SAMPLES = 4; // 4×4 samples per pixel → smooth (anti-aliased) edges

const FROM = [59, 111, 212];  // #3b6fd4 (top-left)
const TO = [138, 58, 185];    // #8a3ab9 (bottom-right)

// Is the point (x, y) inside a rounded square? (coordinates 0..1)
function inRoundedSquare(x, y, radius = 0.22) {
    const cx = Math.min(Math.max(x, radius), 1 - radius); // nearest point of the inner square
    const cy = Math.min(Math.max(y, radius), 1 - radius);
    return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
}

// Distance from point P to the line segment A–B.
function distanceToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// The "V": two thick strokes meeting at the bottom.
function inV(x, y) {
    const half = 0.065; // half the stroke width
    return (
        distanceToSegment(x, y, 0.3, 0.28, 0.5, 0.74) <= half ||
        distanceToSegment(x, y, 0.7, 0.28, 0.5, 0.74) <= half
    );
}

// One pixel's color: average SAMPLES×SAMPLES points inside it.
function pixel(px, py) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
            const x = (px + (sx + 0.5) / SAMPLES) / SIZE;
            const y = (py + (sy + 0.5) / SAMPLES) / SIZE;
            if (!inRoundedSquare(x, y)) continue; // transparent outside
            const t = (x + y) / 2;                // 0 at top-left, 1 at bottom-right
            const color = inV(x, y)
                ? [255, 255, 255]
                : FROM.map((from, i) => from + (TO[i] - from) * t);
            r += color[0];
            g += color[1];
            b += color[2];
            a += 255;
        }
    }
    const n = SAMPLES * SAMPLES;
    const covered = a / 255; // how many samples hit the shape
    // Color = average of the samples that hit; alpha = how much of the pixel is covered.
    return covered === 0
        ? [0, 0, 0, 0]
        : [r / covered, g / covered, b / covered, a / n].map(Math.round);
}

// ---- PNG writing ----
// A PNG = 8-byte signature + "chunks". Each chunk: length, type, data, CRC checksum.
function chunk(type, data) {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([length, body, crc]);
}

function makePng() {
    // Raw pixels: each row starts with a "filter" byte (0 = none), then R G B A per pixel.
    const raw = Buffer.alloc(SIZE * (1 + SIZE * 4));
    let offset = 0;
    for (let y = 0; y < SIZE; y++) {
        raw[offset++] = 0;
        for (let x = 0; x < SIZE; x++) {
            for (const value of pixel(x, y)) raw[offset++] = value;
        }
    }

    const header = Buffer.alloc(13);
    header.writeUInt32BE(SIZE, 0); // width
    header.writeUInt32BE(SIZE, 4); // height
    header[8] = 8;                 // 8 bits per channel
    header[9] = 6;                 // color type 6 = RGBA
    // bytes 10-12: compression, filter, interlace — all 0 (the standard values)

    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), // PNG signature
        chunk('IHDR', header),
        chunk('IDAT', zlib.deflateSync(raw)), // the pixels, compressed
        chunk('IEND', Buffer.alloc(0)),
    ]);
}

const out = path.join(__dirname, '..', 'build', 'icon.png');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, makePng());
console.log(`Wrote ${out}`);
