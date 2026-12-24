/**
 * Typography layer: plain or 5x7 block text with reveal & motion effects.
 * Effects: static, typewriter, decode, glitch, wave, fade, slide
 */

import { hash2D, hash3D } from '../core/rng.js';
import { clamp, applyEasing } from '../core/easing.js';
import { blendColor, sampleGradient } from '../core/color.js';
import { renderBlockText } from '../core/fonts.js';

const SCRAMBLE = '!@#$%^&*<>?/\\[]{}0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function renderText(buf, layer, { time, localTime, palette, seed }) {
  const rawText = String(layer.text ?? '');
  const lines = layer.block
    ? renderBlockText(rawText, { on: layer.glyph || '█', off: ' ', spacing: layer.spacing ?? 1 })
    : rawText.split('\n');

  const maxLen = lines.reduce((m, l) => Math.max(m, l.length), 0);
  const align = layer.align || 'left';
  let baseX = layer.x ?? 0;
  let baseY = layer.y ?? 0;

  if (align === 'center' && layer.x === undefined) {
    baseX = Math.floor((buf.width - maxLen) / 2);
  } else if (align === 'right' && layer.x === undefined) {
    baseX = buf.width - maxLen - 2;
  }

  const effect = layer.effect || 'static';
  const revealDuration = Math.max(0.05, layer.revealDuration ?? 0.9);
  const progress = clamp(localTime / revealDuration, 0, 1);
  const opacity = clamp(layer.opacity ?? 1, 0, 1);
  const stops = Array.isArray(layer.colors) && layer.colors.length > 0 ? layer.colors : palette.stops;
  const fgBase = layer.color || palette.fg;

  // Slide offset
  let slideY = 0;
  if (effect === 'slide') {
    const p = applyEasing('easeOutBack', progress);
    slideY = Math.round((1 - p) * (layer.slideFrom ?? 6));
  }

  const totalChars = lines.reduce((sum, l) => sum + l.length, 0);
  let cursor = 0;

  for (let row = 0; row < lines.length; row++) {
    const line = lines[row];
    const lineOffset =
      align === 'center' && layer.x !== undefined
        ? -Math.floor(line.length / 2)
        : align === 'center'
          ? Math.floor((maxLen - line.length) / 2)
          : 0;

    for (let col = 0; col < line.length; col++) {
      let ch = line[col];
      cursor++;
      if (ch === ' ' && !layer.bg) continue;

      let charAlpha = opacity;
      let yOff = slideY;
      let bold = Boolean(layer.bold);
      let color = layer.gradient
        ? sampleGradient(stops, col / Math.max(1, maxLen - 1))
        : fgBase;

      if (effect === 'typewriter') {
        const shown = Math.floor(progress * totalChars);
        if (cursor > shown) continue;
        if (cursor === shown && Math.floor(time * 8) % 2 === 0 && progress < 1) {
          ch = layer.cursor || '█';
          color = palette.accent;
          bold = true;
        }
      } else if (effect === 'decode') {
        if (progress < 1) {
          const threshold = (cursor / Math.max(1, totalChars)) * 0.78;
          if (progress < threshold) {
            continue;
          }
          if (progress < threshold + 0.16) {
            const tick = Math.floor(time * 24);
            ch = SCRAMBLE[Math.floor(hash3D(col, row, tick, seed) * SCRAMBLE.length)];
            color = palette.accent;
            bold = true;
          }
        }
      } else if (effect === 'glitch') {
        const tick = Math.floor(time * 14);
        const r = hash3D(col, row, tick, seed);
        if (r > 0.94) {
          ch = SCRAMBLE[Math.floor(hash2D(col + tick, row, seed) * SCRAMBLE.length)];
          color = palette.accent2 || palette.accent;
          bold = true;
        }
      } else if (effect === 'wave') {
        yOff += Math.round(Math.sin(localTime * (layer.speed ?? 4) + col * 0.35) * (layer.amplitude ?? 1));
      } else if (effect === 'fade') {
        charAlpha *= applyEasing('easeOut', progress);
      }

      const gx = Math.round(baseX + lineOffset + col);
      const gy = Math.round(baseY + row + yOff);
      if (!buf.inBounds(gx, gy)) continue;

      const finalFg = charAlpha < 0.99 ? blendColor(buf.bg[gy * buf.width + gx], color, charAlpha) : color;
      buf.set(gx, gy, ch, finalFg, layer.bg || null, { bold, dim: Boolean(layer.dim) });
    }
  }
}
