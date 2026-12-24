/**
 * Raster & video exporter using local rsvg-convert + ffmpeg.
 * Produces crisp PNG, multi-frame contact_sheet PNG, MP4, WebM, and palette-optimized GIF.
 */

import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { normalizeScene } from '../core/schema.js';
import { iterateFrames, renderFrame } from '../engine/render.js';
import { bufferToSvg, renderContactSheetSvg } from './svg.js';

function ensureDir(filePath) {
  mkdirSync(dirname(filePath), { recursive: true });
}

export function svgToPngFile(svgString, outPath, opts = {}) {
  ensureDir(outPath);
  const args = ['-o', outPath];
  if (opts.width) args.push('-w', String(opts.width));
  if (opts.height) args.push('-h', String(opts.height));
  execFileSync('rsvg-convert', args, { input: svgString, maxBuffer: 50 * 1024 * 1024 });
  return outPath;
}

export function exportFramePng(sceneInput, frameIndex, outPath, opts = {}) {
  const buf = renderFrame(sceneInput, frameIndex);
  const svg = bufferToSvg(buf, opts);
  return svgToPngFile(svg, outPath, opts);
}

export function exportContactSheetPng(sceneInput, outPath, opts = {}) {
  const svg = renderContactSheetSvg(sceneInput, opts);
  return svgToPngFile(svg, outPath);
}

export function exportVideo(sceneInput, outPath, opts = {}) {
  const scene = normalizeScene(sceneInput);
  const format = opts.format || (outPath.endsWith('.gif') ? 'gif' : outPath.endsWith('.webm') ? 'webm' : 'mp4');
  ensureDir(outPath);

  const tmp = mkdtempSync(join(tmpdir(), 'ascii-forge-'));
  try {
    let count = 0;
    for (const { index, buffer } of iterateFrames(scene)) {
      const svg = bufferToSvg(buffer, {
        cellW: opts.cellW ?? 10,
        cellH: opts.cellH ?? 20,
        fontSize: opts.fontSize,
        glow: opts.glow !== false,
        scanlines: opts.scanlines !== false,
        borderRadius: 0,
      });
      const pngPath = join(tmp, `frame_${String(index).padStart(4, '0')}.png`);
      execFileSync('rsvg-convert', ['-o', pngPath], { input: svg, maxBuffer: 50 * 1024 * 1024 });
      count++;
    }

    const inputPattern = join(tmp, 'frame_%04d.png');

    if (format === 'gif') {
      const palettePath = join(tmp, 'palette.png');
      execFileSync('ffmpeg', [
        '-y',
        '-framerate', String(scene.fps),
        '-i', inputPattern,
        '-vf', 'palettegen=stats_mode=diff:max_colors=128',
        palettePath,
      ], { stdio: 'pipe' });

      execFileSync('ffmpeg', [
        '-y',
        '-framerate', String(scene.fps),
        '-i', inputPattern,
        '-i', palettePath,
        '-lavfi', 'paletteuse=dither=bayer:bayer_scale=3',
        '-loop', '0',
        outPath,
      ], { stdio: 'pipe' });
    } else if (format === 'webm') {
      execFileSync('ffmpeg', [
        '-y',
        '-framerate', String(scene.fps),
        '-i', inputPattern,
        '-c:v', 'libvpx-vp9',
        '-pix_fmt', 'yuv420p',
        '-b:v', '0',
        '-crf', '26',
        outPath,
      ], { stdio: 'pipe' });
    } else {
      execFileSync('ffmpeg', [
        '-y',
        '-framerate', String(scene.fps),
        '-i', inputPattern,
        '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2',
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-crf', '18',
        '-preset', 'fast',
        '-movflags', '+faststart',
        outPath,
      ], { stdio: 'pipe' });
    }

    return { outPath, format, frames: count, fps: scene.fps, duration: scene.duration };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

export function exportSvgFrame(sceneInput, frameIndex, outPath, opts = {}) {
  ensureDir(outPath);
  const buf = renderFrame(sceneInput, frameIndex);
  const svg = bufferToSvg(buf, opts);
  writeFileSync(outPath, svg, 'utf8');
  return outPath;
}
