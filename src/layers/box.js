/**
 * Unicode box / panel / HUD frame layer.
 */

import { clamp, applyEasing } from '../core/easing.js';

export function renderBox(buf, layer, { localTime, palette }) {
  const w = Math.round(layer.width ?? buf.width - 2);
  const h = Math.round(layer.height ?? buf.height - 2);
  const x = layer.x !== undefined ? Math.round(layer.x) : Math.floor((buf.width - w) / 2);
  const y = layer.y !== undefined ? Math.round(layer.y) : Math.floor((buf.height - h) / 2);
  const reveal = layer.revealDuration > 0 ? applyEasing('easeOut', clamp(localTime / layer.revealDuration, 0, 1)) : 1;
  const opacity = clamp((layer.opacity ?? 1) * reveal, 0, 1);
  if (opacity <= 0.01) return;

  buf.drawBox(x, y, w, h, {
    style: layer.style || 'rounded',
    fg: layer.color || palette.accent,
    bg: layer.fill ? layer.bg || palette.bg : null,
    fill: Boolean(layer.fill),
    title: layer.title || null,
    titleFg: layer.titleColor || palette.fg,
    bold: Boolean(layer.bold),
    opacity,
  });
}
