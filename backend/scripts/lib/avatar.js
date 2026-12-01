/* Draws a professional-looking ILLUSTRATED portrait (head and shoulders, suit, studio background)
   and returns it as a PNG buffer. No real person is depicted; nothing is downloaded.
   Pure Node (zlib only). Each lawyer gets a stable look from a seed number. */
"use strict";

const zlib = require("zlib");

// ---------- tiny PNG encoder ----------
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePng(width, height, rgb) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0; // filter: none
    rgb.copy(raw, y * (width * 3 + 1) + 1, y * width * 3, (y + 1) * width * 3);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- palette ----------
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const SKIN = ["#e8c4a0", "#d9a87e", "#c68e63", "#a8714b", "#8d5a3b", "#f0d2b6"].map(hex);
const HAIR = ["#1d1a18", "#2b221c", "#3b2a20", "#4a3526", "#6b5a4e", "#8f8a85"].map(hex);
const SUIT = ["#1f2a3a", "#2a2d33", "#15181d", "#3a3f47", "#253447", "#3b3027"].map(hex);
const TIE = ["#7b1e2b", "#1f3f6e", "#5a5f66", "#2f5d50", "#6d4c1f", "#3a2f5b"].map(hex);
const BG = [["#5c6166", "#2d3135"], ["#cfd3d6", "#8e959b"], ["#1b1d20", "#050505"], ["#3a4652", "#1c232b"], ["#d9d2c5", "#a59c8c"], ["#4b4f55", "#25282c"]].map(([a, b]) => [hex(a), hex(b)]);

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

/**
 * @param {number} seed   any integer (e.g. the user id) - same seed, same picture
 * @param {"m"|"f"} gender
 * @param {number} size   output pixels (square)
 */
