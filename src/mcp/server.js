#!/usr/bin/env node
/**
 * Code Mode MCP server for ascii-forge (Cloudflare pattern: only 2 tools!).
 *
 * Exposes:
 *   1. search({ query })   — discover templates, layer types, shaders, palettes, and SDK methods
 *   2. execute({ code })   — run deterministic JS against the `forge` API in a fresh vm context
 *
 * Token footprint: ~250 tokens instead of shipping every operation schema upfront.
 */

import { createInterface } from 'node:readline';
import { runInNewContext } from 'node:vm';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { listTemplates, getTemplate } from '../engine/templates.js';
import { validateScene, hashBuffer, LAYER_TYPES } from '../core/schema.js';
import { PALETTES } from '../core/color.js';
import { renderFrame } from '../engine/render.js';
import { exportStandalonePlayer } from '../exporters/ansi.js';
import { exportHtmlPlayer } from '../exporters/html.js';
import { exportContactSheetPng, exportFramePng, exportSvgFrame, exportVideo } from '../exporters/video.js';

const CATALOG = [
  { name: 'forge.templates()', desc: 'List built-in scene templates' },
  { name: 'forge.template(id)', desc: 'Clone a template scene object (cyber-forge, matrix-3d, retro-crt, vapor-tunnel)' },
  { name: 'forge.palettes()', desc: 'List palette names: ' + Object.keys(PALETTES).join(', ') },
  { name: 'forge.layerTypes()', desc: 'List layer types: ' + LAYER_TYPES.join(', ') },
  { name: 'forge.shaders()', desc: 'List shader presets: plasma, waves, rain, tunnel, starfield, metaballs, fire, grid3d' },
  { name: 'forge.monster3d', desc: 'source: text|shape|logo|png; rotations: spinY|spinX|roll|tumble|wobble|flip|orbit|bounce; intros: assemble|rain|scatter|decode|sweep|dissolve; effects: spin3d|wave|glitch|scan|breathe|static' },
  { name: 'forge.text', desc: 'block: true|false; effects: static|typewriter|decode|glitch|wave|fade|slide; gradient: true|false' },
  { name: 'forge.box', desc: 'styles: single|double|rounded|heavy|ascii|cyber; title, fill, color, titleColor' },
  { name: 'forge.particles', desc: 'styles: sparks|embers|snow|bits|confetti; count, speed, opacity' },
  { name: 'forge.post', desc: 'scanlines (0..0.75), vignette (0..0.95), glitch (0..1)' },
  { name: 'forge.transition', desc: 'styles: wipe|iris|blinds|dissolve|glitch-cut; mode: in|out; direction: left|right|up|down; ease, edgeColor' },
  { name: 'forge.image', desc: 'PNG (zero-dep) or GIF/MP4 (via ffmpeg) -> ASCII layer; path, width, height, colorMode: palette|truecolor|mono, ramp, invert' },
  { name: 'forge.audio', desc: 'Optional scene.audio = { path, volume=1, fadeOut=0 } muxed into mp4/webm via ffmpeg' },
  { name: 'forge.load(path)', desc: 'Read a scene JSON file' },
  { name: 'forge.save(path, scene)', desc: 'Validate & write a scene JSON file' },
  { name: 'forge.validate(scene)', desc: 'Validate scene schema and return { ok, errors, scene }' },
  { name: 'forge.preview(scene, frame=0)', desc: 'Render frame -> { frame, hash, text }' },
  { name: 'forge.sheet(scene, outPath, { frames=6, cols=3 })', desc: 'Render storyboard contact-sheet PNG' },
  { name: 'forge.export(scene, outPath, format, frame=0)', desc: 'Export plain|ansi|svg|png|html|player|gif|mp4|webm' },
];

const CODE_MODE_TOOLS = [
  {
    name: 'search',
    description: 'Search ascii-forge capabilities, layer specs, shaders, palettes, templates, and SDK methods.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keyword to filter (empty string returns full compact catalog)' },
      },
    },
  },
  {
    name: 'execute',
    description: 'Execute JavaScript against the `forge` SDK in an isolated vm context to compose, inspect, preview, and export ASCII scenes in a single call.',
    inputSchema: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'JS snippet returning a value (sync). `forge` is pre-injected.' },
      },
      required: ['code'],
    },
  },
];

