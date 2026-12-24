/**
 * Pure deterministic renderer: renderFrame(scene, frameIndex) -> CellBuffer.
 */

import { CellBuffer } from '../core/buffer.js';
import { normalizeScene } from '../core/schema.js';
import { resolveKeyframes } from '../core/easing.js';
import { renderLayer } from '../layers/index.js';

export function renderAtTime(sceneInput, timeSeconds) {
  const scene = normalizeScene(sceneInput);
  const { width, height } = scene.canvas;
  const buf = new CellBuffer(width, height, scene.palette.bg, scene.palette.fg);

  for (const rawLayer of scene.layers) {
    if (rawLayer.visible === false) continue;
    const start = rawLayer.start ?? 0;
    const end = rawLayer.end ?? scene.duration;
    if (timeSeconds < start || timeSeconds > end) continue;

    const layer = resolveKeyframes(rawLayer, timeSeconds);
    const localTime = Math.max(0, timeSeconds - start);
    renderLayer(buf, layer, {
      scene,
      time: timeSeconds,
      localTime,
      palette: scene.palette,
      seed: scene.seed,
    });
  }

  return buf;
}

export function renderFrame(sceneInput, frameIndex = 0) {
  const scene = normalizeScene(sceneInput);
  const idx = Math.max(0, Math.min(scene.totalFrames - 1, Math.round(frameIndex)));
  const time = idx / scene.fps;
  return renderAtTime(scene, time);
}

export function* iterateFrames(sceneInput) {
  const scene = normalizeScene(sceneInput);
  for (let i = 0; i < scene.totalFrames; i++) {
    yield {
      index: i,
      time: i / scene.fps,
      buffer: renderAtTime(scene, i / scene.fps),
    };
  }
}
