#!/usr/bin/env node
/**
 * ascii-forge CLI — deterministic ASCII art & ASCII motion video engine.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { listTemplates, getTemplate } from './engine/templates.js';
import { validateScene, hashBuffer } from './core/schema.js';
import { PALETTES } from './core/color.js';
import { renderFrame } from './engine/render.js';
import { exportStandalonePlayer } from './exporters/ansi.js';
import { exportHtmlPlayer } from './exporters/html.js';
import { exportContactSheetPng, exportFramePng, exportSvgFrame, exportVideo } from './exporters/video.js';

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        args[key] = next;
        i++;
      } else {
        args[key] = true;
      }
    } else {
      args._.push(a);
    }
  }
  return args;
}

function loadSceneOrTemplate(pathOrName) {
  const tmpl = getTemplate(pathOrName);
  if (tmpl) return tmpl;
  return JSON.parse(readFileSync(pathOrName, 'utf8'));
}

function ensureDir(p) {
  mkdirSync(dirname(p), { recursive: true });
}

function printHelp() {
  console.log(`ascii-forge v1.0.0 — deterministic ASCII art & motion video engine

Commands:
  templates                               List built-in scene templates & palettes
  init <template> <out.json>              Write a template scene JSON to edit
  inspect <scene.json|template>           Validate scene & print metadata + hash
  preview <scene.json|template> [--frame N] [--plain]
                                          Print a single rendered frame to terminal
  sheet <scene.json|template> <out.png> [--frames 6] [--cols 3]
                                          Render multi-frame storyboard contact sheet PNG
  export <scene.json|template> <out> [--format fmt] [--frame N] [--audio track.mp3]
                                          Formats: plain, ansi, svg, png, html, player, gif, mp4, webm
  studio [scene.json|template] [--port N] Open minimal local Web Studio (live preview + timeline)
  play <scene.json|template> [--once]     Play animation live in your terminal
  demo [outDir]                           Render flagship demo pack (MP4, GIF, HTML, sheet, player)
  mcp                                     Start stdio MCP server for AI agents
`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0];

  if (!cmd || cmd === 'help' || args.help) {
    printHelp();
    return;
  }

  if (cmd === 'templates') {
    console.log('Templates:');
    for (const t of listTemplates()) {
      console.log(`  - ${t.id.padEnd(14)} ${t.canvas.width}x${t.canvas.height} @ ${t.fps}fps (${t.duration}s) [${t.palette}] — ${t.title}`);
    }
    console.log('\nPalettes:', Object.keys(PALETTES).join(', '));
    return;
  }

  if (cmd === 'init') {
    const tmplName = args._[1] || 'cyber-forge';
    const outPath = args._[2] || `${tmplName}.json`;
    const scene = getTemplate(tmplName);
    if (!scene) throw new Error(`Unknown template: ${tmplName}`);
    ensureDir(outPath);
    writeFileSync(outPath, JSON.stringify(scene, null, 2) + '\n', 'utf8');
    console.log(`Created scene: ${resolve(outPath)}`);
    return;
  }

  if (cmd === 'inspect') {
    const scene = loadSceneOrTemplate(args._[1]);
    const check = validateScene(scene);
    const hash0 = check.ok ? hashBuffer(renderFrame(check.scene, 0)) : null;
    console.log(JSON.stringify({ ok: check.ok, errors: check.errors, title: check.scene.title, canvas: check.scene.canvas, fps: check.scene.fps, duration: check.scene.duration, totalFrames: check.scene.totalFrames, seed: check.scene.seed, palette: check.scene.palette.name, frame0Hash: hash0, layers: check.scene.layers.map((l) => `${l.id}:${l.type}`) }, null, 2));
    return;
  }

  if (cmd === 'preview') {
    const scene = loadSceneOrTemplate(args._[1]);
    const frameIdx = Number(args.frame ?? 0);
    const buf = renderFrame(scene, frameIdx);
    console.log(args.plain ? buf.toPlainText() : buf.toAnsi());
    return;
  }

  if (cmd === 'sheet') {
    const scene = loadSceneOrTemplate(args._[1]);
    const outPath = args._[2] || 'contact-sheet.png';
    exportContactSheetPng(scene, outPath, {
      frames: Number(args.frames ?? 6),
      cols: Number(args.cols ?? 3),
    });
    console.log(`Saved contact sheet: ${resolve(outPath)}`);
    return;
  }

  if (cmd === 'export') {
    const scene = loadSceneOrTemplate(args._[1]);
    const outPath = args._[2];
    if (!outPath) throw new Error('Missing output path');
    const ext = outPath.split('.').pop().toLowerCase();
    const fmt = args.format || (ext === 'txt' ? 'plain' : ext === 'ans' ? 'ansi' : ext === 'mjs' ? 'player' : ext);
    ensureDir(outPath);

    if (fmt === 'plain') {
      writeFileSync(outPath, renderFrame(scene, Number(args.frame ?? 0)).toPlainText() + '\n', 'utf8');
    } else if (fmt === 'ansi') {
      writeFileSync(outPath, renderFrame(scene, Number(args.frame ?? 0)).toAnsi() + '\n', 'utf8');
    } else if (fmt === 'svg') {
      exportSvgFrame(scene, Number(args.frame ?? 0), outPath);
    } else if (fmt === 'png') {
      exportFramePng(scene, Number(args.frame ?? 0), outPath);
    } else if (fmt === 'html') {
      writeFileSync(outPath, exportHtmlPlayer(scene), 'utf8');
    } else if (fmt === 'player') {
      writeFileSync(outPath, exportStandalonePlayer(scene), { encoding: 'utf8', mode: 0o755 });
    } else {
      const info = exportVideo(scene, outPath, { format: fmt, audio: args.audio || null });
      console.log(`Exported ${info.format.toUpperCase()} (${info.frames} frames @ ${info.fps}fps${info.audio ? ' + audio' : ''}): ${resolve(outPath)}`);
      return;
    }
    console.log(`Exported ${fmt.toUpperCase()}: ${resolve(outPath)}`);
    return;
  }

  if (cmd === 'play') {
    const scene = loadSceneOrTemplate(args._[1] || 'cyber-forge');
    const { scene: norm } = validateScene(scene);
    const delay = Math.round(1000 / norm.fps);
    let i = 0;
    process.stdout.write('\x1b[?25l\x1b[2J');
    const stop = () => { process.stdout.write('\x1b[0m\x1b[?25h\n'); process.exit(0); };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
    const timer = setInterval(() => {
      process.stdout.write('\x1b[H' + renderFrame(norm, i).toAnsi());
      i++;
      if (i >= norm.totalFrames) {
        if (args.once) { clearInterval(timer); stop(); }
        i = 0;
      }
    }, delay);
    return;
  }

  if (cmd === 'demo') {
    const outDir = resolve(args._[1] || 'dist-demo');
    mkdirSync(outDir, { recursive: true });
    const scene = getTemplate('cyber-forge');
    writeFileSync(`${outDir}/cyber-forge.json`, JSON.stringify(scene, null, 2) + '\n', 'utf8');
    exportContactSheetPng(scene, `${outDir}/cyber-forge-sheet.png`, { frames: 6, cols: 3 });
    exportFramePng(scene, 24, `${outDir}/cyber-forge-hero.png`);
    writeFileSync(`${outDir}/cyber-forge.html`, exportHtmlPlayer(scene), 'utf8');
    writeFileSync(`${outDir}/cyber-forge-player.mjs`, exportStandalonePlayer(scene), { encoding: 'utf8', mode: 0o755 });
    exportVideo(scene, `${outDir}/cyber-forge.mp4`, { format: 'mp4' });
    exportVideo(scene, `${outDir}/cyber-forge.gif`, { format: 'gif' });
    console.log(`Demo bundle ready in ${outDir}`);
    return;
  }

  if (cmd === 'studio') {
    const { startStudio } = await import('./studio/server.js');
    const target = args._[1] || 'cyber-forge';
    const isTemplate = Boolean(getTemplate(target));
    const { url } = await startStudio({
      scenePath: isTemplate ? null : target,
      template: isTemplate ? target : 'cyber-forge',
      port: Number(args.port ?? 4321),
    });
    console.log(`ascii-forge studio running at ${url}`);
    return;
  }

  if (cmd === 'mcp') {
    await import('./mcp/server.js');
    return;
  }

  throw new Error(`Unknown command: ${cmd}. Run with --help for usage.`);
}

main().catch((err) => {
  console.error('Error:', err.message || err);
  process.exit(1);
});
