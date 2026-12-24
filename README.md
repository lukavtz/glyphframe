# ascii-forge

Deterministic, agent-native **ASCII art & ASCII motion video engine** — zero npm runtime dependencies, zero vendored packages, built for AI agents (**Code Mode MCP** + CLI + visual storyboard feedback loop) and crisp local rendering via `rsvg-convert` + `ffmpeg`.

## Highlights

- **Self-contained 3D extrusion & PNG engine**: clean internal ES modules ([extrude3d.js](src/core/extrude3d.js), [png.js](src/core/png.js)) — z-buffered 3D extrusion for any text, geometric shape, emblem, or PNG mask, 8 rotation modes, and 6 deterministic intros. (See [NOTICE](NOTICE) for Apache-2.0 algorithm attribution to `monster-ascii`.)
- **Code Mode MCP server** (`search` + `execute` only, Cloudflare pattern): single stdio JSON-RPC 2.0 server in [src/mcp/server.js](src/mcp/server.js) exposing the `forge` SDK inside `node:vm` (~250 tokens in context instead of shipping every schema upfront).
- **Rich layers & shaders**:
  - `shader`: `plasma`, `waves`, `rain`, `tunnel`, `starfield`, `metaballs`, `fire`, `grid3d`
  - `monster3d`: 3D extruded text/shape/logo/PNG with `spinY`, `spinX`, `roll`, `tumble`, `wobble`, `flip`, `orbit`, `bounce`
  - `text`: plain or 5×7 `block` font with `typewriter`, `decode`, `glitch`, `wave`, `fade`, `slide`
  - `box`, `particles`, `post` (`scanlines`, `vignette`, `glitch`)
  - `transition`: `wipe`, `iris`, `blinds`, `dissolve`, `glitch-cut`
  - `image`: PNG (zero-dep) or GIF/MP4 (via `ffmpeg`) → ASCII layer
  - Optional `audio` track muxing (`mp4` AAC / `webm` Opus)
  - Minimal local **Web Studio** (`node src/cli.js studio`) with live preview, layer stack, timeline scrubber, JSON inspector, and 1-click export
  - Deterministic keyframes & easings on any layer property
- **Full export matrix**: `plain`, `ansi` (truecolor/256/16), standalone executable `.mjs` terminal player, pixel-aligned `svg`, `png`, multi-frame **contact-sheet PNG**, interactive `html` player, and `gif` / `mp4` / `webm` via `ffmpeg`.

## Requirements

- Node.js `>= 20` (tested on Node 26)
- Optional (for PNG/video export): `rsvg-convert`, `ffmpeg`, and a monospace font (`JetBrainsMono Nerd Font`, `Adwaita Mono`, or `Liberation Mono`)

## Quick start

```bash
# List built-in templates & palettes
node src/cli.js templates

# Preview a frame in your terminal
node src/cli.js preview cyber-forge --frame 24

# Play live animation in your terminal
node src/cli.js play cyber-forge

# Render storyboard contact sheet (for visual inspection by humans or AI agents)
node src/cli.js sheet examples/kabachok.json out/sheet.png --frames 6 --cols 3

# Export MP4 / GIF / WebM / HTML / SVG / standalone terminal player
node src/cli.js export examples/kabachok.json out/kabachok.mp4
node src/cli.js export examples/kabachok.json out/kabachok.gif
node src/cli.js export examples/kabachok.json out/kabachok.html
node src/cli.js export examples/kabachok.json out/kabachok-player.mjs

# Open minimal local Web Studio
node src/cli.js studio examples/kabachok.json

# Export MP4 with audio track
node src/cli.js export examples/kabachok.json out/kabachok.mp4 --audio track.mp3

# Run test suite
npm test

# Start Code Mode MCP server (search + execute)
npm run mcp
```

## MCP configuration

```json
{
  "mcpServers": {
    "ascii-forge": {
      "command": "node",
      "args": ["/path/to/ascii-forge/src/mcp/server.js"]
    }
  }
}
```

## License

MIT License — see [LICENSE](LICENSE) and [NOTICE](NOTICE).
