/**
 * Crisp SVG frame exporter & multi-frame contact-sheet storyboard generator.
 * Uses JetBrainsMono Nerd Font (fallback: Adwaita Mono, Liberation Mono, monospace).
 */

import { normalizeScene } from '../core/schema.js';
import { renderAtTime } from '../engine/render.js';

const FONT_STACK = "'JetBrainsMono Nerd Font', 'Adwaita Mono', 'Liberation Mono', monospace";

function escapeXml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/**
 * Converts a CellBuffer into a crisp standalone SVG document.
 */
export function bufferToSvg(buf, opts = {}) {
  const cellW = opts.cellW ?? 10;
  const cellH = opts.cellH ?? 20;
  // JetBrainsMono / Adwaita Mono advance width is exactly 0.6 * fontSize
  const fontSize = opts.fontSize ?? +(cellW / 0.6).toFixed(2);
  const padX = opts.padX ?? 20;
  const padY = opts.padY ?? 20;
  const glow = opts.glow !== false;
  const scanlines = opts.scanlines !== false;
  const borderRadius = opts.borderRadius ?? 12;

  const w = buf.width * cellW + padX * 2;
  const h = buf.height * cellH + padY * 2;
  const bg = buf.defaultBg || '#060812';

  const parts = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="geometricPrecision">`
  );

  // Defs: subtle glow filter + scanline pattern
  parts.push('<defs>');
  if (glow) {
    parts.push(
      '<filter id="glow" x="-10%" y="-10%" width="120%" height="120%">' +
        '<feGaussianBlur stdDeviation="1.4" result="blur"/>' +
        '<feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>' +
        '</filter>'
    );
  }
  if (scanlines) {
    parts.push(
      '<pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse">' +
        '<rect width="4" height="2" fill="#000000" fill-opacity="0.16"/>' +
        '</pattern>'
    );
  }
  parts.push('</defs>');

  // Background card
  parts.push(`<rect width="${w}" height="${h}" rx="${borderRadius}" fill="${bg}"/>`);

  // Non-default cell backgrounds
  const bgRects = [];
  for (let y = 0; y < buf.height; y++) {
    for (let x = 0; x < buf.width; x++) {
      const i = y * buf.width + x;
      const cellBg = buf.bg[i];
      if (cellBg && cellBg !== bg) {
        bgRects.push(
          `<rect x="${padX + x * cellW}" y="${padY + y * cellH}" width="${cellW}" height="${cellH}" fill="${cellBg}"/>`
        );
      }
    }
  }
  if (bgRects.length > 0) parts.push(`<g>${bgRects.join('')}</g>`);

  // Text runs grouped per row + color + weight for compact, fast SVG rendering
  parts.push(
    `<g font-family="${FONT_STACK}" font-size="${fontSize}" text-anchor="start" xml:space="preserve"${glow ? ' filter="url(#glow)"' : ''}>`
  );
  for (let y = 0; y < buf.height; y++) {
    const baseline = padY + y * cellH + Math.round(cellH * 0.76);
    let x = 0;
    while (x < buf.width) {
      const i = y * buf.width + x;
      const ch = buf.chars[i];
      if (!ch || ch === ' ') {
        x++;
        continue;
      }
      const fg = buf.fg[i];
      const bold = buf.bold[i] === 1;
      const dim = buf.dim[i] === 1;
      const startX = x;
      let run = ch;
      x++;
      while (x < buf.width) {
        const j = y * buf.width + x;
        const c2 = buf.chars[j];
        if (!c2 || c2 === ' ' || buf.fg[j] !== fg || (buf.bold[j] === 1) !== bold || (buf.dim[j] === 1) !== dim) {
          break;
        }
        run += c2;
        x++;
      }
      const px = padX + startX * cellW;
      const attrs = [
        `x="${px}"`,
        `y="${baseline}"`,
        `fill="${fg}"`,
        bold ? 'font-weight="700"' : '',
        dim ? 'fill-opacity="0.65"' : '',
      ]
        .filter(Boolean)
        .join(' ');
      parts.push(`<text ${attrs}>${escapeXml(run)}</text>`);
    }
  }
  parts.push('</g>');

  if (scanlines) {
    parts.push(`<rect width="${w}" height="${h}" rx="${borderRadius}" fill="url(#scan)" pointer-events="none"/>`);
  }

  parts.push('</svg>');
  return parts.join('\n');
}

/**
 * Generates a storyboard contact sheet SVG showing N evenly spaced frames
 * so AI agents and humans can visually inspect timing, composition, and legibility.
 */
export function renderContactSheetSvg(sceneInput, opts = {}) {
  const scene = normalizeScene(sceneInput);
  const count = Math.max(2, Math.min(12, opts.frames ?? 6));
  const cols = opts.cols ?? 3;
  const rows = Math.ceil(count / cols);

  const cellW = 7;
  const cellH = 14;
  const fontSize = +(cellW / 0.6).toFixed(2);
  const innerPad = 10;
  const tileW = scene.canvas.width * cellW + innerPad * 2;
  const tileH = scene.canvas.height * cellH + innerPad * 2 + 24;
  const gap = 16;
  const headerH = 54;
  const sheetW = cols * tileW + (cols + 1) * gap;
  const sheetH = headerH + rows * tileH + (rows + 1) * gap;

  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${sheetW}" height="${sheetH}" viewBox="0 0 ${sheetW} ${sheetH}">`);
  parts.push(`<rect width="${sheetW}" height="${sheetH}" fill="#05060b"/>`);
  parts.push(
    `<text x="${gap}" y="30" fill="${scene.palette.accent}" font-family="${FONT_STACK}" font-size="18" font-weight="700">${escapeXml(scene.title)}</text>`
  );
  parts.push(
    `<text x="${gap}" y="47" fill="#9fb2cc" font-family="${FONT_STACK}" font-size="11">${scene.canvas.width}x${scene.canvas.height} · ${scene.fps} FPS · ${scene.duration}s (${scene.totalFrames} frames) · seed=${scene.seed} · palette=${scene.palette.name}</text>`
  );

  for (let k = 0; k < count; k++) {
    const col = k % cols;
    const row = Math.floor(k / cols);
    const tx = gap + col * (tileW + gap);
    const ty = headerH + gap + row * (tileH + gap);
    const frac = count === 1 ? 0 : k / (count - 1);
    const t = frac * (scene.duration - 1 / scene.fps);
    const fIdx = Math.round(t * scene.fps);
    const buf = renderAtTime(scene, t);

    parts.push(`<g transform="translate(${tx}, ${ty})">`);
    parts.push(`<rect width="${tileW}" height="${tileH}" rx="8" fill="${scene.palette.bg}" stroke="${scene.palette.dim}" stroke-width="1"/>`);
    parts.push(
      `<text x="10" y="17" fill="${scene.palette.accent}" font-family="${FONT_STACK}" font-size="11" font-weight="700">F${String(fIdx).padStart(3, '0')} · ${t.toFixed(2)}s</text>`
    );

    const gY = 24;
    parts.push(`<g transform="translate(0, ${gY})" font-family="${FONT_STACK}" font-size="${fontSize}" xml:space="preserve">`);
    for (let y = 0; y < buf.height; y++) {
      const baseline = innerPad + y * cellH + Math.round(cellH * 0.78);
      let x = 0;
      while (x < buf.width) {
        const i = y * buf.width + x;
        const ch = buf.chars[i];
        if (!ch || ch === ' ') {
          x++;
          continue;
        }
        const fg = buf.fg[i];
        const bold = buf.bold[i] === 1;
        const startX = x;
        let run = ch;
        x++;
        while (x < buf.width) {
          const j = y * buf.width + x;
          const c2 = buf.chars[j];
          if (!c2 || c2 === ' ' || buf.fg[j] !== fg || (buf.bold[j] === 1) !== bold) break;
          run += c2;
          x++;
        }
        parts.push(
          `<text x="${innerPad + startX * cellW}" y="${baseline}" fill="${fg}"${bold ? ' font-weight="700"' : ''}>${escapeXml(run)}</text>`
        );
      }
    }
    parts.push('</g></g>');
  }

  parts.push('</svg>');
  return parts.join('\n');
}
