/**
 * Standalone interactive HTML player exporter.
 * Zero external dependencies — open directly in any browser!
 */

import { normalizeScene } from '../core/schema.js';
import { iterateFrames } from '../engine/render.js';

function escapeHtml(s) {
  return String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function bufferToHtmlRows(buf) {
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
      if (/^ +$/.test(run)) {
        line += run;
      } else {
        line += `<span style="color:${fg}${bold ? ';font-weight:700' : ''}">${escapeHtml(run)}</span>`;
      }
    }
    rows.push(line);
  }
  return rows.join('\n');
}

export function exportHtmlPlayer(sceneInput) {
  const scene = normalizeScene(sceneInput);
  const frames = [];
  for (const { buffer } of iterateFrames(scene)) {
    frames.push(bufferToHtmlRows(buffer));
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(scene.title)} — ascii-forge</title>
<style>
  :root { --bg: ${scene.palette.bg}; --accent: ${scene.palette.accent}; --fg: ${scene.palette.fg}; }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; display: flex; flex-direction: column;
    align-items: center; justify-content: center; background: #04050a; color: var(--fg);
    font-family: 'JetBrainsMono Nerd Font', 'Adwaita Mono', 'Liberation Mono', monospace;
    padding: 24px;
  }
  .stage-wrap {
    position: relative; padding: 18px 22px; border-radius: 14px;
    background: var(--bg); border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent);
    box-shadow: 0 0 60px color-mix(in srgb, var(--accent) 18%, transparent), inset 0 0 40px rgba(0,0,0,.6);
    overflow: hidden;
  }
  .stage-wrap.crt::after {
    content: ""; position: absolute; inset: 0; pointer-events: none;
    background: repeating-linear-gradient(0deg, rgba(0,0,0,.18) 0 1px, transparent 1px 3px);
  }
  pre#screen {
    margin: 0; font-size: clamp(10px, 1.3vw, 15px); line-height: 1.25;
    white-space: pre; text-shadow: 0 0 6px color-mix(in srgb, var(--accent) 35%, transparent);
  }
  .controls {
    margin-top: 16px; display: flex; gap: 12px; align-items: center; flex-wrap: wrap;
    font-size: 12px; color: #9fb2cc;
  }
  button {
    background: #101626; color: var(--accent); border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent);
    border-radius: 8px; padding: 6px 12px; cursor: pointer; font-family: inherit; font-weight: 700;
  }
  button:hover { background: color-mix(in srgb, var(--accent) 18%, #101626); }
  input[type=range] { width: 220px; accent-color: var(--accent); }
</style>
</head>
<body>
  <div id="wrap" class="stage-wrap crt">
    <pre id="screen"></pre>
  </div>
  <div class="controls">
    <button id="toggle">Pause</button>
    <button id="crt">CRT: ON</button>
    <input id="scrub" type="range" min="0" max="${frames.length - 1}" value="0" />
    <span id="meta">F000 / ${frames.length - 1} · ${scene.fps} FPS · seed ${scene.seed}</span>
  </div>
<script>
  const frames = ${JSON.stringify(frames)};
  const fps = ${scene.fps};
  const screen = document.getElementById('screen');
  const scrub = document.getElementById('scrub');
  const meta = document.getElementById('meta');
  const toggle = document.getElementById('toggle');
  const crtBtn = document.getElementById('crt');
  const wrap = document.getElementById('wrap');
  let i = 0, playing = true;
  const draw = (idx) => {
    i = (idx + frames.length) % frames.length;
    screen.innerHTML = frames[i];
    scrub.value = i;
    meta.textContent = 'F' + String(i).padStart(3,'0') + ' / ' + (frames.length-1) + ' · ' + fps + ' FPS · seed ${scene.seed}';
  };
  draw(0);
  setInterval(() => { if (playing) draw(i + 1); }, 1000 / fps);
  toggle.onclick = () => { playing = !playing; toggle.textContent = playing ? 'Pause' : 'Play'; };
  crtBtn.onclick = () => { const on = wrap.classList.toggle('crt'); crtBtn.textContent = 'CRT: ' + (on ? 'ON' : 'OFF'); };
  scrub.oninput = (e) => { playing = false; toggle.textContent = 'Play'; draw(+e.target.value); };
</script>
</body>
</html>`;
}
