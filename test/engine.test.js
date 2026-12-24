import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getTemplate, listTemplates } from '../src/engine/templates.js';
import { validateScene, hashBuffer } from '../src/core/schema.js';
import { renderFrame } from '../src/engine/render.js';
import { bufferToSvg, renderContactSheetSvg } from '../src/exporters/svg.js';
import { exportHtmlPlayer } from '../src/exporters/html.js';
import { exportStandalonePlayer } from '../src/exporters/ansi.js';
import { svgToPngFile, exportVideo } from '../src/exporters/video.js';
import { startStudio } from '../src/studio/server.js';

test('all built-in templates validate cleanly', () => {
  const list = listTemplates();
  assert.ok(list.length >= 4);
  for (const item of list) {
    const scene = getTemplate(item.id);
    const res = validateScene(scene);
    assert.equal(res.ok, true, `${item.id} failed validation: ${res.errors.join(', ')}`);
  }
});

test('rendering is strictly deterministic for identical scene + seed', () => {
  const scene = getTemplate('cyber-forge');
  const h1 = hashBuffer(renderFrame(scene, 12));
  const h2 = hashBuffer(renderFrame(scene, 12));
  const h3 = hashBuffer(renderFrame(scene, 24));
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
});

test('changing seed changes procedural output', () => {
  const a = getTemplate('matrix-3d');
  const b = getTemplate('matrix-3d');
  b.seed = 99999;
  assert.notEqual(hashBuffer(renderFrame(a, 10)), hashBuffer(renderFrame(b, 10)));
});

test('schema catches unknown layer type and duplicate ids', () => {
  const bad = {
    layers: [
      { id: 'dup', type: 'text', text: 'a' },
      { id: 'dup', type: 'unknown_layer' },
    ],
  };
  const res = validateScene(bad);
  assert.equal(res.ok, false);
  assert.ok(res.errors.length >= 2);
});

test('exporters produce valid SVG, contact sheet, HTML, and standalone player', () => {
  const scene = getTemplate('retro-crt');
  const buf = renderFrame(scene, 15);
  const svg = bufferToSvg(buf);
  assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'));
  const sheet = renderContactSheetSvg(scene, { frames: 4, cols: 2 });
  assert.ok(sheet.includes('F000'));
  const html = exportHtmlPlayer(scene);
  assert.ok(html.includes('<!DOCTYPE html>') && html.includes('RETRO CRT'));
  const player = exportStandalonePlayer(scene);
  assert.ok(player.startsWith('#!/usr/bin/env node'));
});

test('MCP Code Mode server exposes only search + execute and runs forge SDK', () => {
  const input = [
    JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
    JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
    JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'search', arguments: { query: 'shader' } } }),
    JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'execute', arguments: { code: 'const s = forge.template("cyber-forge"); return { title: s.title, hash: forge.preview(s, 12).hash };' } } }),
  ].join('\n') + '\n';
  const out = execFileSync('node', ['src/mcp/server.js'], { input, encoding: 'utf8' });
  const lines = out.trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines.length, 4);
  assert.equal(lines[0].result.serverInfo.name, 'ascii-forge-codemode');
  assert.deepEqual(lines[1].result.tools.map((t) => t.name), ['search', 'execute']);
  assert.ok(lines[2].result.content[0].text.includes('plasma'));
  assert.ok(lines[3].result.content[0].text.includes('ASCII FORGE'));
});

test('transition layer covers at start and reveals at end', () => {
  const scene = {
    canvas: { width: 40, height: 12 },
    fps: 10,
    duration: 1.0,
    seed: 1,
    palette: 'cyber',
    layers: [
      { id: 'bg', type: 'text', text: 'VISIBLE_CONTENT', align: 'center', y: 5 },
      { id: 'tr', type: 'transition', style: 'iris', mode: 'in', start: 0, end: 1.0 },
    ],
  };
  assert.equal(renderFrame(scene, 0).toPlainText().includes('VISIBLE_CONTENT'), false);
  assert.equal(renderFrame(scene, 9).toPlainText().includes('VISIBLE_CONTENT'), true);
});

test('image layer converts PNG to ASCII and exportVideo muxes audio stream', () => {
  const dir = mkdtempSync(join(tmpdir(), 'af-test-'));
  try {
    const pngPath = join(dir, 'box.png');
    const wavPath = join(dir, 'tone.wav');
    const mp4Path = join(dir, 'out.mp4');
    svgToPngFile('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="black"/><circle cx="20" cy="20" r="14" fill="white"/></svg>', pngPath);
    execFileSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.5', wavPath], { stdio: 'pipe' });

    const scene = {
      canvas: { width: 32, height: 12 },
      fps: 8,
      duration: 0.5,
      seed: 1,
      palette: 'amber',
      layers: [{ id: 'img', type: 'image', path: pngPath, width: 20, height: 10, colorMode: 'palette' }],
    };
    const txt = renderFrame(scene, 0).toPlainText();
    assert.ok(txt.includes('@') || txt.includes('#') || txt.includes('*'));

    const info = exportVideo(scene, mp4Path, { format: 'mp4', audio: wavPath });
    assert.equal(info.audio, true);
    const streams = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', mp4Path], { encoding: 'utf8' });
    assert.ok(streams.includes('video') && streams.includes('audio'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('local Web Studio HTTP API serves UI, meta, scene, and rendered frame', async () => {
  const { server, url } = await startStudio({ template: 'cyber-forge', port: 0 });
  try {
    const html = await (await fetch(`${url}/`)).text();
    assert.ok(html.includes('ascii-forge'));
    const meta = await (await fetch(`${url}/api/meta`)).json();
    assert.ok(meta.layerTypes.includes('transition') && meta.layerTypes.includes('image'));
    const frame = await (await fetch(`${url}/api/frame`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ frame: 5 }),
    })).json();
    assert.equal(frame.ok, true);
    assert.equal(typeof frame.hash, 'string');
    assert.ok(frame.html.length > 0);
  } finally {
    server.close();
  }
});
