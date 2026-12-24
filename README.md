<div align="center">

<h1>glyphframe</h1>

<p>Deterministic, zero-dependency ASCII art &amp; motion video engine.<br/>
Built for AI agents (<b>Code Mode MCP</b>) and humans (minimal <b>Web Studio</b> + CLI).</p>

<p>
  <a href="#quick-start">Quick Start</a> ·
  <a href="#code-mode-mcp">Code Mode MCP</a> ·
  <a href="#web-studio">Web Studio</a> ·
  <a href="#layers">Layers</a> ·
  <a href="#exports">Exports</a> ·
  <a href="LICENSE">MIT</a>
</p>

<br/>

<img src="assets/hero.png" alt="glyphframe hero preview" width="880" />

</div>

<br/>

Same scene JSON + same `seed` → byte-identical frames across terminal ANSI, SVG, PNG, interactive HTML, GIF, WebM, and MP4.

## Demo

<p align="center">
  <img src="assets/demo.gif" alt="Kabachok Games promo rendered with glyphframe" width="880" />
</p>

<p align="center">
  <sub>6s 3-act promo for <a href="https://kabachok-games.github.io">Kabachok Games</a> — composed via a single Code Mode MCP <code>execute()</code> call (<a href="examples/kabachok.json">examples/kabachok.json</a>).</sub>
</p>

## Built-in Templates

<p align="center">
  <img src="assets/templates.png" alt="Built-in glyphframe templates" width="880" />
</p>

## Procedural Shaders

<p align="center">
  <img src="assets/shaders.png" alt="8 deterministic ASCII cell shaders" width="880" />
</p>

## Visual Feedback Loop (Storyboard Contact Sheets)

Agents and designers can render multi-frame contact sheets to inspect timing, legibility, and composition before committing to a full video encode:

<p align="center">
  <img src="assets/storyboard.png" alt="6-frame storyboard contact sheet" width="880" />
</p>

## Quick Start

**Requirements:** Node.js `>= 20`. Optional for PNG/video export: `rsvg-convert`, `ffmpeg`, and a monospace font (`JetBrainsMono Nerd Font`, `Adwaita Mono`, or `Liberation Mono`).

```bash
git clone https://github.com/lukavtz/glyphframe.git
cd glyphframe

# Preview or play live in your terminal
node src/cli.js templates
node src/cli.js preview cyber-forge --frame 24
node src/cli.js play cyber-forge

# Generate a storyboard contact sheet PNG
node src/cli.js sheet examples/kabachok.json out/sheet.png --frames 6 --cols 3

# Export video (optionally with an audio track)
node src/cli.js export examples/kabachok.json out/promo.mp4 --audio track.mp3
node src/cli.js export examples/kabachok.json out/promo.gif
node src/cli.js export examples/kabachok.json out/promo.html
node src/cli.js export examples/kabachok.json out/promo-player.mjs

# Run test suite
npm test
```

## Code Mode MCP

`glyphframe` ships a Cloudflare-style **Code Mode** stdio MCP server (`src/mcp/server.js`) exposing only **2 tools** (~250 tokens in context instead of dozens of operation schemas):

| Tool | Purpose |
| :--- | :--- |
| `search({ query })` | Discover templates, layer types, shaders, palettes, and `forge` SDK methods |
| `execute({ code })` | Run JavaScript against the pre-injected `forge` SDK in an isolated `node:vm` context |

```json
{
  "mcpServers": {
    "glyphframe": {
      "command": "node",
      "args": ["/path/to/glyphframe/src/mcp/server.js"]
    }
  }
}
```

Example `execute()` call:

```js
const scene = forge.template('cyber-forge');
scene.palette = 'phosphor';
scene.layers.find((l) => l.id === 'logo-3d').text = 'HELLO';

forge.save('out/scene.json', scene);
forge.sheet(scene, 'out/sheet.png', { frames: 6, cols: 3 });
return forge.export(scene, 'out/hello.mp4', 'mp4');
```

An agent workflow guide is included in [SKILL.md](SKILL.md).

## Web Studio

<p align="center">
  <img src="assets/studio.png" alt="glyphframe local Web Studio screenshot" width="880" />
</p>

Launch the minimal local editor (zero frameworks, zero build step):

```bash
node src/cli.js studio examples/kabachok.json
# → http://127.0.0.1:4321
```

Three focused panes: **Scene & Layers** (visibility, reorder, add/delete) · **Live Preview & Timeline** (play/pause, scrubber, frame hash, CRT toggle) · **JSON Inspector & One-Click Export** (`PNG`, `SVG`, `Sheet`, `HTML`, `GIF`, `WebM`, `MP4`).

## Layers

| Type | Highlights |
| :--- | :--- |
| `shader` | `plasma`, `waves`, `rain`, `tunnel`, `starfield`, `metaballs`, `fire`, `grid3d` |
| `monster3d` | Self-contained 3D mask extrusion (text, shape, emblem, or PNG) · 8 rotations · 6 intros |
| `text` | Plain or 5×7 `block` typography · `typewriter`, `decode`, `glitch`, `wave`, `fade`, `slide` |
| `box` | `single`, `double`, `rounded`, `heavy`, `ascii`, `cyber` frames with titles |
| `particles` | `sparks`, `embers`, `snow`, `bits`, `confetti` |
| `transition` | `wipe`, `iris`, `blinds`, `dissolve`, `glitch-cut` with easing & edge highlight |
| `image` | PNG (zero-dep) or GIF/MP4 (via `ffmpeg`) mapped to `palette`, `truecolor`, or `mono` ASCII |
| `post` | `scanlines`, `vignette`, deterministic horizontal slice `glitch` |

Every layer supports deterministic **keyframes** with easings (`linear`, `easeIn`, `easeOut`, `easeInOut`, `easeOutQuad`, `easeInOutSine`, `easeOutExpo`, `easeOutBack`, `step`).

## Exports

| Target | Formats |
| :--- | :--- |
| **Terminal** | `plain` (`.txt`), `ansi` (truecolor / 256 / 16), standalone executable `.mjs` player |
| **Web / Print** | Pixel-aligned `svg`, `png`, multi-frame storyboard `sheet.png`, standalone interactive `html` player |
| **Video** | `mp4` (H.264 + optional AAC audio), `webm` (VP9 + optional Opus audio), palette-optimized `gif` |

## License

MIT License — see [LICENSE](LICENSE).

Portions of the 3D extrusion, rotation pose, intro transition, and PNG decoder algorithms in `src/core/extrude3d.js` and `src/core/png.js` are adapted from [monster-ascii](https://github.com/Monstertov/monster-ascii) (Apache-2.0); see [NOTICE](NOTICE).
