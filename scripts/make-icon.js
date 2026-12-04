// scripts/make-icon.js — draws VaultPad's icon (build/icon.png) with plain Node.js.
// Run: npm run icon
//
// The design: a sheet of paper with a folded corner and a KEYHOLE cut into it.
//   page    = notes        keyhole = locked / secure        amber stroke = the highlighter
// Flat colors only (ink navy, paper cream, one amber accent): it stays crisp and
// readable even at 16×16 in the taskbar. src/logo.svg is the same drawing as a vector.
//
// No image editor and no packages: we calculate every pixel ourselves and write a PNG file.
// electron-builder turns this 256×256 PNG into the Windows .ico for the .exe.

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const SIZE = 256;
const SAMPLES = 4; // 4×4 samples per pixel → smooth (anti-aliased) edges

// The palette (same as src/logo.svg).
const INK = [31, 42, 68];      // #1f2a44  background + keyhole
const PAPER = [244, 239, 230]; // #f4efe6  the page
const FOLD = [214, 204, 188];  // #d6ccbc  the folded corner (the paper's back side, in shadow)
const LINE = [205, 196, 182];  // #cdc4b6  a line of "text"
const AMBER = [242, 179, 61];  // #f2b33d  the highlighter stroke

// ---- Shapes: each answers "is the point (x, y) inside me?" (coordinates 0..1) ----

// A rectangle with rounded corners.
function roundedRect(x, y, left, top, right, bottom, radius) {
    const cx = Math.min(Math.max(x, left + radius), right - radius); // nearest point of the inner rect
    const cy = Math.min(Math.max(y, top + radius), bottom - radius);
    return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
}

// The page: x 0.29–0.71, y 0.19–0.81, with its top-right corner folded down.
const PAGE = { left: 0.29, top: 0.19, right: 0.71, bottom: 0.81, fold: 0.13 };
// Corner cut = everything beyond the diagonal line from (right - fold, top) to (right, top + fold).
const beyondFold = (x, y) => x - y > PAGE.right - PAGE.top - PAGE.fold;

function inPage(x, y) {
    return roundedRect(x, y, PAGE.left, PAGE.top, PAGE.right, PAGE.bottom, 0.035) && !beyondFold(x, y);
}

// The folded flap: the triangle just inside the cut.
function inFold(x, y) {
    return !beyondFold(x, y) && x >= PAGE.right - PAGE.fold && y <= PAGE.top + PAGE.fold;
}

// Keyhole = a circle + a tapered slot below it.
function inKeyhole(x, y) {
    const circle = (x - 0.5) ** 2 + (y - 0.555) ** 2 <= 0.062 ** 2;
    const slotTop = 0.57;
    const slotBottom = 0.71;
    const t = (y - slotTop) / (slotBottom - slotTop);  // 0 at the top of the slot, 1 at the bottom
    const halfWidth = 0.026 + 0.018 * t;               // wider towards the bottom
    const slot = t >= 0 && t <= 1 && Math.abs(x - 0.5) <= halfWidth;
    return circle || slot;
}

// Layers, painted bottom to top. The last layer that contains a point decides its color.
const LAYERS = [
    { color: INK, inside: (x, y) => roundedRect(x, y, 0, 0, 1, 1, 0.225) },          // app tile
    { color: PAPER, inside: inPage },
    { color: FOLD, inside: inFold },
    { color: AMBER, inside: (x, y) => roundedRect(x, y, 0.36, 0.29, 0.6, 0.335, 0.0225) }, // highlighter
    { color: LINE, inside: (x, y) => roundedRect(x, y, 0.36, 0.375, 0.64, 0.4, 0.0125) },  // text line
    { color: INK, inside: inKeyhole },
];

// One sample point's color, or null if it's outside the icon (transparent).
function colorAt(x, y) {
    let color = null;
    for (const layer of LAYERS) {
        if (layer.inside(x, y)) color = layer.color;
    }
    return color;
}

// One pixel's color: average SAMPLES×SAMPLES points inside it.
function pixel(px, py) {
    let r = 0, g = 0, b = 0, hits = 0;
    for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
            const color = colorAt((px + (sx + 0.5) / SAMPLES) / SIZE, (py + (sy + 0.5) / SAMPLES) / SIZE);
            if (!color) continue; // transparent outside the tile
            r += color[0];
            g += color[1];
            b += color[2];
            hits++;
        }
    }
    if (hits === 0) return [0, 0, 0, 0];
    // Color = average of the samples that hit; alpha = how much of the pixel is covered.
    return [r / hits, g / hits, b / hits, (255 * hits) / (SAMPLES * SAMPLES)].map(Math.round);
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
