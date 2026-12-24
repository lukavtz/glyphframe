---
name: ascii-forge
description: Create deterministic ASCII art and ASCII motion videos (MP4, WebM, GIF, HTML, SVG, ANSI) using the local ascii-forge engine and Code Mode MCP server (search + execute).
---

# ascii-forge Agent Skill

Use `ascii-forge` whenever the user wants crisp, deterministic ASCII art, terminal intros, hero animations, README GIFs, or ASCII motion videos.

## Core Architecture: Code Mode MCP (`search` + `execute`)

`ascii-forge` exposes a Cloudflare-style **Code Mode MCP** server (`src/mcp/server.js`) with **only 2 tools** (~250 tokens in context):
1. **`search({ query })`** — discover templates, layer types, shaders, palettes, and `forge` SDK methods.
2. **`execute({ code })`** — run JavaScript against the pre-injected `forge` SDK inside an isolated `node:vm` context (120s timeout) to compose, validate, preview, storyboard, and export scenes in a single call.

### `forge` SDK quick reference
- `forge.templates()` — list built-in templates (`cyber-forge`, `matrix-3d`, `retro-crt`, `vapor-tunnel`)
- `forge.template(id)` — clone a template scene object
- `forge.palettes()` — `cyber`, `amber`, `phosphor`, `matrix`, `vaporwave`, `ice`, `blood`, `mono` (or pass a custom `{ name, bg, fg, stops, accent, accent2, dim, glow }` object)
- `forge.layerTypes()` — `shader`, `monster3d`, `text`, `box`, `particles`, `post`
- `forge.shaders()` — `plasma`, `waves`, `rain`, `tunnel`, `starfield`, `metaballs`, `fire`, `grid3d`
- `forge.load(path)` / `forge.save(path, scene)` — read or validate & write scene JSON
- `forge.validate(scene)` — validate schema & return `{ ok, errors, totalFrames, layers }`
- `forge.preview(scene, frame = 0)` — render frame → `{ frame, hash, text }`
- `forge.sheet(scene, outPath, { frames = 6, cols = 3 })` — render storyboard contact-sheet PNG
- `forge.export(scene, outPath, format, frame = 0)` — export `plain` | `ansi` | `svg` | `png` | `html` | `player` | `gif` | `mp4` | `webm`

---

## Layer Reference

### 1. `shader` (procedural background/atmosphere)
- `shader`: `plasma` | `waves` | `rain` | `tunnel` | `starfield` | `metaballs` | `fire` | `grid3d`
- Common: `speed`, `opacity`, `scale`, `intensity`, `threshold`, `ramp`, `colors[]`
- `rain`: `density` (0.1–1), `trail` (chars)
- `starfield`: `count`
- `grid3d`: `horizon` (0..1, e.g. `0.62`)

### 2. `monster3d` (self-contained 3D mask extrusion)
- `source`: `'text'` | `'shape'` | `'logo'` | `'png'`
  - `text`: uses built-in 5×7 font (`maskScale`: 2–3, `letterSpacing`)
  - `shape`: `diamond` | `ring` | `cube` | `cross` | `heart` (`maskSize`)
  - `logo`: built-in geometric emblem (`maskSize`)
  - `png`: path to any non-interlaced PNG mask (`path`)
- `rotation`: `spinY` | `spinX` | `roll` | `tumble` | `wobble` | `flip` | `orbit` | `bounce`
- `effect`: `spin3d` | `wave` | `glitch` | `scan` | `breathe` | `static`
- `intro` / `outro`: `assemble` | `rain` | `scatter` | `decode` | `sweep` | `dissolve` (`introDuration`, `outroDuration`)
- `depth` (0.15–0.35), `tilt`, `colorMode` (`brightness` | `horizontal` | `vertical`), `colors[]`, `ramp`

### 3. `text` (typography & reveals)
- `text`, `x`, `y`, `align` (`left` | `center` | `right`)
- `block: true` — renders chunky 5×7 bitmap banner using `glyph` (default `'█'`)
- `effect`: `static` | `typewriter` | `decode` | `glitch` | `wave` | `fade` | `slide`
- `revealDuration` (seconds), `bg` (backing strip hex for readability over shaders!), `gradient: true`, `colors[]`, `bold: true`

