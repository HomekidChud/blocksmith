# Blocksmith

**Live app:** https://homekidchud.github.io/blocksmith/

Make a game with your AI. Sign in, paste an API key from your AI platform, describe the
game you want, and Blocksmith builds the sprites and the blocks for you. Press play in the
browser, then export a real Scratch `.sb3` file that opens in Scratch 3, Scratch Desktop or
TurboWarp.

Everything runs in the browser. There is no backend and no server-side storage: accounts,
projects and keys live in `localStorage` on the device.

## Run it

The app is a static site made of ES modules, so it needs to be served over HTTP (opening
`index.html` from the file system will not load the modules).

```bash
cd blocksmith
python3 -m http.server 8080
# open http://localhost:8080
```

Any static host works (GitHub Pages, Netlify, nginx, S3). No build step.

## What is in the box

- **Accounts** — email and password sign-in with PBKDF2 (120k iterations, per-account salt).
  "Explore without an account" starts a local guest studio.
- **Blocksmith key + MCP** — every account gets a `bs_live_…` key and a copy-paste MCP server
  config so an AI chat app can drive the studio.
- **AI builder** — pick Anthropic, OpenAI, Google or OpenRouter, paste a key, describe a game.
  The model returns a JSON game spec that is validated block by block before it touches the
  project. "Build instantly" uses the built-in templates with no key at all.
- **Block editor** — 87 Scratch blocks across motion, looks, events, control, sensing,
  operators, variables, lists and the pen extension. Drag from the palette, nest C-blocks,
  drop reporters into slots, and use dropdowns for keys, costumes, backdrops, sprites, lists,
  custom blocks and maths functions.
- **Game-ready blocks** — clones (`create clone of`, `when I start as a clone`, `delete this
  clone`), broadcasts, `repeat until`, `wait until`, `stop`, a timer, `distance to`, `glide`,
  backdrop switching, front/back layers, mouse-down sensing, and the mod/round/maths and
  join/letter/length/contains operators. That is enough for scrolling platformers, shooters,
  clickers and multi-sprite games without leaving the studio.
- **Lists, custom blocks and pen** — make named lists and variables right in the palette,
  then add, insert, replace, delete, search and measure items. Define your own block under
  Control and call it by name from anywhere in the sprite. The pen extension draws on the
  stage with colour and size controls, stamping and a one-tap erase.
- **3D FPS demo** — File → Load 3D FPS demo opens Neon Breach, a first-person raycast
  arena drawn entirely with pen strokes. A custom `render 3d` block casts 60 rays per frame
  through a grid map, shades walls by distance and side, and projects chasing wraiths with
  depth and line-of-sight checks. Arrow keys move and turn, space fires; on a phone the
  on-screen pad appears with a Fire button. Custom blocks marked to run without screen
  refresh (warp mode) make the raycaster fast enough for real time.
- **Stage** — 480×360 Scratch coordinate stage with a 30 fps runtime, keyboard and mouse
  sensing, collisions (sprites, edge and mouse pointer), clones, speech bubbles and variable
  monitors.
- **Runtime settings** — a gear on the stage switches the project between Scratch's 30 FPS
  and 60 FPS, and sets a clone limit anywhere from 1 to 10,000, or 0 for no limit. The default
  is Scratch's 300. Both settings save with the project and apply on the next green flag.
- **Phone and tablet studio** — a Code/Stage tab layout for screens up to 1024px, a slide-up
  block drawer, larger touch targets, a horizontally scrolling sprite strip, landscape
  fitting, and an on-screen pad that feeds the same key state as a keyboard when a project
  listens for keys. Scratch itself is built for desktop, so this is a deliberately different
  mobile design rather than a shrunken copy.
- **Paint editor** — brush, eraser, line, rectangle, ellipse, flood fill, undo/redo, starter
  art and PNG download. Used for both costumes and backdrops.
- **Guided tour** — twelve steps with a spotlight, an arrow and Back/Next. Blocks fly from the
  palette into the workspace, the paint editor opens at the drawing steps, and the last step
  points at the Scratch export.
- **Export** — `.sb3` projects, single-sprite `.sprite3` files and stage PNGs. Costumes are
  packed as PNG assets with matching MD5 filenames and Scratch-native block JSON, including
  menu shadows, broadcast ids, list fields, the `control_stop` mutation, custom-block
  prototypes, the pen extension flag and warp-mode custom blocks.

## Where to get an API key

| Platform | Key page |
| --- | --- |
| Anthropic Claude | https://console.anthropic.com/settings/keys |
| OpenAI | https://platform.openai.com/api-keys |
| Google Gemini | https://aistudio.google.com/app/apikey |
| OpenRouter | https://openrouter.ai/keys |

Keys are stored in this browser only and sent straight from the browser to the platform you
choose. Treat them like passwords and rotate them if you share a computer.

## Project layout

```
index.html            app shell: auth screen, studio, drawers, modals, tour
styles/main.css       design system, studio grid, blocks, tour, paint editor
src/main.js           boot: studio if signed in, otherwise auth
src/core/model.js     categories, block definitions, project helpers
src/core/runtime.js   stage renderer + block interpreter
src/core/sb3.js       Scratch 3 serialiser, zip writer, PNG assets
src/core/generate.js  templates, model prompts, spec validation
src/core/fps.js       Neon Breach 3D raycast FPS demo
src/core/costumes.js  procedural sprite and backdrop art
src/core/account.js   local accounts, keys, project storage
src/ui/*.js           editor, studio, paint, AI drawer, keys, tutorial, auth
```

## Notes

- The MCP endpoint shown in the UI (`https://mcp.blocksmith.studio/sse`) is a placeholder for
  your own deployment; wire it to a server that speaks MCP if you want chat apps to drive a
  studio instance.
- Browser calls to AI providers are direct. Anthropic needs the
  `anthropic-dangerous-direct-browser-access` header, which the app sends.
- Scratch export covers the block set used by the editor. Anything outside that set is
  rejected by the validator rather than written as a broken block.
