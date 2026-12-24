/**
 * Clean, self-contained 3D ASCII mask extrusion & intro engine.
 * Zero external dependencies — integrates directly with ascii-forge's rng & easing utilities.
 *
 * Portions of the extrusion/pose/intro algorithms are adapted from monster-ascii
 * (Apache-2.0 License; see NOTICE in repository root).
 */

import { clamp, EASINGS } from './easing.js';
import { hash2D, hash3D } from './rng.js';

export const EFFECTS_3D = ['spin3d', 'wave', 'glitch', 'scan', 'breathe', 'static'];
export const ROTATIONS_3D = ['spinY', 'spinX', 'roll', 'tumble', 'wobble', 'flip', 'orbit', 'bounce'];
export const INTROS_3D = ['assemble', 'rain', 'scatter', 'decode', 'sweep', 'dissolve'];

const DECODE_GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+=<>?';

// Minimal 3x3 matrix helpers (row-major)
const matX = (a) => [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)];
const matY = (a) => [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)];
const matZ = (a) => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];

function matMul(a, b) {
  const out = new Array(9);
  for (let row = 0; row < 3; row++) {
    const r = row * 3;
    for (let col = 0; col < 3; col++) {
      out[r + col] = a[r] * b[col] + a[r + 1] * b[3 + col] + a[r + 2] * b[6 + col];
    }
  }
  return out;
}

function holdWave(phase, span) {
  const n = Math.floor(phase);
  const f = Math.min(1, (phase - n) / span);
  return n + f * f * (3 - 2 * f);
}

/**
 * Computes the 3x3 rotation matrix and optional vertical offset/squash for a given rotation mode.
 */
export function computePose(rotation, t, tilt = 0.16) {
  const s = Math.sin;
  switch (rotation) {
    case 'spinY':
      return { m: matMul(matX(tilt + s(t * 0.5) * 0.12), matY(t * 0.8)) };
    case 'spinX':
      return { m: matMul(matY(s(t * 0.5) * 0.18), matX(tilt + t * 0.8)) };
    case 'roll':
      return { m: matMul(matX(tilt), matMul(matY(s(t * 0.5) * 0.3), matZ(t * 0.8))), fit: 0.68 };
    case 'tumble':
      return { m: matMul(matY(t * 0.8), matX(tilt + t * 0.6)), fit: 0.68 };
    case 'wobble':
      return { m: matMul(matX(tilt + s(t * 1.1 + 1) * 0.3), matMul(matY(s(t * 1.6) * 0.7), matZ(s(t * 1.3) * 0.14))) };
    case 'flip':
      return { m: matMul(matX(tilt), matY(Math.PI * holdWave(t / 2.2, 0.55))) };
    case 'orbit': {
      const p = t * 0.7;
      return { m: matMul(matZ(p), matMul(matX(0.5), matMul(matZ(-p), matY(t * 0.5)))), fit: 0.68 };
    }
    case 'bounce': {
      const f = (t * 0.9) % 1;
      const h = 4 * f * (1 - f);
      return { m: matMul(matX(tilt), matY(t * 0.5)), dy: 0.2 - 0.4 * h, sy: 1 - 0.12 * Math.pow(1 - h, 10), fit: 0.66 };
    }
    default:
      throw new Error(`Unknown 3D rotation: ${rotation}`);
  }
}

/**
 * Converts RGBA pixel buffer into a luminance-weighted coverage mask.
 */
export function imageToMask(width, height, rgba) {
  if (rgba.length !== width * height * 4) {
    throw new Error('Invalid RGBA buffer dimensions');
  }
  const data = new Float32Array(width * height);
  for (let i = 0; i < data.length; i++) {
    const off = i * 4;
    const alpha = rgba[off + 3] / 255;
    const lum = (0.2126 * rgba[off] + 0.7152 * rgba[off + 1] + 0.0722 * rgba[off + 2]) / 255;
    data[i] = alpha * (0.25 + 0.75 * lum);
  }
  return { width, height, data };
}

/**
 * Built-in geometric "M" emblem mask (supersampled 4x4 polygon rasterizer).
 */