### 4. `box` (HUD / card frames)
- `style`: `single` | `double` | `rounded` | `heavy` | `ascii` | `cyber`
- `x`, `y`, `width`, `height`, `title`, `color`, `titleColor`, `fill`, `bg`, `revealDuration`

### 5. `particles`
- `style`: `sparks` | `embers` | `snow` | `bits` | `confetti`
- `count`, `speed`, `opacity`, `colors[]`, `glyphs[]`

### 6. `post`
- `scanlines` (0..0.75), `vignette` (0..0.95), `glitch` (0..1), `glitchRate`

### 7. `transition`
- `style`: `wipe` | `iris` | `blinds` | `dissolve` | `glitch-cut`
- `mode`: `in` (reveal) | `out` (cover), `direction`: `left` | `right` | `up` | `down`
- `ease`, `color`, `edgeColor`, `edgeChar`, `bands`

### 8. `image` (PNG / GIF / MP4 → ASCII)
- `path`: path to PNG (zero-dep) or GIF/MP4 (extracted via `ffmpeg`)
- `width`, `height`, `x`, `y`, `fps`, `loop`, `ramp`, `threshold`, `invert`, `colorMode` (`palette` | `truecolor` | `mono`)

### Audio track (optional)
Add `"audio": { "path": "track.mp3", "volume": 1, "fadeOut": 0.5 }` to any scene (or pass `--audio` in CLI) to mux audio cleanly into `mp4`/`webm`.

### Minimal Local Web Studio
Run `node src/cli.js studio [scene.json|template]` (default `http://127.0.0.1:4321`) for live preview, layer stack editing, timeline scrubber, JSON inspector, and 1-click export.

### Keyframes (any layer!)
```json
"keyframes": {
  "opacity": [{ "t": 0, "value": 0 }, { "t": 0.6, "value": 1, "ease": "easeOut" }],
  "y": [{ "t": 0, "value": 28 }, { "t": 0.8, "value": 18, "ease": "easeOutBack" }]
}
```
Supported easings: `linear`, `easeIn`, `easeOut`, `easeInOut`, `easeOutQuad`, `easeInOutSine`, `easeOutExpo`, `easeOutBack`, `step`.

---

## Visual Direction Best Practices (Battle-Tested)

1. **Always storyboard first!** Generate `forge.sheet(scene, 'out/sheet.png', { frames: 6, cols: 3 })` and inspect the PNG visually *before* rendering full `mp4`/`gif` videos.
2. **Put `post` BEFORE outer `box` frames and HUD text** so `glitch` / `scanlines` never jitter borders or make labels fuzzy.
3. **Add `bg` backing strips on text over dense shaders** (`grid3d`, `tunnel`, `rain`, `plasma`) for crisp legibility.
4. **End `decode` / `typewriter` reveals early** (at least 0.5–0.8s before the act or video ends) so the audience actually reads the final message.
5. **For 3D words (`source: "text"`), prefer short words (3–6 chars)** with `maskScale: 2`, `depth: 0.16–0.22`, and `rotation: 'wobble'` or slow `spinY` so letters stay unmistakable.
6. **Multi-act pacing:** 5–6 seconds works great as 3 acts (`0–2.4s` title reveal → `2.4–4.4s` 3D emblem/features → `4.3–6.0s` CTA/URL).
7. **Batch video exports sensibly:** If exporting multiple large formats (`mp4` + `webm` + `gif`) on a 90+ frame scene, prefer separate `execute()` calls or CLI exports so each completes fast.

---

## Copy-Paste Code Mode Recipe

```js
const scene = forge.template('cyber-forge');
scene.title = 'MY PROJECT // LAUNCH';
scene.palette = 'phosphor';
const logo = scene.layers.find((l) => l.id === 'logo-3d');
logo.text = 'HELLO';
forge.save('out/scene.json', scene);
forge.sheet(scene, 'out/sheet.png', { frames: 6, cols: 3 });
return forge.preview(scene, 24);
```

## CLI Fallback
```bash
node /home/luxvtz/Projects/Tests/ASCII/ascii-forge/src/cli.js templates
node /home/luxvtz/Projects/Tests/ASCII/ascii-forge/src/cli.js sheet scene.json sheet.png --frames 6 --cols 3
node /home/luxvtz/Projects/Tests/ASCII/ascii-forge/src/cli.js export scene.json demo.mp4
node /home/luxvtz/Projects/Tests/ASCII/ascii-forge/src/cli.js play scene.json
```
