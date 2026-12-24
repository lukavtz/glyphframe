/**
 * Deterministic seeded particle layer: sparks, embers, snow, confetti, orbit.
 */

import { hash2D } from '../core/rng.js';
import { sampleGradient, blendColor } from '../core/color.js';
import { clamp } from '../core/easing.js';

const GLYPHS = {
  sparks: ['✦', '✧', '*', '+', '·', '.'],
  embers: ['•', '°', '*', '+', '.'],
  snow: ['*', '·', '.', '❄'],
  bits: ['0', '1', '·', '+'],
  confetti: ['▪', '▫', '●', '◆', '▲'],
};

export function renderParticles(buf, layer, { localTime, palette, seed }) {
  const count = Math.round(layer.count ?? 45);
  const style = layer.style || 'sparks';
  const glyphs = Array.isArray(layer.glyphs) && layer.glyphs.length > 0 ? layer.glyphs : GLYPHS[style] || GLYPHS.sparks;
  const speed = layer.speed ?? 1;
  const stops = Array.isArray(layer.colors) && layer.colors.length > 0 ? layer.colors : palette.stops;
  const opacity = clamp(layer.opacity ?? 1, 0, 1);
  const w = buf.width;
  const h = buf.height;

  for (let i = 0; i < count; i++) {
    const r1 = hash2D(i, 11, seed);
    const r2 = hash2D(i, 23, seed);
    const r3 = hash2D(i, 37, seed);
    const r4 = hash2D(i, 53, seed);

    let x = 0;
    let y = 0;
    let alpha = opacity;

    if (style === 'embers') {
      const life = ((r2 + localTime * (0.18 + r3 * 0.25) * speed) % 1 + 1) % 1;
      y = h - 1 - life * h;
      x = r1 * w + Math.sin(localTime * 2 + r4 * 12) * 2.5;
      alpha *= Math.sin(life * Math.PI);
    } else if (style === 'snow' || style === 'bits' || style === 'confetti') {
      const life = ((r2 + localTime * (0.15 + r3 * 0.22) * speed) % 1 + 1) % 1;
      y = life * h;
      x = r1 * w + Math.sin(localTime * 1.6 + r4 * 10) * 1.8;
      alpha *= 0.4 + 0.6 * r3;
    } else {
      // Twinkling drifting sparks
      const life = ((r2 + localTime * (0.08 + r3 * 0.14) * speed) % 1 + 1) % 1;
      x = (r1 * w + Math.sin(localTime * 0.9 + r4 * 18) * 3 + w) % w;
      y = (life * h + Math.cos(localTime * 0.7 + r1 * 15) * 1.2 + h) % h;
      alpha *= 0.3 + 0.7 * Math.abs(Math.sin(localTime * (2 + r3 * 4) + r4 * 20));
    }

    const gx = Math.round(x);
    const gy = Math.round(y);
    if (!buf.inBounds(gx, gy) || alpha < 0.08) continue;

    const ch = glyphs[Math.floor(r4 * glyphs.length)];
    const rawFg = sampleGradient(stops, clamp(r3 * 0.8 + 0.2, 0, 1));
    buf.set(gx, gy, ch, blendColor(buf.bg[gy * w + gx], rawFg, alpha), null, { bold: alpha > 0.75 });
  }
}
