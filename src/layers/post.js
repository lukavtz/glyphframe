/**
 * Post-processing layer: vignette, scanlines, and deterministic glitch slices.
 */

import { hash2D } from '../core/rng.js';
import { scaleColor, blendColor } from '../core/color.js';
import { clamp } from '../core/easing.js';

export function renderPost(buf, layer, { time, palette, seed }) {
  const w = buf.width;
  const h = buf.height;

  // Scanlines dimming every odd row
  if (layer.scanlines) {
    const strength = clamp(Number(layer.scanlines) === 1 ? 0.18 : Number(layer.scanlines), 0, 0.75);
    for (let y = 1; y < h; y += 2) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        buf.fg[i] = scaleColor(buf.fg[i], 1 - strength);
        buf.bg[i] = scaleColor(buf.bg[i], 1 - strength * 0.8);
      }
    }
  }

  // Vignette darkening corners
  if (layer.vignette) {
    const strength = clamp(Number(layer.vignette) === 1 ? 0.55 : Number(layer.vignette), 0, 0.95);
    const cx = (w - 1) / 2;
    const cy = (h - 1) / 2;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (x - cx) / cx;
        const dy = (y - cy) / cy;
        const d = Math.hypot(dx, dy);
        if (d <= 0.65) continue;
        const f = 1 - clamp((d - 0.65) / 0.85, 0, 1) * strength;
        const i = y * w + x;
        buf.fg[i] = scaleColor(buf.fg[i], f);
        buf.bg[i] = scaleColor(buf.bg[i], f);
      }
    }
  }

  // Deterministic horizontal slice glitch
  if (layer.glitch > 0) {
    const rate = layer.glitchRate ?? 10;
    const tick = Math.floor(time * rate);
    const prob = clamp(layer.glitch, 0, 1);
    const snapshot = buf.clone();
    for (let y = 0; y < h; y++) {
      const r = hash2D(y, tick, seed + 777);
      if (r < 1 - prob * 0.14) continue;
      const shift = Math.round((hash2D(y, tick + 9, seed) - 0.5) * 10);
      if (shift === 0) continue;
      for (let x = 0; x < w; x++) {
        const sx = (x - shift + w) % w;
        const di = y * w + x;
        const si = y * w + sx;
        buf.chars[di] = snapshot.chars[si];
        buf.fg[di] = blendColor(snapshot.fg[si], palette.accent2 || palette.accent, 0.35);
      }
    }
  }
}
