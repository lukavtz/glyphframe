/**
 * Deterministic scene transition layer:
 *   wipe (left|right|up|down), iris, blinds, dissolve, glitch-cut
 */

import { hash2D } from '../core/rng.js';
import { clamp, applyEasing } from '../core/easing.js';
import { blendColor } from '../core/color.js';

export function renderTransition(buf, layer, { localTime, palette, seed }) {
  const duration = Math.max(0.05, layer.duration ?? ((layer.end ?? 1) - (layer.start ?? 0)));
  const raw = clamp(localTime / duration, 0, 1);
  // direction: 'in' reveals scene from color, 'out' covers scene to color
  const mode = layer.mode || 'in';
  const p = applyEasing(layer.ease || 'easeInOut', mode === 'out' ? 1 - raw : raw);
  const style = layer.style || 'wipe';
  const edgeColor = layer.edgeColor || palette.accent;
  const fillBg = layer.color || palette.bg;
  const dir = layer.direction || 'left';
  const w = buf.width;
  const h = buf.height;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let covered = false;
      let isEdge = false;

      if (style === 'wipe') {
        const pos =
          dir === 'right' ? 1 - x / w :
          dir === 'up' ? 1 - y / h :
          dir === 'down' ? y / h :
          x / w;
        covered = pos >= p;
        isEdge = Math.abs(pos - p) < 0.035 && p > 0.01 && p < 0.99;
      } else if (style === 'iris') {
        const dx = (x - (w - 1) / 2) / (w * 0.5);
        const dy = (y - (h - 1) / 2) / (h * 0.5);
        const dist = Math.hypot(dx, dy) / Math.SQRT2;
        covered = dist >= p;
        isEdge = Math.abs(dist - p) < 0.045 && p > 0.02 && p < 0.98;
      } else if (style === 'blinds') {
        const bands = Math.max(2, Math.round(layer.bands ?? 6));
        const bandPos = ((y / h) * bands) % 1;
        covered = bandPos >= p;
        isEdge = Math.abs(bandPos - p) < 0.08 && p > 0.02 && p < 0.98;
      } else if (style === 'glitch-cut') {
        const band = Math.floor(y / 2);
        const jitter = (hash2D(band, Math.floor(raw * 18), seed) - 0.5) * 0.45;
        const threshold = clamp(p + jitter, 0, 1);
        const n = hash2D(x, band, seed + 31);
        covered = n >= threshold;
        isEdge = Math.abs(n - threshold) < 0.07 && p > 0.02 && p < 0.98;
      } else {
        // dissolve
        const n = hash2D(x, y, seed + 17);
        covered = n >= p;
        isEdge = Math.abs(n - p) < 0.04 && p > 0.02 && p < 0.98;
      }

      if (covered) {
        buf.set(x, y, ' ', fillBg, fillBg);
      } else if (isEdge && layer.edge !== false) {
        const i = y * w + x;
        buf.set(x, y, layer.edgeChar || (style === 'iris' ? '·' : '░'), blendColor(buf.bg[i], edgeColor, 0.85), null, { bold: true });
      }
    }
  }
}
