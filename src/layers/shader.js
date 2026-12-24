/**
 * Procedural deterministic cell-shader layers.
 * Presets: plasma, waves, rain, tunnel, starfield, metaballs, fire, grid3d
 */

import { hash2D, hash3D, fbm2D } from '../core/rng.js';
import { sampleGradient, blendColor } from '../core/color.js';
import { clamp } from '../core/easing.js';

const RAMPS = {
  classic: ' .:-=+*#%@',
  blocks: ' ░▒▓█',
  dots: ' ·•●◉',
  matrix: ' 01アイウエオカキクケコサシスセソ',
  minimal: ' .,:;ox%#',
  grid: ' ·-+*#',
};

export function renderShader(buf, layer, { time, localTime, palette, seed }) {
  const mode = layer.shader || 'plasma';
  const opacity = clamp(layer.opacity ?? 1, 0, 1);
  const speed = layer.speed ?? 1;
  const t = localTime * speed;
  const stops = Array.isArray(layer.colors) && layer.colors.length > 0 ? layer.colors : palette.stops;
  const ramp = layer.ramp || (mode === 'rain' ? RAMPS.matrix : mode === 'grid3d' ? RAMPS.grid : RAMPS.classic);
  const w = buf.width;
  const h = buf.height;
  const aspect = 0.5;
  const cx = w / 2;
  const cy = h / 2;
  const scale = layer.scale ?? 1;
  const intensity = layer.intensity ?? 1;

  if (mode === 'rain') {
    const density = clamp(layer.density ?? 0.55, 0.1, 1);
    const trail = Math.max(4, Math.round(layer.trail ?? 10));
    const glyphSet = layer.ramp || '0123456789ABCDEF$#@*+=-:.';
    for (let x = 0; x < w; x++) {
      if (hash2D(x, 7, seed) > density) continue;
      const colSpeed = (4 + hash2D(x, 19, seed) * 10) * speed;
      const offset = hash2D(x, 31, seed) * (h + trail) * 2;
      const head = ((t * colSpeed + offset) % (h + trail + 4)) - 2;
      for (let y = 0; y < h; y++) {
        const dist = head - y;
        if (dist < 0 || dist > trail) continue;
        const life = 1 - dist / trail;
        const tick = Math.floor(t * (dist < 1 ? 12 : 4) + x * 0.3 + y * 0.7);
        const gi = Math.floor(hash3D(x, y, tick, seed) * glyphSet.length);
        const ch = glyphSet[gi];
        const color = dist < 1.2 ? '#eafff0' : sampleGradient(stops, clamp(life * 0.9, 0, 1));
        const a = opacity * life * intensity;
        buf.set(x, y, ch, blendColor(buf.bg[y * w + x], color, a), null, { bold: dist < 1.2, dim: life < 0.35 });
      }
    }
    return;
  }

  if (mode === 'starfield') {
    const count = Math.round(layer.count ?? 90);
    for (let i = 0; i < count; i++) {
      const rx = (hash2D(i, 1, seed) - 0.5) * 2;
      const ry = (hash2D(i, 2, seed) - 0.5) * 2;
      const z0 = hash2D(i, 3, seed);
      const z = ((z0 - t * 0.35) % 1 + 1) % 1 + 0.04;
      const px = cx + (rx / z) * (w * 0.28);
      const py = cy + (ry / z) * (h * 0.38);
      if (!buf.inBounds(px, py)) continue;
      const depth = clamp(1 - z, 0, 1);
      const ch = depth > 0.8 ? '✦' : depth > 0.55 ? '*' : depth > 0.3 ? '+' : '.';
      const color = sampleGradient(stops, depth);
      buf.set(px, py, ch, blendColor(buf.bg[Math.round(py) * w + Math.round(px)], color, opacity * depth * intensity), null, {
        bold: depth > 0.78,
      });
    }
    return;
  }

  if (mode === 'grid3d') {
    // Outrun / synthwave scrolling perspective horizon grid
    const horizon = Math.floor(h * (layer.horizon ?? 0.44));
    for (let y = horizon; y < h; y++) {
      const dy = (y - horizon) / Math.max(1, h - horizon - 1);
      const z = 1 / (dy + 0.14);
      const gridZ = (((z * 0.65 + t * 1.8) % 1) + 1) % 1;
      const isHLine = gridZ < 0.18;
      for (let x = 0; x < w; x++) {
        const dx = (x - cx) / (w * 0.5);
        const perspectiveX = dx * (1.2 + (1 - dy) * 3.8);
        const gx = ((perspectiveX % 1) + 1) % 1;
        const isVLine = gx < 0.08 || gx > 0.92;
        if (y === horizon) {
          buf.set(x, y, '─', blendColor(buf.bg[y * w + x], stops[stops.length - 1], opacity * 0.95), null, { bold: true });
        } else if (isHLine || isVLine) {
          const fade = clamp(0.28 + dy * 0.72, 0.2, 1) * opacity * intensity;
          const ch = isHLine && isVLine ? '┼' : isHLine ? '─' : Math.abs(dx) < 0.14 ? '│' : dx < 0 ? '/' : '\\';
          const c = sampleGradient(stops, clamp(dy * 0.8 + (isHLine ? 0.2 : 0), 0, 1));
          buf.set(x, y, ch, blendColor(buf.bg[y * w + x], c, fade), null, { dim: dy < 0.25, bold: isHLine && dy > 0.65 });
        }
      }
    }
    return;
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = ((x - cx) / w) * 2 * scale;
      const ny = ((y - cy) / (h * aspect)) * scale;
      let v = 0;

      if (mode === 'plasma') {
        v =
          Math.sin(nx * 3.1 + t * 1.4) +
          Math.sin(ny * 2.7 - t * 1.1) +
          Math.sin((nx + ny) * 2.2 + t * 0.9) +
          Math.sin(Math.hypot(nx, ny) * 4.0 - t * 1.8);
        v = (v + 4) / 8;
      } else if (mode === 'waves') {
        const w1 = Math.sin(nx * 4.2 + t * 1.8) * 0.4;
        const w2 = Math.sin(nx * 2.1 - t * 1.2) * 0.25;
        const dist = Math.abs(ny * 0.7 - (w1 + w2));
        v = Math.max(0, 1 - dist * 1.4);
      } else if (mode === 'tunnel') {
        const r = Math.hypot(nx, ny) + 0.05;
        const a = Math.atan2(ny, nx);
        const u = 1.2 / r + t * 1.5;
        const angleWave = Math.sin(a * 6 + t * 0.7) * 0.5 + 0.5;
        v = (Math.sin(u * 3.2) * 0.5 + 0.5) * 0.7 + angleWave * 0.3;
        v *= clamp(r * 1.4, 0.2, 1);
      } else if (mode === 'metaballs') {
        const b1 = 0.28 / (Math.hypot(nx - Math.sin(t * 0.9) * 0.55, ny - Math.cos(t * 0.7) * 0.35) + 0.12);
        const b2 = 0.28 / (Math.hypot(nx - Math.cos(t * 1.1) * 0.5, ny - Math.sin(t * 0.8) * 0.4) + 0.12);
        const b3 = 0.22 / (Math.hypot(nx - Math.sin(t * 0.5 + 2) * 0.35, ny - Math.cos(t * 1.3) * 0.3) + 0.12);
        v = clamp((b1 + b2 + b3) * 0.46, 0, 1);
      } else if (mode === 'fire') {
        const base = clamp(1 - (h - 1 - y) / (h * 0.85), 0, 1);
        const n = fbm2D(x * 0.12 * scale, y * 0.18 * scale + t * 3.2, seed, 3);
        v = clamp((1 - base) * 0.15 + n * (base < 0.15 ? 0 : 1.15) - (h - 1 - y) / h * 0.85 + 0.35, 0, 1);
      } else {
        v = fbm2D(nx * 2.2 + t * 0.35, ny * 2.2 - t * 0.25, seed, 3);
      }

      v = clamp(v * intensity, 0, 1);
      const minThreshold = layer.threshold ?? 0.16;
      if (v < minThreshold) continue;

      const ri = Math.min(ramp.length - 1, Math.floor(v * ramp.length));
      const ch = ramp[ri];
      if (!ch || ch === ' ') continue;

      const rawFg = sampleGradient(stops, v);
      const fg = opacity < 0.99 ? blendColor(buf.bg[y * w + x], rawFg, opacity) : rawFg;
      buf.set(x, y, ch, fg, null, { dim: v < 0.38, bold: v > 0.85 });
    }
  }
}