export function createEmblemMask(size = 48) {
  const poly = [
    [0, 1], [0, 0], [0.2, 0], [0.5, 0.48], [0.8, 0], [1, 0],
    [1, 1], [0.8, 1], [0.8, 0.3], [0.5, 0.78], [0.2, 0.3], [0.2, 1],
  ].map(([x, y]) => [0.05 + x * 0.9, 0.05 + y * 0.9]);

  const sub = 4;
  const hi = size * sub;
  const data = new Float32Array(size * size);

  for (let sy = 0; sy < hi; sy++) {
    const y = (sy + 0.5) / hi;
    const hits = [];
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, ay] = poly[i];
      const [bx, by] = poly[j];
      if ((ay > y) !== (by > y)) {
        hits.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
      }
    }
    hits.sort((a, b) => a - b);
    for (let k = 0; k + 1 < hits.length; k += 2) {
      const start = Math.max(0, Math.ceil(hits[k] * hi - 0.5));
      const end = Math.min(hi, Math.ceil(hits[k + 1] * hi - 0.5));
      const row = Math.floor(sy / sub) * size;
      for (let sx = start; sx < end; sx++) {
        data[row + Math.floor(sx / sub)] += 1 / (sub * sub);
      }
    }
  }
  return { width: size, height: size, data };
}

/**
 * Samples a closed 3D extruded point cloud (front face, back face, side walls) from a 2D mask.
 */
export function buildExtrudedModel(mask, depth = 0.24) {
  const { width: w, height: h, data } = mask;
  const points = [];
  const isSolid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && data[y * w + x] > 0.03;
  const halfD = depth / 2;
  const stepZ = Math.max(0.01, 2 / w);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!isSolid(x, y)) continue;
      const px = ((x + 0.5 - w / 2) / w) * 2;
      const py = ((y + 0.5 - h / 2) / w) * 2;
      const lum = data[y * w + x];

      // Front and back caps
      points.push([px, py, -halfD, 0, 0, -1, lum]);
      points.push([px, py, halfD, 0, 0, 1, lum]);

      // Boundary side walls
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        if (!isSolid(x + dx, y + dy)) {
          for (let z = -halfD; z <= halfD + 1e-6; z += stepZ) {
            points.push([px + dx / w, py + dy / w, z, dx, dy, 0, lum]);
          }
        }
      }
    }
  }
  return points;
}

/**
 * Creates a reusable 3D ASCII renderer for a mask with cached auto-fit bounds.
 */
