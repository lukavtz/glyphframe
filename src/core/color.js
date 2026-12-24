/**
 * Color helpers, ANSI encoders, and curated retro/cyber palettes.
 */

import { clamp } from './easing.js';

export const PALETTES = {
  cyber: {
    name: 'cyber',
    bg: '#060812',
    fg: '#e6f7ff',
    stops: ['#0d1b3d', '#00a6fb', '#00f5d4', '#ff2a85', '#ffe66d'],
    accent: '#00f5d4',
    accent2: '#ff2a85',
    dim: '#2c3d5e',
    glow: '#00f5d4',
  },
  amber: {
    name: 'amber',
    bg: '#0c0700',
    fg: '#ffd166',
    stops: ['#2a1400', '#7a3500', '#d46b00', '#ffb000', '#fff0b3'],
    accent: '#ffb000',
    accent2: '#ff7b00',
    dim: '#4d2b00',
    glow: '#ff9500',
  },
  phosphor: {
    name: 'phosphor',
    bg: '#030d05',
    fg: '#b8ffca',
    stops: ['#071f0c', '#0e4d1c', '#18a33a', '#39ff6a', '#dcffe4'],
    accent: '#39ff6a',
    accent2: '#00d97e',
    dim: '#123d1c',
    glow: '#2aff5f',
  },
  matrix: {
    name: 'matrix',
    bg: '#020804',
    fg: '#caffd8',
    stops: ['#041a08', '#0a4716', '#00b341', '#00ff66', '#ffffff'],
    accent: '#00ff66',
    accent2: '#9effc4',
    dim: '#0a3314',
    glow: '#00ff66',
  },
  vaporwave: {
    name: 'vaporwave',
    bg: '#0e0620',
    fg: '#ffe6fa',
    stops: ['#1a0b3b', '#6d1b7b', '#ff2e93', '#ff8c42', '#00f0ff'],
    accent: '#ff2e93',
    accent2: '#00f0ff',
    dim: '#3d2063',
    glow: '#ff2e93',
  },
  ice: {
    name: 'ice',
    bg: '#050a14',
    fg: '#eaf6ff',
    stops: ['#0a1930', '#1d4d7a', '#3ca0d9', '#7fe0ff', '#ffffff'],
    accent: '#7fe0ff',
    accent2: '#3ca0d9',
    dim: '#1b314d',
    glow: '#62d4ff',
  },
  blood: {
    name: 'blood',
    bg: '#0b0305',
    fg: '#ffe3e6',
    stops: ['#24060b', '#6e0e1e', '#c91834', '#ff4d6d', '#ffd6de'],
    accent: '#ff3355',
    accent2: '#ff8fa3',
    dim: '#42121b',
    glow: '#ff2244',
  },
  mono: {
    name: 'mono',
    bg: '#0a0a0a',
    fg: '#f2f2f2',
    stops: ['#1a1a1a', '#444444', '#7a7a7a', '#b8b8b8', '#ffffff'],
    accent: '#ffffff',
    accent2: '#a8a8a8',
    dim: '#3a3a3a',
    glow: '#d0d0d0',
  },
};

export function getPalette(paletteOrName) {
  if (!paletteOrName) return PALETTES.cyber;
  if (typeof paletteOrName === 'string') return PALETTES[paletteOrName] || PALETTES.cyber;
  const base = PALETTES[paletteOrName.name] || PALETTES.cyber;
  return { ...base, ...paletteOrName };
}

export function hexToRgb(hex) {
  if (!hex || hex === 'transparent') return null;
  let s = hex.replace('#', '');
  if (s.length === 3) {
    s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  }
  const n = parseInt(s.slice(0, 6), 16);
  if (Number.isNaN(n)) return [255, 255, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r, g, b) {
  const c = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function lerpColor(hexA, hexB, t) {
  const a = hexToRgb(hexA) || [0, 0, 0];
  const b = hexToRgb(hexB) || [255, 255, 255];
  const k = clamp(t, 0, 1);
  return rgbToHex(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
}

export function sampleGradient(stops, t) {
  if (!stops || stops.length === 0) return '#ffffff';
  if (stops.length === 1) return stops[0];
  const k = clamp(t, 0, 1) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(k));
  return lerpColor(stops[i], stops[i + 1], k - i);
}

export function scaleColor(hex, factor) {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  return rgbToHex(rgb[0] * factor, rgb[1] * factor, rgb[2] * factor);
}

export function blendColor(bgHex, fgHex, alpha) {
  const a = clamp(alpha, 0, 1);
  if (a >= 0.999) return fgHex;
  if (a <= 0.001) return bgHex;
  return lerpColor(bgHex || '#000000', fgHex, a);
}

export function rgbToAnsi256(r, g, b) {
  if (r === g && g === b) {
    if (r < 8) return 16;
    if (r > 248) return 231;
    return Math.round(((r - 8) / 247) * 24) + 232;
  }
  return 16 + 36 * Math.round((r / 255) * 5) + 6 * Math.round((g / 255) * 5) + Math.round((b / 255) * 5);
}

export function ansiFg(hex, mode = 'truecolor') {
  const rgb = hexToRgb(hex);
  if (!rgb) return '';
  if (mode === '256') return `\x1b[38;5;${rgbToAnsi256(rgb[0], rgb[1], rgb[2])}m`;
  if (mode === '16') {
    const lum = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
    const bright = lum > 150 ? 90 : 30;
    const r = rgb[0] > 110 ? 1 : 0;
    const g = rgb[1] > 110 ? 2 : 0;
    const b = rgb[2] > 110 ? 4 : 0;
    return `\x1b[${bright + (r + g + b || 7)}m`;
  }
  return `\x1b[38;2;${rgb[0]};${rgb[1]};${rgb[2]}m`;
}

export function ansiBg(hex, mode = 'truecolor') {
  const rgb = hexToRgb(hex);
  if (!rgb) return '';
  if (mode === '256') return `\x1b[48;5;${rgbToAnsi256(rgb[0], rgb[1], rgb[2])}m`;
  if (mode === '16') return '';
  return `\x1b[48;2;${rgb[0]};${rgb[1]};${rgb[2]}m`;
}
