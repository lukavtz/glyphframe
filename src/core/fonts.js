/**
 * Built-in crisp 5x7 bitmap font for block banners and 3D monster-ascii masks.
 * Zero external dependencies — turns any ASCII text into a solid Mask for 3D extrusion!
 */

const FONT_5X7 = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10011', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '10000', '11110', '00001', '00001', '11110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ':': ['00000', '00100', '00100', '00000', '00100', '00100', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '_': ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '*': ['00000', '10101', '01110', '11111', '01110', '10101', '00000'],
  '#': ['01010', '11111', '01010', '01010', '11111', '01010', '00000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

/**
 * Generates a monster-ascii compatible Mask { width, height, data } from any text string.
 * Upscaling keeps extruded 3D silhouettes crisp and chunky.
 */
export function textToMask(text, { scale = 3, spacing = 1, pad = 2 } = {}) {
  const upper = String(text || 'A').toUpperCase();
  const cols = upper.length * 5 + Math.max(0, upper.length - 1) * spacing;
  const rows = 7;
  const width = (cols + pad * 2) * scale;
  const height = (rows + pad * 2) * scale;
  const data = new Float32Array(width * height);

  for (let i = 0; i < upper.length; i++) {
    const ch = upper[i];
    const glyph = FONT_5X7[ch] || FONT_5X7[' '];
    const gx = (pad + i * (5 + spacing)) * scale;
    for (let r = 0; r < rows; r++) {
      const line = glyph[r];
      for (let c = 0; c < 5; c++) {
        if (line[c] === '1') {
          const px = gx + c * scale;
          const py = (pad + r) * scale;
          for (let dy = 0; dy < scale; dy++) {
            for (let dx = 0; dx < scale; dx++) {
              data[(py + dy) * width + (px + dx)] = 1;
            }
          }
        }
      }
    }
  }

  return { width, height, data };
}

/**
 * Generates crisp geometric shapes as a monster-ascii Mask.
 */
export function shapeToMask(shape = 'diamond', size = 32) {
  const w = size;
  const h = size;
  const data = new Float32Array(w * h);
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  const r = size * 0.42;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const d = Math.hypot(dx, dy);
      let on = false;
      if (shape === 'ring' || shape === 'donut') {
        on = d >= r * 0.48 && d <= r;
      } else if (shape === 'diamond') {
        on = Math.abs(dx) + Math.abs(dy) <= r * 1.15;
      } else if (shape === 'cube' || shape === 'square') {
        on = Math.abs(dx) <= r * 0.78 && Math.abs(dy) <= r * 0.78;
      } else if (shape === 'cross') {
        on = (Math.abs(dx) <= r * 0.3 && Math.abs(dy) <= r) || (Math.abs(dy) <= r * 0.3 && Math.abs(dx) <= r);
      } else if (shape === 'heart') {
        const nx = dx / (r * 0.85);
        const ny = -dy / (r * 0.85) + 0.15;
        const eq = Math.pow(nx * nx + ny * ny - 1, 3) - nx * nx * Math.pow(ny, 3);
        on = eq <= 0;
      } else {
        on = d <= r;
      }
      if (on) data[y * w + x] = 1;
    }
  }
  return { width: w, height: h, data };
}

/**
 * Renders text as crisp multi-line block ASCII using the built-in 5x7 font.
 */
export function renderBlockText(text, { on = '█', off = ' ', spacing = 1 } = {}) {
  const upper = String(text || '').toUpperCase();
  const lines = Array.from({ length: 7 }, () => '');
  for (let i = 0; i < upper.length; i++) {
    const glyph = FONT_5X7[upper[i]] || FONT_5X7[' '];
    for (let r = 0; r < 7; r++) {
      const sep = i > 0 ? off.repeat(spacing) : '';
      lines[r] += sep + glyph[r].replaceAll('1', on).replaceAll('0', off);
    }
  }
  return lines;
}