function drawAvatar(seed, gender = "m", size = 360) {
  const pick = (arr, salt) => arr[Math.abs(Math.imul(seed + 17 * salt, 2654435761) >> 7) % arr.length];
  const skin = pick(SKIN, 1);
  const female = gender === "f";
  const hair = female ? pick(HAIR.slice(0, 4), 2) : pick(HAIR, 2);
  const suit = pick(SUIT, 3);
  const tie = pick(TIE, 4);
  const [bgTop, bgBottom] = pick(BG, 5);
  const balding = !female && seed % 5 === 0;
  const greyTemples = !female && !balding && seed % 3 === 0;
  const beard = !female && seed % 4 === 1;
  const SS = 3; // supersampling for smooth edges
  const W = size;
  const out = Buffer.alloc(W * W * 3);

  // Geometry in a 0..1 square (y down). Painter's order: later wins.
  const HX = 0.5, HY = 0.4, HRX = 0.165, HRY = 0.205; // head
  const ell = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  const white = hex("#f6f5f2");
  function colorAt(x, y) {
    // studio background: gradient + soft light behind the head + vignette
    let c = mix(bgTop, bgBottom, Math.min(1, y * 1.1));
    const glow = Math.max(0, 1 - Math.hypot(x - 0.5, y - 0.38) / 0.6);
    c = mix(c, shade(bgTop, 1.22), glow * 0.4);
    c = shade(c, 1 - Math.max(0, Math.hypot(x - 0.5, y - 0.5) - 0.45) * 0.5);

    // long hair behind (women)
    if (female && ell(x, y, HX, 0.5, 0.23, 0.31) && y > 0.25) c = shade(hair, 0.85);

    // jacket
    const jacket = ell(x, y, 0.5, 1.0, 0.5, 0.34);
    if (jacket) {
      c = suit;
      const dx = Math.abs(x - 0.5);
      // lapels: lighter bands either side of the opening
      if (y > 0.69 && dx > (y - 0.69) * 0.42 + 0.02 && dx < (y - 0.69) * 0.42 + 0.075) c = shade(suit, 1.25);
      // shoulder shading
      c = shade(c, 1 - Math.max(0, dx - 0.3) * 0.6);
    }
    // neck
    if (ell(x, y, 0.5, 0.6, 0.068, 0.12) && y > 0.52) c = shade(skin, 0.86);
    // shirt opening
    if (jacket && y > 0.68 && Math.abs(x - 0.5) < (y - 0.68) * 0.42 + 0.02) {
      c = female ? mix(white, suit, 0.05) : white;
      if (!female) {
        if (ell(x, y, 0.5, 0.705, 0.02, 0.014)) c = shade(tie, 0.85); // knot
        else if (y > 0.715 && Math.abs(x - 0.5) < 0.013 + (y - 0.715) * 0.12) c = tie;
      }
    }
    // collar points
    if (jacket && !female && y > 0.665 && y < 0.72 && Math.abs(Math.abs(x - 0.5) - 0.045) < 0.035 - (y - 0.665) * 0.6) c = white;

    // ears
    if (ell(x, y, HX - HRX + 0.006, HY + 0.02, 0.026, 0.045) || ell(x, y, HX + HRX - 0.006, HY + 0.02, 0.026, 0.045)) c = shade(skin, 0.9);
    // face
    if (ell(x, y, HX, HY, HRX, HRY)) {
      c = skin;
      const d = Math.abs(x - HX) / HRX;
      c = shade(c, 1 - Math.max(0, d - 0.55) * 0.3);
      if (beard && y > HY + 0.05) c = mix(c, hair, 0.42);
      // eyes
      if (ell(x, y, 0.445, 0.4, 0.017, 0.01) || ell(x, y, 0.555, 0.4, 0.017, 0.01)) c = hex("#2a221d");
      // brows
      if (Math.abs(y - 0.366 - Math.abs(x - 0.5) * 0.02) < 0.0065 && Math.abs(Math.abs(x - 0.5) - 0.055) < 0.03) c = shade(hair, 1.05);
      // nose
      if (Math.abs(x - 0.5) < 0.006 && y > 0.415 && y < 0.46) c = shade(skin, 0.84);
      // mouth: slight smile
      const my = 0.5 + (x - 0.5) ** 2 * -2.2;
      if (Math.abs(y - my) < 0.0055 && Math.abs(x - 0.5) < 0.04) c = female ? hex("#a9564f") : shade(skin, 0.66);
    }
    // hair
    const cap = ell(x, y, HX, HY - 0.07, HRX + 0.012, female ? 0.16 : 0.15) && y < (female ? 0.34 : 0.315);
    if (!balding && cap) c = hair;
    if (!balding && !female && ell(x, y, HX, HY - 0.02, HRX + 0.008, HRY) && Math.abs(x - HX) > HRX - 0.02 && y < HY - 0.01) c = hair; // sideburns
    if (balding && ell(x, y, HX, HY - 0.06, HRX + 0.01, 0.13) && Math.abs(x - HX) > HRX - 0.035 && y < HY) c = hair;
    if (female && (ell(x, y, HX - HRX + 0.01, HY + 0.06, 0.045, 0.2) || ell(x, y, HX + HRX - 0.01, HY + 0.06, 0.045, 0.2)) && y > HY - 0.12) c = hair;
    if (greyTemples && Math.abs(x - HX) > HRX - 0.035 && y > 0.29 && y < HY && (cap || Math.abs(x - HX) > HRX - 0.02)) c = mix(c, hex("#c2beb8"), 0.65);
    return c;
  }

  for (let py = 0; py < W; py++) {
    for (let px = 0; px < W; px++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const c = colorAt((px + (sx + 0.5) / SS) / W, (py + (sy + 0.5) / SS) / W);
          r += c[0]; g += c[1]; b += c[2];
        }
      }
      const i = (py * W + px) * 3;
      const n = SS * SS;
      out[i] = Math.min(255, r / n);
      out[i + 1] = Math.min(255, g / n);
      out[i + 2] = Math.min(255, b / n);
    }
  }
  return encodePng(W, W, out);
}

module.exports = { drawAvatar };
