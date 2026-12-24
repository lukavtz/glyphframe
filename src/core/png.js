/**
 * Clean, zero-dependency decoder for standard non-interlaced PNG images.
 * Supports color types 0 (gray), 2 (RGB), 3 (indexed), 4 (gray+alpha), and 6 (RGBA).
 *
 * Adapted from monster-ascii's PNG decoder (Apache-2.0 License; see NOTICE).
 */

import { inflateSync } from 'node:zlib';

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function crc32(buf) {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

export function decodePNG(buffer) {
  if (!buffer.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Invalid PNG signature');
  }

  let width, height, depth, colorType, palette, alphaChunk;
  const idatParts = [];
  let ended = false;

  for (let offset = 8; offset < buffer.length; ) {
    if (offset + 12 > buffer.length) throw new Error('Truncated PNG chunk header');
    const len = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + len);
    if (offset + 12 + len > buffer.length) throw new Error('Truncated PNG chunk body');

    if (crc32(buffer.subarray(offset + 4, offset + 8 + len)) !== buffer.readUInt32BE(offset + 8 + len)) {
      throw new Error('PNG CRC mismatch');
    }

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8];
      colorType = data[9];
      if (data[10] || data[11] || data[12]) {
        throw new Error('Unsupported PNG compression, filter, or interlace mode');
      }
    } else if (type === 'PLTE') {
      palette = data;
    } else if (type === 'tRNS') {
      alphaChunk = data;
    } else if (type === 'IDAT') {
      idatParts.push(data);
    } else if (type === 'IEND') {
      ended = true;
      break;
    }
    offset += len + 12;
  }

  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  if (
    !ended || !width || !height || width * height > 16_000_000 || !channels ||
    ![1, 2, 4, 8, 16].includes(depth) ||
    (colorType !== 0 && colorType !== 3 && depth < 8) ||
    (colorType === 3 && (depth === 16 || !palette))
  ) {
    throw new Error('Unsupported or malformed PNG');
  }

  const stride = Math.ceil((width * channels * depth) / 8);
  const bpp = Math.max(1, Math.ceil((channels * depth) / 8));
  const raw = inflateSync(Buffer.concat(idatParts), { maxOutputLength: (stride + 1) * height });
  if (raw.length !== (stride + 1) * height) throw new Error('Invalid inflated PNG data');

  const rows = Buffer.alloc(stride * height);
  const rgba = new Uint8Array(width * height * 4);
  const maxVal = 2 ** depth - 1;
  const toByte = (v) => Math.round((v / maxVal) * 255);

  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    if (filter > 4) throw new Error(`Invalid PNG filter type: ${filter}`);

    for (let x = 0; x < stride; x++) {
      const i = y * stride + x;
      const a = x >= bpp ? rows[i - bpp] : 0;
      const b = y > 0 ? rows[i - stride] : 0;
      const c = y > 0 && x >= bpp ? rows[i - stride - bpp] : 0;
      const recon = [0, a, b, Math.floor((a + b) / 2), paethPredictor(a, b, c)][filter];
      rows[i] = (raw[y * (stride + 1) + 1 + x] + recon) & 255;
    }

    const readSample = (k) => {
      const bit = k * depth;
      const pos = y * stride + (bit >> 3);
      if (depth === 16) return rows.readUInt16BE(pos);
      if (depth === 8) return rows[pos];
      return (rows[pos] >> (8 - depth - (bit % 8))) & ((1 << depth) - 1);
    };

    for (let x = 0; x < width; x++) {
      const s = Array.from({ length: channels }, (_, k) => readSample(x * channels + k));
      const out = (y * width + x) * 4;
      let r = 0, g = 0, b = 0, a = 255;

      if (colorType === 3) {
        const pi = s[0] * 3;
        if (pi + 2 >= palette.length) throw new Error('PNG palette index out of range');
        r = palette[pi];
        g = palette[pi + 1];
        b = palette[pi + 2];
        a = alphaChunk?.[s[0]] ?? 255;
      } else if (colorType === 0 || colorType === 4) {
        r = g = b = toByte(s[0]);
        if (colorType === 4) a = toByte(s[1]);
        else if (alphaChunk && s[0] === alphaChunk.readUInt16BE(0)) a = 0;
      } else {
        r = toByte(s[0]);
        g = toByte(s[1]);
        b = toByte(s[2]);
        if (colorType === 6) a = toByte(s[3]);
        else if (
          alphaChunk &&
          s[0] === alphaChunk.readUInt16BE(0) &&
          s[1] === alphaChunk.readUInt16BE(2) &&
          s[2] === alphaChunk.readUInt16BE(4)
        ) {
          a = 0;
        }
      }

      rgba[out] = r;
      rgba[out + 1] = g;
      rgba[out + 2] = b;
      rgba[out + 3] = a;
    }
  }

  return { width, height, rgba };
}
