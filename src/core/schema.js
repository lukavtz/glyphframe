/**
 * Scene schema validator, normalizer, and deterministic hash helper.
 */

import { createHash } from 'node:crypto';
import { getPalette } from './color.js';

export const SCENE_VERSION = 1;

export const LAYER_TYPES = ['shader', 'monster3d', 'text', 'box', 'particles', 'post', 'transition', 'image'];

export function normalizeScene(input = {}) {
  const canvas = input.canvas || {};
  const width = Math.max(16, Math.min(240, Math.round(canvas.width ?? 88)));
  const height = Math.max(8, Math.min(120, Math.round(canvas.height ?? 30)));
  const cellAspect = canvas.cellAspect ?? 0.5;
  const fps = Math.max(1, Math.min(60, Math.round(input.fps ?? 15)));
  const duration = Math.max(0.2, Math.min(60, Number(input.duration ?? 4)));
  const seed = Number.isInteger(input.seed) ? input.seed : 1337;
  const palette = getPalette(input.palette || 'cyber');
  const title = String(input.title || 'Untitled ASCII Scene');
  const totalFrames = Math.max(1, Math.round(duration * fps));

  const layers = Array.isArray(input.layers)
    ? input.layers.map((layer, index) => ({
        id: String(layer.id || `layer-${index + 1}`),
        type: String(layer.type || 'text'),
        visible: layer.visible !== false,
        start: layer.start ?? 0,
        end: layer.end ?? duration,
        opacity: layer.opacity ?? 1,
        ...layer,
      }))
    : [];

  return {
    version: SCENE_VERSION,
    title,
    canvas: { width, height, cellAspect },
    fps,
    duration,
    totalFrames,
    seed,
    palette,
    audio: input.audio && typeof input.audio === 'object' ? input.audio : null,
    layers,
  };
}

export function validateScene(input) {
  const errors = [];
  if (!input || typeof input !== 'object') {
    return { ok: false, errors: ['Scene must be an object'] };
  }
  const scene = normalizeScene(input);
  const ids = new Set();
  for (const layer of scene.layers) {
    if (!LAYER_TYPES.includes(layer.type)) {
      errors.push(`Layer "${layer.id}" has unknown type "${layer.type}" (allowed: ${LAYER_TYPES.join(', ')})`);
    }
    if (ids.has(layer.id)) {
      errors.push(`Duplicate layer id "${layer.id}"`);
    }
    ids.add(layer.id);
    if (layer.start >= layer.end) {
      errors.push(`Layer "${layer.id}" has start (${layer.start}) >= end (${layer.end})`);
    }
  }
  return { ok: errors.length === 0, errors, scene };
}

export function hashBuffer(buffer) {
  const h = createHash('sha256');
  h.update(buffer.toAnsi());
  return h.digest('hex').slice(0, 16);
}
