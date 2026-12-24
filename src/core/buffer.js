/**
 * CellBuffer: canonical frame representation shared across all layers and exporters.
 */

import { blendColor, ansiFg, ansiBg } from './color.js';

export const BOX_STYLES = {
  single:  { tl: '┌', tr: '┐', bl: '└', br: '┘', h: '─', v: '│' },
  double:  { tl: '╔', tr: '╗', bl: '╚', br: '╝', h: '═', v: '║' },
  rounded: { tl: '╭', tr: '╮', bl: '╰', br: '╯', h: '─', v: '│' },
  heavy:   { tl: '┏', tr: '┓', bl: '┗', br: '┛', h: '━', v: '┃' },
  ascii:   { tl: '+', tr: '+', bl: '+', br: '+', h: '-', v: '|' },
  cyber:   { tl: '▛', tr: '▜', bl: '▙', br: '▟', h: '▀', v: '▌' },
};

export class CellBuffer {
  constructor(width, height, bg = '#060812', fg = '#e6f7ff') {
    this.width = width;
    this.height = height;
    this.defaultBg = bg;
    this.defaultFg = fg;
    const n = width * height;
    this.chars = new Array(n).fill(' ');
    this.fg = new Array(n).fill(fg);
    this.bg = new Array(n).fill(bg);
    this.bold = new Uint8Array(n);
    this.dim = new Uint8Array(n);
  }

  idx(x, y) {
    return y * this.width + x;
  }

  inBounds(x, y) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  clear(char = ' ', fg = this.defaultFg, bg = this.defaultBg) {
    this.chars.fill(char);
    this.fg.fill(fg);
    this.bg.fill(bg);
    this.bold.fill(0);
    this.dim.fill(0);
  }

  set(x, y, char, fg = null, bg = null, { bold = false, dim = false, opacity = 1, skipSpace = false } = {}) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (!this.inBounds(ix, iy)) return;
    if (skipSpace && (!char || char === ' ')) return;
    const i = iy * this.width + ix;
    const a = opacity ?? 1;
    if (a <= 0.01) return;

    if (char !== null && char !== undefined) {
      this.chars[i] = char;
    }
    if (fg) {
      this.fg[i] = a >= 0.99 ? fg : blendColor(this.bg[i] || this.defaultBg, fg, a);
    }
    if (bg) {
      this.bg[i] = a >= 0.99 ? bg : blendColor(this.bg[i] || this.defaultBg, bg, a);
    }
    if (bold) this.bold[i] = 1;
    if (dim) this.dim[i] = 1;
  }

  get(x, y) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (!this.inBounds(ix, iy)) return null;
    const i = iy * this.width + ix;
    return {
      char: this.chars[i],
      fg: this.fg[i],
      bg: this.bg[i],
      bold: this.bold[i] === 1,
      dim: this.dim[i] === 1,
    };
  }

  drawText(x, y, text, fg, bg = null, opts = {}) {
    const lines = String(text).split('\n');
    for (let row = 0; row < lines.length; row++) {
      const line = lines[row];
      for (let col = 0; col < line.length; col++) {
        const ch = line[col];
        if (opts.skipSpace && ch === ' ') continue;
        this.set(x + col, y + row, ch, fg, bg, opts);
      }
    }
  }

  drawBox(x, y, w, h, { style = 'rounded', fg, bg = null, fill = false, title = null, titleFg = null, bold = false, opacity = 1 } = {}) {
    const s = BOX_STYLES[style] || BOX_STYLES.rounded;
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const x1 = x0 + Math.round(w) - 1;
    const y1 = y0 + Math.round(h) - 1;

    if (fill && bg) {
      for (let iy = y0 + 1; iy < y1; iy++) {
        for (let ix = x0 + 1; ix < x1; ix++) {
          this.set(ix, iy, ' ', fg, bg, { opacity });
        }
      }
    }

    this.set(x0, y0, s.tl, fg, bg, { bold, opacity });
    this.set(x1, y0, s.tr, fg, bg, { bold, opacity });
    this.set(x0, y1, s.bl, fg, bg, { bold, opacity });
    this.set(x1, y1, s.br, fg, bg, { bold, opacity });

    for (let ix = x0 + 1; ix < x1; ix++) {
      this.set(ix, y0, s.h, fg, bg, { bold, opacity });
      this.set(ix, y1, s.h, fg, bg, { bold, opacity });
    }
    for (let iy = y0 + 1; iy < y1; iy++) {
      this.set(x0, iy, s.v, fg, bg, { bold, opacity });
      this.set(x1, iy, s.v, fg, bg, { bold, opacity });
    }

    if (title) {
      const label = ` ${title} `;
      const startX = x0 + Math.max(1, Math.floor((w - label.length) / 2));
      this.drawText(startX, y0, label, titleFg || fg, bg, { bold: true, opacity });
    }
  }

  toPlainText() {
    const rows = [];
    for (let y = 0; y < this.height; y++) {
      rows.push(this.chars.slice(y * this.width, (y + 1) * this.width).join(''));
    }
    return rows.join('\n');
  }

  toAnsi({ mode = 'truecolor', includeBg = true } = {}) {
    const lines = [];
    const reset = '\x1b[0m';
    for (let y = 0; y < this.height; y++) {
      let line = '';
      let lastFg = null;
      let lastBg = null;
      let lastBold = false;
      let lastDim = false;
      for (let x = 0; x < this.width; x++) {
        const i = y * this.width + x;
        const ch = this.chars[i];
        const fg = this.fg[i];
        const bg = includeBg ? this.bg[i] : null;
        const b = this.bold[i] === 1;
        const d = this.dim[i] === 1;

        if (b !== lastBold || d !== lastDim) {
          line += reset;
          lastFg = null;
          lastBg = null;
          if (b) line += '\x1b[1m';
          if (d) line += '\x1b[2m';
          lastBold = b;
          lastDim = d;
        }
        if (fg !== lastFg) {
          line += ansiFg(fg, mode);
          lastFg = fg;
        }
        if (includeBg && bg !== lastBg) {
          line += ansiBg(bg, mode);
          lastBg = bg;
        }
        line += ch;
      }
      line += reset;
      lines.push(line);
    }
    return lines.join('\n');
  }

  clone() {
    const copy = new CellBuffer(this.width, this.height, this.defaultBg, this.defaultFg);
    copy.chars = [...this.chars];
    copy.fg = [...this.fg];
    copy.bg = [...this.bg];
    copy.bold = new Uint8Array(this.bold);
    copy.dim = new Uint8Array(this.dim);
    return copy;
  }
}
