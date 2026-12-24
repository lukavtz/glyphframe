/**
 * Media-to-ASCII layer: loads any PNG directly (via core/png.js) or GIF/MP4
 * (extracted via ffmpeg into cached PNG frames) and renders into CellBuffer.
 */

import { readFileSync, existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { decodePNG } from '../core/png.js';
import { rgbToHex, sampleGradient, blendColor } from '../core/color.js';
import { clamp } from '../core/easing.js';

const mediaCache = new Map();
const DEFAULT_RAMP = ' .:-=+*#%@';

function loadMediaFrames(filePath, fps = 12) {
  const key = `${filePath}:${fps}`;
  if (mediaCache.has(key)) return mediaCache.get(key);
  if (!existsSync(filePath)) {
    throw new Error(`Image/video file not found: ${filePath}`);
  }

  const ext = extname(filePath).toLowerCase();
  let frames;

  if (ext === '.png') {
    const png = decodePNG(readFileSync(filePath));
    frames = [png];
  } else {
    // Extract video/GIF frames to a temp folder using ffmpeg
    const dir = mkdtempSync(join(tmpdir(), 'ascii-forge-media-'));
    execFileSync('ffmpeg', [
      '-y', '-i', filePath,
      '-vf', `fps=${fps},scale=160:-1`,
      join(dir, 'f_%04d.png'),
    ], { stdio: 'pipe' });
    const files = readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
    frames = files.map((f) => decodePNG(readFileSync(join(dir, f))));
  }

  if (!frames.length) throw new Error(`No decodable frames in ${filePath}`);
  mediaCache.set(key, frames);
  return frames;
}

export function renderImage(buf, layer, { localTime, palette, scene }) {
  if (!layer.path) return;
  const fps = layer.fps ?? scene.fps ?? 12;
  const frames = loadMediaFrames(layer.path, fps);
  const frameIdx = layer.loop === false
    ? Math.min(frames.length - 1, Math.floor(localTime * fps))
    : Math.floor(localTime * fps) % frames.length;
  const img = frames[frameIdx];

  const ramp = layer.ramp || DEFAULT_RAMP;
  const targetW = Math.max(4, Math.round(layer.width ?? buf.width));
  const autoH = Math.round((img.height / img.width) * targetW * 0.5);
  const targetH = Math.max(2, Math.round(layer.height ?? autoH));
  const ox = layer.x !== undefined ? Math.round(layer.x) : Math.floor((buf.width - targetW) / 2);
  const oy = layer.y !== undefined ? Math.round(layer.y) : Math.floor((buf.height - targetH) / 2);
  const opacity = clamp(layer.opacity ?? 1, 0, 1);
  const colorMode = layer.colorMode || 'palette'; // 'palette' | 'truecolor' | 'mono'
  const threshold = layer.threshold ?? 0.08;
  const invert = Boolean(layer.invert);
  const stops = Array.isArray(layer.colors) && layer.colors.length > 0 ? layer.colors : palette.stops;

  for (let y = 0; y < targetH; y++) {
    const sy = Math.min(img.height - 1, Math.floor((y / targetH) * img.height));
    for (let x = 0; x < targetW; x++) {
      const sx = Math.min(img.width - 1, Math.floor((x / targetW) * img.width));
      const p = (sy * img.width + sx) * 4;
      const r = img.rgba[p];
      const g = img.rgba[p + 1];
      const b = img.rgba[p + 2];
      const a = img.rgba[p + 3] / 255;
      if (a < 0.1) continue;

      let lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      if (invert) lum = 1 - lum;
      if (lum < threshold) continue;

      const gx = ox + x;
      const gy = oy + y;
      if (!buf.inBounds(gx, gy)) continue;

      const ri = Math.min(ramp.length - 1, Math.floor(lum * ramp.length));
      const ch = ramp[ri];
      if (!ch || ch === ' ') continue;

      const rawFg =
        colorMode === 'truecolor' ? rgbToHex(r, g, b) :
        colorMode === 'mono' ? palette.fg :
        sampleGradient(stops, lum);

      const cellAlpha = opacity * a;
      const fg = cellAlpha < 0.99 ? blendColor(buf.bg[gy * buf.width + gx], rawFg, cellAlpha) : rawFg;
      buf.set(gx, gy, ch, fg, null, { bold: lum > 0.82 });
    }
  }
}