export function createExtrudeRenderer(mask, defaults = {}) {
  let cachedDepth = null;
  let model = null;
  const fitCache = new Map();

  function measureFit(w, h, rotation, tilt, baseFit) {
    const key = `${w}x${h}:${rotation}:${tilt}:${cachedDepth}:${baseFit}`;
    if (fitCache.has(key)) return fitCache.get(key);

    const aspect = w / (2 * h);
    let maxH = 1e-6;
    let minV = 0;
    let maxV = 0;

    for (let s = 0; s < 40; s += 0.25) {
      const { m, dy = 0, sy = 1 } = computePose(rotation, s, tilt);
      for (let i = 0; i < model.length; i += 2) {
        const [x, y, z, nx, ny, nz] = model[i];
        if (m[6] * nx + m[7] * ny + m[8] * nz < -0.08) continue;
        const rz = m[6] * x + m[7] * y + m[8] * z;
        const persp = 1 / (1 - rz * 0.18);
        const rx = Math.abs((m[0] * x + m[1] * y + m[2] * z) * persp * baseFit);
        const vy = ((m[3] * x + m[4] * y + m[5] * z) * sy + dy) * persp * baseFit * aspect;
        if (rx > maxH) maxH = rx;
        if (vy < minV) minV = vy;
        if (vy > maxV) maxV = vy;
      }
    }

    const mult = Math.min(1, 0.9 / Math.max(maxH, (maxV - minV) / 2));
    const shiftY = (-(maxV + minV) / 2) * mult * (h / 2);
    const result = [mult, shiftY];
    fitCache.set(key, result);
    return result;
  }

  return function render(seconds = 0, overrides = {}) {
    const cfg = {
      width: 60,
      ramp: ' .:-=+*#%@',
      effect: 'spin3d',
      rotation: 'spinY',
      speed: 1,
      depth: 0.24,
      tilt: 0.16,
      light: [-0.35, -0.45, 0.82],
      invert: false,
      ...defaults,
      ...overrides,
    };

    const w = Math.max(2, Math.floor(cfg.width));
    const h = Math.max(2, Math.floor(cfg.height ?? w * 0.5 * Math.max(1, mask.height / mask.width)));
    const ramp = Array.from(cfg.ramp);

    if (!EFFECTS_3D.includes(cfg.effect)) throw new Error(`Unknown 3D effect: ${cfg.effect}`);
    if (!ROTATIONS_3D.includes(cfg.rotation)) throw new Error(`Unknown 3D rotation: ${cfg.rotation}`);

    const t = seconds * cfg.speed;
    const brightness = new Float32Array(w * h);
    const zBuffer = new Float32Array(w * h).fill(-Infinity);

    if (cfg.effect === 'spin3d') {
      if (cachedDepth !== cfg.depth) {
        model = buildExtrudedModel(mask, cfg.depth);
        cachedDepth = cfg.depth;
      }
      const { m, dy = 0, sy = 1, fit: baseFit = 0.77 } = computePose(cfg.rotation, t, cfg.tilt);
      const [mult, vOff] = measureFit(w, h, cfg.rotation, cfg.tilt, baseFit);
      const fit = baseFit * mult;

      const lightLen = Math.hypot(cfg.light[0], cfg.light[1], cfg.light[2]) || 1;
      const lx = cfg.light[0] / lightLen;
      const ly = cfg.light[1] / lightLen;
      const lz = cfg.light[2] / lightLen;
      // Rotate light vector into model space once per frame
      const l0 = m[0] * lx + m[3] * ly + m[6] * lz;
      const l1 = m[1] * lx + m[4] * ly + m[7] * lz;
      const l2 = m[2] * lx + m[5] * ly + m[8] * lz;

      for (let p = 0; p < model.length; p++) {
        const [x, y, z, nx, ny, nz, lum] = model[p];
        if (m[6] * nx + m[7] * ny + m[8] * nz < -0.08) continue;
        const rz = m[6] * x + m[7] * y + m[8] * z;
        const scale = fit / (1 - rz * 0.18);
        const cx = Math.floor(w / 2 + (m[0] * x + m[1] * y + m[2] * z) * (w * 0.5) * scale);
        const cy = Math.floor(h / 2 + ((m[3] * x + m[4] * y + m[5] * z) * sy + dy) * (w * 0.25) * scale + vOff);
        if (cx < 0 || cx >= w || cy < 0 || cy >= h) continue;
        const idx = cy * w + cx;
        if (rz > zBuffer[idx]) {
          zBuffer[idx] = rz;
          const ndotl = Math.max(0, l0 * nx + l1 * ny + l2 * nz);
          brightness[idx] = clamp((0.28 + 0.72 * ndotl) * Math.sqrt(lum));
        }
      }
    } else {
      const scale = cfg.effect === 'breathe' ? 0.88 + 0.07 * Math.sin(t * 2) : 0.92;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const waveY = cfg.effect === 'wave' ? Math.sin(x * 0.18 - t * 3) * 1.8 : 0;
          const mx = Math.floor(((x - w / 2) / scale / w) * mask.width + mask.width / 2);
          const my = Math.floor(((y - h / 2 + waveY) / scale / (w * 0.5)) * mask.width + mask.height / 2);
          if (mx < 0 || mx >= mask.width || my < 0 || my >= mask.height) continue;
          let v = mask.data[my * mask.width + mx];
          if (cfg.effect === 'scan') {
            v *= 0.55 + 0.45 * Math.exp(-Math.pow((y - ((t * 12) % (h + 12) - 6)) / 3, 2));
          } else if (cfg.effect === 'breathe') {
            v *= 0.8 + 0.2 * Math.sin(t * 2);
          } else if (cfg.effect === 'glitch' && v > 0 && t % 4 < 1.3) {
            v = clamp(v + Math.sin(x * 127 + y * 311 + Math.floor(t * 20)) * Math.max(0, 1 - (t % 4) / 1.3));
          }
          brightness[y * w + x] = v;
        }
      }
    }

    if (cfg.invert) {
      for (let i = 0; i < brightness.length; i++) brightness[i] = 1 - brightness[i];
    }

    const chars = Array.from(brightness, (v) => ramp[Math.round(clamp(v) * (ramp.length - 1))]);
    return { width: w, height: h, brightness, chars };
  };
}

