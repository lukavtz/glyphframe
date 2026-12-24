/**
 * Zero-dependency minimal local Web Studio HTTP server for ascii-forge.
 * Serves the studio UI + JSON API over localhost.
 */

import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getTemplate, listTemplates } from '../engine/templates.js';
import { validateScene, hashBuffer, LAYER_TYPES } from '../core/schema.js';
import { PALETTES } from '../core/color.js';
import { renderFrame } from '../engine/render.js';
import { exportHtmlPlayer } from '../exporters/html.js';
import { exportStandalonePlayer } from '../exporters/ansi.js';
import { exportContactSheetPng, exportFramePng, exportSvgFrame, exportVideo } from '../exporters/video.js';

const STUDIO_DIR = dirname(fileURLToPath(import.meta.url));
const INDEX_HTML = readFileSync(join(STUDIO_DIR, 'index.html'), 'utf8');

function bufferToHtmlRows(buf) {
  const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const rows = [];
  for (let y = 0; y < buf.height; y++) {
    let line = '';
    let x = 0;
    while (x < buf.width) {
      const i = y * buf.width + x;
      const fg = buf.fg[i];
      const bold = buf.bold[i] === 1;
      let run = buf.chars[i] || ' ';
      x++;
      while (x < buf.width) {
        const j = y * buf.width + x;
        if (buf.fg[j] !== fg || (buf.bold[j] === 1) !== bold) break;
        run += buf.chars[j] || ' ';
        x++;
      }
      if (/^ +$/.test(run)) line += run;
      else line += `<span style="color:${fg}${bold ? ';font-weight:700' : ''}">${esc(run)}</span>`;
    }
    rows.push(line);
  }
  return rows.join('\n');
}

function readJsonBody(req) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        resolveBody(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

export function startStudio({ scenePath = null, template = 'cyber-forge', port = 4321, outDir = 'studio-out' } = {}) {
  const resolvedOut = resolve(outDir);
  let activePath = scenePath ? resolve(scenePath) : null;
  let currentScene = activePath && existsSync(activePath)
    ? JSON.parse(readFileSync(activePath, 'utf8'))
    : getTemplate(template) || getTemplate('cyber-forge');

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);

      if (req.method === 'GET' && url.pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(INDEX_HTML);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/meta') {
        return sendJson(res, 200, {
          templates: listTemplates(),
          palettes: Object.keys(PALETTES),
          layerTypes: LAYER_TYPES,
          scenePath: activePath,
          outDir: resolvedOut,
        });
      }

      if (req.method === 'GET' && url.pathname === '/api/scene') {
        const check = validateScene(currentScene);
        return sendJson(res, 200, {
          ok: check.ok,
          errors: check.errors,
          scene: currentScene,
          normalized: check.scene,
        });
      }

      if (req.method === 'POST' && url.pathname === '/api/scene') {
        const body = await readJsonBody(req);
        const next = body.template ? getTemplate(body.template) : body.scene;
        const check = validateScene(next);
        if (!check.ok) return sendJson(res, 400, { ok: false, errors: check.errors });
        currentScene = next;
        return sendJson(res, 200, { ok: true, scene: currentScene, normalized: check.scene });
      }

      if (req.method === 'POST' && url.pathname === '/api/frame') {
        const body = await readJsonBody(req);
        const scene = body.scene || currentScene;
        const check = validateScene(scene);
        if (!check.ok) return sendJson(res, 400, { ok: false, errors: check.errors });
        const frameIdx = Math.max(0, Math.min(check.scene.totalFrames - 1, Number(body.frame ?? 0)));
        const buf = renderFrame(check.scene, frameIdx);
        return sendJson(res, 200, {
          ok: true,
          frame: frameIdx,
          totalFrames: check.scene.totalFrames,
          fps: check.scene.fps,
          duration: check.scene.duration,
          bg: check.scene.palette.bg,
          accent: check.scene.palette.accent,
          hash: hashBuffer(buf),
          html: bufferToHtmlRows(buf),
        });
      }

      if (req.method === 'POST' && url.pathname === '/api/save') {
        const body = await readJsonBody(req);
        if (body.scene) currentScene = body.scene;
        const check = validateScene(currentScene);
        if (!check.ok) return sendJson(res, 400, { ok: false, errors: check.errors });
        const target = body.path ? resolve(body.path) : activePath || join(resolvedOut, 'scene.json');
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, JSON.stringify(currentScene, null, 2) + '\n', 'utf8');
        activePath = target;
        return sendJson(res, 200, { ok: true, path: target });
      }

      if (req.method === 'POST' && url.pathname === '/api/export') {
        const body = await readJsonBody(req);
        const fmt = body.format || 'png';
        const frameIdx = Number(body.frame ?? 0);
        if (body.scene) currentScene = body.scene;
        const check = validateScene(currentScene);
        if (!check.ok) return sendJson(res, 400, { ok: false, errors: check.errors });
        mkdirSync(resolvedOut, { recursive: true });
        const slug = (check.scene.title || 'scene').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'scene';
        const ext = fmt === 'player' ? 'mjs' : fmt === 'sheet' ? 'png' : fmt;
        const fileName = fmt === 'sheet' ? `${slug}-sheet.png` : `${slug}.${ext}`;
        const outPath = join(resolvedOut, fileName);

        if (fmt === 'sheet') exportContactSheetPng(check.scene, outPath, { frames: 6, cols: 3 });
        else if (fmt === 'png') exportFramePng(check.scene, frameIdx, outPath);
        else if (fmt === 'svg') exportSvgFrame(check.scene, frameIdx, outPath);
        else if (fmt === 'html') writeFileSync(outPath, exportHtmlPlayer(check.scene), 'utf8');
        else if (fmt === 'player') writeFileSync(outPath, exportStandalonePlayer(check.scene), { encoding: 'utf8', mode: 0o755 });
        else exportVideo(check.scene, outPath, { format: fmt });

        return sendJson(res, 200, { ok: true, format: fmt, outPath });
      }

      sendJson(res, 404, { ok: false, error: 'Not found' });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: String(err.message || err) });
    }
  });

  return new Promise((resolveStart) => {
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      resolveStart({ server, port: addr.port, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}