function createForgeSdk() {
  return {
    templates: () => listTemplates(),
    template: (id) => {
      const t = getTemplate(id);
      if (!t) throw new Error(`Unknown template: ${id}`);
      return t;
    },
    palettes: () => Object.keys(PALETTES),
    layerTypes: () => [...LAYER_TYPES],
    shaders: () => ['plasma', 'waves', 'rain', 'tunnel', 'starfield', 'metaballs', 'fire', 'grid3d'],
    load: (p) => JSON.parse(readFileSync(p, 'utf8')),
    save: (p, scene) => {
      const check = validateScene(scene);
      if (!check.ok) throw new Error(check.errors.join('; '));
      mkdirSync(dirname(p), { recursive: true });
      writeFileSync(p, JSON.stringify(scene, null, 2) + '\n', 'utf8');
      return { ok: true, path: p, totalFrames: check.scene.totalFrames, layers: check.scene.layers.length };
    },
    validate: (scene) => {
      const check = validateScene(scene);
      return { ok: check.ok, errors: check.errors, totalFrames: check.scene?.totalFrames, layers: check.scene?.layers?.length };
    },
    preview: (scene, frame = 0) => {
      const buf = renderFrame(scene, frame);
      return { frame, hash: hashBuffer(buf), text: buf.toPlainText() };
    },
    sheet: (scene, outPath, opts = {}) => {
      return { ok: true, outPath: exportContactSheetPng(scene, outPath, opts) };
    },
    export: (scene, outPath, format, frame = 0) => {
      mkdirSync(dirname(outPath), { recursive: true });
      if (format === 'plain') {
        writeFileSync(outPath, renderFrame(scene, frame).toPlainText() + '\n', 'utf8');
        return { ok: true, format, outPath };
      }
      if (format === 'ansi') {
        writeFileSync(outPath, renderFrame(scene, frame).toAnsi() + '\n', 'utf8');
        return { ok: true, format, outPath };
      }
      if (format === 'svg') {
        return { ok: true, format, outPath: exportSvgFrame(scene, frame, outPath) };
      }
      if (format === 'png') {
        return { ok: true, format, outPath: exportFramePng(scene, frame, outPath) };
      }
      if (format === 'html') {
        writeFileSync(outPath, exportHtmlPlayer(scene), 'utf8');
        return { ok: true, format, outPath };
      }
      if (format === 'player') {
        writeFileSync(outPath, exportStandalonePlayer(scene), { encoding: 'utf8', mode: 0o755 });
        return { ok: true, format, outPath };
      }
      return { ok: true, ...exportVideo(scene, outPath, { format }) };
    },
  };
}

function handleSearch(query = '') {
  const q = String(query || '').toLowerCase().trim();
  const hits = q
    ? CATALOG.filter((item) => item.name.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q))
    : CATALOG;
  return {
    count: hits.length,
    items: hits,
    templates: listTemplates().map((t) => t.id),
  };
}

function handleExecute(code) {
  const forge = createForgeSdk();
  const sandbox = { forge, Math, JSON, Array, Object, Number, String, Boolean };
  const wrapped = `(function() {\n${code}\n})()`;
  const result = runInNewContext(wrapped, sandbox, { timeout: 120000 });
  return result === undefined ? { ok: true } : result;
}

function respond(id, result) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n');
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  if (!line.trim()) return;
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    return;
  }
  const { id, method, params } = req;

  if (method === 'initialize') {
    respond(id, {
      protocolVersion: '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'ascii-forge-codemode', version: '1.0.0' },
    });
    return;
  }
  if (method === 'notifications/initialized') return;
  if (method === 'tools/list') {
    respond(id, { tools: CODE_MODE_TOOLS });
    return;
  }
  if (method === 'tools/call') {
    try {
      const name = params?.name;
      const args = params?.arguments || {};
      const data =
        name === 'search'
          ? handleSearch(args.query)
          : name === 'execute'
            ? handleExecute(args.code)
            : (() => {
                throw new Error(`Unknown tool: ${name}. Available: search, execute`);
              })();
      respond(id, { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] });
    } catch (err) {
      respond(id, { isError: true, content: [{ type: 'text', text: String(err.message || err) }] });
    }
    return;
  }
  if (id !== undefined) {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } }) + '\n');
  }
});
