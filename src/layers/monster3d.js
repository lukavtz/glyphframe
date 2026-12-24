/**
 * 3D extruded ASCII layer powered by ascii-forge's internal extrude3d & png modules.
 * Supports text masks (via built-in 5x7 font), geometric shapes, emblem logo,
 * or PNG mask files via zero-dep PNG decoding.
 */

import { createExtrudeRenderer, createEmblemMask, imageToMask, applyIntroTransition } from '../core/extrude3d.js';
import { decodePNG } from '../core/png.js';
import { readFileSync } from 'node:fs';
import { sampleGradient, blendColor } from '../core/color.js';
import { clamp } from '../core/easing.js';
import { textToMask, shapeToMask } from '../core/fonts.js';

const rendererCache = new Map();

function getMask(layer) {
  if (layer.source === 'logo' || layer.source === 'm') {
    return createEmblemMask(layer.maskSize || 48);
  }
  if (layer.source === 'shape') {
    return shapeToMask(layer.shape || 'diamond', layer.maskSize || 36);
  }
  if (layer.source === 'png' && layer.path) {
    const buf = readFileSync(layer.path);
    const png = decodePNG(buf);
    return imageToMask(png.width, png.height, png.rgba);
  }
  return textToMask(layer.text || 'FORGE', {
    scale: layer.maskScale || 3,
    spacing: layer.letterSpacing ?? 1,
    pad: layer.maskPad ?? 2,
  });
}

function getCachedRenderer(layer, width, height) {
  const key = JSON.stringify({
    id: layer.id,
    source: layer.source || 'text',
    text: layer.text || 'FORGE',
    shape: layer.shape,
    path: layer.path,
    maskSize: layer.maskSize,
    maskScale: layer.maskScale,
    letterSpacing: layer.letterSpacing,
    width,
    height,
    depth: layer.depth ?? 0.24,
    ramp: layer.ramp,
    tilt: layer.tilt ?? 0.28,
    light: layer.light,
  });
  if (rendererCache.has(key)) return rendererCache.get(key);
  const mask = getMask(layer);
  const renderer = createExtrudeRenderer(mask, {
    width,
    height,
    depth: layer.depth ?? 0.24,
    ramp: layer.ramp || ' .:-=+*#%@',
    tilt: layer.tilt ?? 0.28,
    light: layer.light || [-0.45, -0.55, 0.72],
    effect: layer.effect || 'spin3d',
    rotation: layer.rotation || 'spinY',
    speed: layer.speed ?? 1,
    invert: Boolean(layer.invert),
    intro: null,
  });
  rendererCache.set(key, renderer);
  if (rendererCache.size > 48) {
    const first = rendererCache.keys().next().value;
    rendererCache.delete(first);
  }
  return renderer;
}

export function renderMonster3D(buf, layer, { time, localTime, palette, seed }) {
  const w = Math.max(8, Math.round(layer.width ?? buf.width));
  const h = Math.max(6, Math.round(layer.height ?? buf.height));
  const ox = layer.x !== undefined ? Math.round(layer.x) : Math.floor((buf.width - w) / 2);
  const oy = layer.y !== undefined ? Math.round(layer.y) : Math.floor((buf.height - h) / 2);
  const opacity = clamp(layer.opacity ?? 1, 0, 1);

  const renderer = getCachedRenderer(layer, w, h);
  let frame = renderer(localTime, {
    effect: layer.effect || 'spin3d',
    rotation: layer.rotation || 'spinY',
    speed: layer.speed ?? 1,
    phase: layer.phase ?? 0,
    tilt: layer.tilt ?? 0.28,
  });

  // Optional deterministic intro animation
  if (layer.intro && layer.introDuration > 0 && localTime < layer.introDuration) {
    const progress = clamp(localTime / layer.introDuration, 0, 1);
    frame = applyIntroTransition(frame, layer.intro, progress, seed + (layer.introSeed || 0));
  }

  // Optional outro dissolve
  if (layer.outro && layer.outroDuration > 0) {
    const remaining = (layer.end ?? time + 10) - time;
    if (remaining < layer.outroDuration) {
      const progress = clamp(remaining / layer.outroDuration, 0, 1);
      frame = applyIntroTransition(frame, layer.outro, progress, seed + 99);
    }
  }

  const stops = Array.isArray(layer.colors) && layer.colors.length > 0
    ? layer.colors
    : palette.stops;
  const threshold = layer.threshold ?? 0.04;

  for (let y = 0; y < frame.height; y++) {
    for (let x = 0; x < frame.width; x++) {
      const i = y * frame.width + x;
      const ch = frame.chars[i];
      const br = frame.brightness[i];
      if (!ch || ch === ' ' || br < threshold) continue;

      const gx = ox + x;
      const gy = oy + y;
      if (!buf.inBounds(gx, gy)) continue;

      const gradientT = clamp(
        layer.colorMode === 'vertical'
          ? y / Math.max(1, frame.height - 1)
          : layer.colorMode === 'horizontal'
            ? x / Math.max(1, frame.width - 1)
            : br,
        0,
        1
      );
      const rawFg = layer.color || sampleGradient(stops, gradientT);
      const cellOpacity = opacity * clamp(br * 1.4, 0.25, 1);
      const fg = cellOpacity < 0.99 ? blendColor(buf.bg[gy * buf.width + gx], rawFg, cellOpacity) : rawFg;
      buf.set(gx, gy, ch, fg, null, { bold: br > 0.78 });
    }
  }
}