/**
 * Deterministic intro transition over a rendered 3D frame.
 */
export function applyIntroTransition(frame, name, progress, seed = 1) {
  if (!INTROS_3D.includes(name)) throw new Error(`Unknown intro: ${name}`);
  const p = clamp(progress);
  if (p >= 1) return frame;

  const { width: w, height: h } = frame;
  const chars = new Array(w * h).fill(' ');
  const brightness = new Float32Array(w * h);
  const landed = new Uint8Array(w * h);

  const active = [];
  let loIdx = -1;
  let hiIdx = -1;
  for (let i = 0; i < frame.chars.length; i++) {
    if (frame.chars[i] === ' ') continue;
    active.push(i);
    if (loIdx < 0 || frame.brightness[i] < frame.brightness[loIdx]) loIdx = i;
    if (hiIdx < 0 || frame.brightness[i] > frame.brightness[hiIdx]) hiIdx = i;
  }
  if (active.length === 0) return frame;

  const put = (x, y, srcIdx, ch = frame.chars[srcIdx], br = frame.brightness[srcIdx]) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= w || iy >= h) return;
    const dst = iy * w + ix;
    const fixed = ix === srcIdx % w && iy === Math.floor(srcIdx / w) && ch === frame.chars[srcIdx];
    if (landed[dst] && !fixed) return;
    landed[dst] = fixed ? 1 : 0;
    chars[dst] = ch;
    brightness[dst] = br;
  };

  const localProg = (delay, span) => clamp((p - delay * span) / (1 - span));
  const radius = Math.hypot(w / 2, h);

  const indices = name === 'sweep' ? Array.from({ length: w * h }, (_, k) => k) : active;
  for (const i of indices) {
    const x = i % w;
    const y = Math.floor(i / w);
    const r1 = hash2D(i, 1, seed);
    const r2 = hash2D(i, 2, seed);
    const r3 = hash2D(i, 3, seed);

    if (name === 'assemble') {
      const a = Math.atan2((y + 0.5 - h / 2) * 2, x + 0.5 - w / 2) + (r2 - 0.5) * 2.6;
      const d = radius * (1.08 + r3 * 0.5);
      const sx = w / 2 + Math.cos(a) * d;
      const sy = h / 2 + (Math.sin(a) * d) / 2;
      const q = EASINGS.easeOut(localProg(r1, 0.45));
      put(sx + (x - sx) * q, sy + (y - sy) * q, i);
    } else if (name === 'rain') {
      const colDelay = hash2D(x, 19, seed);
      const q = localProg(colDelay * 0.75 + (1 - y / h) * 0.25, 0.6);
      const sy = -1 - r2 * h * 0.4;
      put(x, sy + (y - sy) * q * q, i);
    } else if (name === 'scatter') {
      const sx = r2 * (w - 1);
      const sy = r3 * (h - 1);
      const q = EASINGS.easeInOut(localProg(r1, 0.35));
      put(sx + (x - sx) * q, sy + (y - sy) * q, i);
    } else if (name === 'decode') {
      const appear = r1 * 0.35;
      const solve = 0.45 + r2 * 0.45;
      if (p > appear) {
        const ch = p < solve
          ? DECODE_GLYPHS[Math.floor(hash3D(x, y, Math.floor(p * 30), seed) * DECODE_GLYPHS.length)]
          : frame.chars[i];
        put(x, y, i, ch);
      }
    } else if (name === 'sweep') {
      const pos = x + y * 0.6;
      const edge = p * (w + h * 0.6 + 3);
      if (pos < edge - 3) {
        put(x, y, i);
      } else if (pos < edge) {
        const empty = frame.chars[i] === ' ';
        put(x, y, i, empty ? frame.chars[loIdx] : frame.chars[hiIdx], empty ? frame.brightness[loIdx] : 1);
      }
    } else {
      const t = r1 * 0.85;
      if (p > t) {
        const flash = p < t + 0.12;
        put(x, y, i, flash ? frame.chars[loIdx] : frame.chars[i], flash ? frame.brightness[loIdx] : frame.brightness[i]);
      }
    }
  }

  return { width: w, height: h, brightness, chars };
}
